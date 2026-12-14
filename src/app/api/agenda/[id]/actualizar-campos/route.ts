import { NextResponse } from 'next/server'

import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
    areChargesEnabledForMinuta,
    hasChargesLinkedToMinutaOrFactura,
    isBlockedCorrectionVisitState,
    isPostReceptionConsultaState
} from '@/lib/visit-reception-rules'
import type { VisitModificationLogEntry } from '@/lib/visit-reception-rules'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function PUT(request: Request, { params }: { params: { id: string } }) {
    try {
        const id = parseInt(params.id)
        const data = await request.json()

        // Verificar que el evento existe junto a sus OTs/RCMs para validar reglas de corrección
        const existeAgenda = await prisma.agenda.findUnique({
            where: { id },
            include: {
                ordenesTrabajo: {
                    select: {
                        id: true,
                        RCM: {
                            select: {
                                id: true,
                                estadoAdministrativo: true
                            }
                        }
                    }
                }
            }
        })

        if (!existeAgenda) {
            return NextResponse.json({ error: 'Agenda no encontrada' }, { status: 404 })
        }

        // Regla: No permitir correcciones en visitas Anuladas (o Eliminadas)
        if (isBlockedCorrectionVisitState(existeAgenda.estado)) {
            return NextResponse.json(
                { error: 'No se permiten correcciones en visitas anuladas' },
                { status: 403 }
            )
        }

        const esPostRecepcion = isPostReceptionConsultaState(existeAgenda.estado)
        const cargosEnMinutaOFactura = hasChargesLinkedToMinutaOrFactura(existeAgenda)
        const cargosHabilitadosParaMinuta = areChargesEnabledForMinuta(existeAgenda.estado)

        let nuevoLogModificacion: VisitModificationLogEntry | null = null

        if (esPostRecepcion) {
            const session = await auth()
            const userPermissions = Array.isArray((session?.user as any)?.permissions)
                ? ((session?.user as any).permissions as string[])
                : []
            if (!session?.user || !userPermissions.includes('agenda.update')) {
                return NextResponse.json(
                    { error: 'No tiene autorización para editar visitas posteriores a la recepción' },
                    { status: 403 }
                )
            }
            if (cargosEnMinutaOFactura) {
                return NextResponse.json(
                    { error: 'No se puede corregir: existen cargos asociados a una minuta o factura' },
                    { status: 409 }
                )
            }
            const motivo = typeof data.motivoModificacion === 'string' ? data.motivoModificacion.trim() : ''
            if (!motivo) {
                return NextResponse.json(
                    { error: 'Debe ingresar el motivo de la modificación' },
                    { status: 400 }
                )
            }
            nuevoLogModificacion = {
                fecha: new Date().toISOString(),
                usuario: session.user.name || session.user.email || 'Usuario autorizado',
                usuarioId: session.user.id || null,
                motivo,
                estadoVisita: existeAgenda.estado
            }
        }

        // Obtener el comprobanteVisitaJSON actual para actualizarlo
        const comprobanteActual = (existeAgenda.comprobanteVisitaJSON as Record<string, any>) || {}
        const acepActual = (comprobanteActual.ACEPVISITA as Record<string, any>) || {}

        // Preservar valores originales informados por App Terreno la primera vez que se edita
        const appTerrenoOriginal = comprobanteActual.appTerrenoOriginal || {
            fecha: comprobanteActual.ESTFEC || null,
            hora_llegada: acepActual.hora_llegada ?? existeAgenda.horaLlegada ?? null,
            hora_salida: acepActual.hora_salida ?? existeAgenda.horaSalida ?? null,
            nombre_persona_recibe: acepActual.nombre_persona_recibe ?? null,
            movilizacion: acepActual.movilizacion ?? existeAgenda.movilizacion ?? null,
            kms_adicionales: acepActual.kms_adicionales ?? acepActual.km_adicionales ?? existeAgenda.kmAdicionales ?? null
        }

        const kmValor = data.kmAdicionales !== undefined ? data.kmAdicionales : existeAgenda.kmAdicionales
        const historialPrevio = Array.isArray(comprobanteActual.historialModificaciones)
            ? comprobanteActual.historialModificaciones
            : []
        const historialModificaciones = nuevoLogModificacion
            ? [...historialPrevio, nuevoLogModificacion]
            : historialPrevio

        // Actualizar el JSON con los nuevos valores
        const comprobanteActualizado: Record<string, any> = {
            ...comprobanteActual,
            appTerrenoOriginal,
            cargosHabilitadosParaMinuta,
            historialModificaciones,
            ...(Array.isArray(data.serviciosAdicionales) && { serviciosAdicionalesConfirmados: true }),
            ACEPVISITA: {
                ...acepActual,
                hora_llegada: data.horaLlegada !== undefined ? data.horaLlegada : acepActual.hora_llegada,
                hora_salida: data.horaSalida !== undefined ? data.horaSalida : acepActual.hora_salida,
                movilizacion: data.movilizacion !== undefined ? data.movilizacion : acepActual.movilizacion,
                ...(data.nombrePersonaRecibe !== undefined && { nombre_persona_recibe: data.nombrePersonaRecibe }),
                ...(data.fechaVisitaValidada !== undefined && { fecha_visita_validada: data.fechaVisitaValidada }),
                ...(data.kmAdicionales !== undefined && {
                    km_adicionales: kmValor,
                    kms_adicionales: kmValor === null || kmValor === '' ? 0 : Number(kmValor)
                })
            }
        }

        // Si vienen servicios adicionales, reemplazar únicamente los del área "Servicios"
        if (Array.isArray(data.serviciosAdicionales)) {
            const productosServicios = await prisma.producto.findMany({
                where: { area: 'Servicios' },
                select: { sku: true }
            })
            const serviciosAreaSkus = productosServicios.map(p => String(p.sku || '').trim()).filter(Boolean)
            const validAdditional = data.serviciosAdicionales
                .filter((s: any) => s && s.codigo && s.servicio && Number(s.cantidad) > 0)
                .map((s: any) => ({
                    agendaId: id,
                    codigo: String(s.codigo).trim(),
                    servicio: String(s.servicio).trim(),
                    cantidad: Number(s.cantidad) || 1,
                    observacion: s.observacion ? String(s.observacion) : '',
                    esSegundaVisita: Boolean(s.esSegundaVisita)
                }))

            await prisma.$transaction(async tx => {
                if (serviciosAreaSkus.length > 0) {
                    await tx.agendaServicio.deleteMany({
                        where: {
                            agendaId: id,
                            codigo: { in: serviciosAreaSkus }
                        }
                    })
                }
                if (validAdditional.length > 0) {
                    await tx.agendaServicio.createMany({
                        data: validAdditional
                    })
                }
            })
        }

        // Actualizar los campos de la visita
        const agendaActualizada = await prisma.agenda.update({
            where: { id },
            data: {
                ...(data.horaLlegada !== undefined && { horaLlegada: data.horaLlegada }),
                ...(data.horaSalida !== undefined && { horaSalida: data.horaSalida }),
                ...(data.movilizacion !== undefined && { movilizacion: data.movilizacion }),
                ...(data.kmAdicionales !== undefined && {
                    kmAdicionales: data.kmAdicionales === null || data.kmAdicionales === '' ? null : String(data.kmAdicionales)
                }),
                ...(data.observacionComprobante !== undefined && { observacionComprobante: data.observacionComprobante }),
                comprobanteVisitaJSON: comprobanteActualizado
            },
            include: {
                cliente: true,
                servicios: true,
                asignados: {
                    include: {
                        user: true
                    }
                },
                equipos: {
                    include: {
                        equipo: true
                    }
                },
                obra: true,
                contactos: true,
                ordenesTrabajo: {
                    select: {
                        id: true,
                        clave: true,
                        estado: true
                    }
                }
            }
        })

        const productosServiciosResp = await prisma.producto.findMany({
            where: { area: 'Servicios' },
            select: { sku: true }
        })
        const serviciosAreaSkusResp = new Set(productosServiciosResp.map(p => String(p.sku || '').trim()).filter(Boolean))

        return NextResponse.json({
            ...agendaActualizada,
            cargosEnMinutaOFactura,
            cargosHabilitadosParaMinuta,
            servicios: (agendaActualizada.servicios || []).map(s => ({
                ...s,
                esServicioAdicional: serviciosAreaSkusResp.has(String(s.codigo || '').trim())
            }))
        })
    } catch (error) {
        console.error('Error al actualizar campos de agenda:', error)

        return NextResponse.json({
            error: 'Error al actualizar los campos de la agenda',
            message: error instanceof Error ? error.message : 'Error desconocido'
        }, { status: 500 })
    }
}
