import { NextResponse } from 'next/server'

import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  hasChargesLinkedToMinutaOrFactura,
  isBlockedCorrectionVisitState
} from '@/lib/visit-reception-rules'
import type { VisitCorrectionLogEntry, VisitModificationLogEntry } from '@/lib/visit-reception-rules'
import { normalizarRut } from '@/utils/rut-utils'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const buildUpdatedVisitTitle = (
  tituloActual: string,
  clienteAnterior: { razonSocial?: string | null; nombreCliente?: string | null } | null,
  clienteNuevo: { razonSocial?: string | null; nombreCliente?: string | null }
): string => {
  if (!tituloActual) return tituloActual
  const nuevoNombre = clienteNuevo.razonSocial || clienteNuevo.nombreCliente || ''
  if (!nuevoNombre) return tituloActual
  const candidatos = [clienteAnterior?.razonSocial, clienteAnterior?.nombreCliente].filter(
    (val): val is string => Boolean(val && val.trim())
  )
  for (const anterior of candidatos) {
    const prefijo = `Visita ${anterior} - `
    if (tituloActual.startsWith(prefijo)) {
      return `Visita ${nuevoNombre} - ${tituloActual.slice(prefijo.length)}`
    }
  }
  return tituloActual
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const visitaId = Number.parseInt(params.id, 10)
    if (!Number.isFinite(visitaId) || visitaId <= 0) {
      return NextResponse.json({ error: 'ID de visita inválido' }, { status: 400 })
    }
    const session = await auth()
    const permisosUsuario: string[] = Array.isArray((session?.user as any)?.permissions)
      ? (session?.user as any).permissions
      : []
    if (!session?.user || !permisosUsuario.includes('agenda.update')) {
      return NextResponse.json({ error: 'No tiene autorización para corregir visitas' }, { status: 403 })
    }
    const body = await request.json()
    const clienteId = Number.parseInt(String(body?.clienteId ?? ''), 10)
    const obraId = Number.parseInt(String(body?.obraId ?? ''), 10)
    const motivo = typeof body?.motivo === 'string' ? body.motivo.trim() : ''
    if (!Number.isFinite(clienteId) || clienteId <= 0) {
      return NextResponse.json({ error: 'Debe seleccionar un cliente válido' }, { status: 400 })
    }
    if (!Number.isFinite(obraId) || obraId <= 0) {
      return NextResponse.json({ error: 'Debe seleccionar una obra válida' }, { status: 400 })
    }
    if (!motivo) {
      return NextResponse.json({ error: 'Debe ingresar el motivo de la corrección' }, { status: 400 })
    }
    if (motivo.length > 1000) {
      return NextResponse.json({ error: 'El motivo no puede superar los 1000 caracteres' }, { status: 400 })
    }
    const agendaActual = await prisma.agenda.findUnique({
      where: { id: visitaId },
      include: {
        cliente: { select: { clienteId: true, nombreCliente: true, razonSocial: true, rut: true } },
        obra: { select: { obraId: true, numeroObra: true, nombreObra: true } },
        ordenesTrabajo: {
          select: {
            id: true,
            RCM: { select: { id: true, estadoAdministrativo: true } }
          }
        }
      }
    })
    if (!agendaActual) {
      return NextResponse.json({ error: 'Visita no encontrada' }, { status: 404 })
    }
    if (isBlockedCorrectionVisitState(agendaActual.estado)) {
      return NextResponse.json(
        { error: 'No se permiten correcciones en visitas anuladas o eliminadas' },
        { status: 403 }
      )
    }
    if (hasChargesLinkedToMinutaOrFactura(agendaActual)) {
      return NextResponse.json(
        { error: 'No se puede corregir: existen cargos asociados a una minuta o factura' },
        { status: 409 }
      )
    }
    if (agendaActual.clienteId === clienteId && agendaActual.obraId === obraId) {
      return NextResponse.json(
        { error: 'Debe seleccionar un cliente u obra diferente a la asociación actual' },
        { status: 400 }
      )
    }
    const [clienteNuevo, obraNueva] = await Promise.all([
      prisma.cliente.findUnique({
        where: { clienteId },
        select: { clienteId: true, nombreCliente: true, razonSocial: true, rut: true }
      }),
      prisma.obra.findUnique({
        where: { obraId },
        select: {
          obraId: true,
          numeroObra: true,
          nombreObra: true,
          rut: true,
          comuna: true,
          region: true,
          direccion: true,
          sector: true,
          referencia: true,
          georreferencia: true
        }
      })
    ])
    if (!clienteNuevo) {
      return NextResponse.json({ error: 'Cliente seleccionado no encontrado' }, { status: 404 })
    }
    if (!obraNueva) {
      return NextResponse.json({ error: 'Obra seleccionada no encontrada' }, { status: 404 })
    }
    const rutCliente = clienteNuevo.rut ? normalizarRut(clienteNuevo.rut) : ''
    const rutObra = obraNueva.rut ? normalizarRut(obraNueva.rut) : ''
    if (rutCliente && rutObra && rutCliente !== rutObra) {
      return NextResponse.json(
        { error: 'La obra seleccionada no pertenece al cliente indicado' },
        { status: 400 }
      )
    }
    const rcmIds = Array.from(
      new Set(
        (agendaActual.ordenesTrabajo || []).flatMap(ot => (ot.RCM || []).map(rcm => rcm.id))
      )
    )
    const nowIso = new Date().toISOString()
    const usuario = session.user.name || session.user.email || 'Usuario autorizado'
    const usuarioId = session.user.id || null
    const clienteAnteriorNombre =
      agendaActual.cliente?.nombreCliente || agendaActual.cliente?.razonSocial || 'Sin cliente'
    const obraAnteriorLabel = agendaActual.obra
      ? `${agendaActual.obra.numeroObra || 'S/N'} - ${agendaActual.obra.nombreObra || ''}`.trim()
      : 'Sin obra'
    const clienteNuevoNombre = clienteNuevo.nombreCliente || clienteNuevo.razonSocial || 'Sin cliente'
    const obraNuevaLabel = `${obraNueva.numeroObra || 'S/N'} - ${obraNueva.nombreObra || ''}`.trim()
    const logCorreccion: VisitCorrectionLogEntry = {
      fecha: nowIso,
      usuario,
      usuarioId,
      motivo,
      estadoVisita: agendaActual.estado,
      clienteAnterior: {
        clienteId: agendaActual.clienteId ?? null,
        nombreCliente: clienteAnteriorNombre,
        rut: agendaActual.cliente?.rut ?? null
      },
      obraAnterior: {
        obraId: agendaActual.obraId ?? null,
        numeroObra: agendaActual.obra?.numeroObra || '',
        nombreObra: agendaActual.obra?.nombreObra || ''
      },
      clienteNuevo: {
        clienteId: clienteNuevo.clienteId,
        nombreCliente: clienteNuevoNombre,
        rut: clienteNuevo.rut ?? null
      },
      obraNueva: {
        obraId: obraNueva.obraId,
        numeroObra: obraNueva.numeroObra || '',
        nombreObra: obraNueva.nombreObra || ''
      },
      rcmsActualizados: rcmIds.length
    }
    const logModificacion: VisitModificationLogEntry = {
      fecha: nowIso,
      usuario,
      usuarioId,
      estadoVisita: agendaActual.estado,
      motivo: `Corrección de visita (${clienteAnteriorNombre} / ${obraAnteriorLabel} → ${clienteNuevoNombre} / ${obraNuevaLabel}). Motivo: ${motivo}`
    }
    const compPrevio =
      agendaActual.comprobanteVisitaJSON &&
      typeof agendaActual.comprobanteVisitaJSON === 'object' &&
      !Array.isArray(agendaActual.comprobanteVisitaJSON)
        ? (agendaActual.comprobanteVisitaJSON as Record<string, any>)
        : {}
    const historialCorreccionesPrevio = Array.isArray(compPrevio.historialCorreccionesVisita)
      ? compPrevio.historialCorreccionesVisita
      : []
    const historialModificacionesPrevio = Array.isArray(compPrevio.historialModificaciones)
      ? compPrevio.historialModificaciones
      : []
    const comprobanteActualizado: Record<string, any> = {
      ...compPrevio,
      historialCorreccionesVisita: [...historialCorreccionesPrevio, logCorreccion],
      historialModificaciones: [...historialModificacionesPrevio, logModificacion]
    }
    const tituloActualizado =
      agendaActual.clienteId !== clienteNuevo.clienteId
        ? buildUpdatedVisitTitle(agendaActual.titulo, agendaActual.cliente, clienteNuevo)
        : agendaActual.titulo
    const visitaActualizada = await prisma.$transaction(async tx => {
      const updated = await tx.agenda.update({
        where: { id: visitaId },
        data: {
          clienteId: clienteNuevo.clienteId,
          obraId: obraNueva.obraId,
          comuna: obraNueva.comuna || '',
          region: obraNueva.region || '',
          direccion: obraNueva.direccion || '',
          sector: obraNueva.sector || '',
          referencia: obraNueva.referencia || '',
          georreferencia: obraNueva.georreferencia || '',
          titulo: tituloActualizado,
          comprobanteVisitaJSON: comprobanteActualizado
        },
        include: {
          cliente: true,
          servicios: true,
          asignados: {
            include: {
              user: {
                include: {
                  roles: {
                    include: {
                      rol: true
                    }
                  }
                }
              }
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
      if (rcmIds.length > 0) {
        await tx.rCM.updateMany({
          where: { id: { in: rcmIds } },
          data: {
            clienteId: clienteNuevo.clienteId,
            obraId: obraNueva.obraId
          }
        })
      }
      return updated
    })
    const message =
      rcmIds.length > 0
        ? `Visita corregida correctamente y ${rcmIds.length} RCM(s) actualizado(s)`
        : 'Visita corregida correctamente'
    return NextResponse.json({
      visita: visitaActualizada,
      rcmsActualizados: rcmIds.length,
      message
    })
  } catch (error) {
    console.error('Error al corregir visita:', error)
    return NextResponse.json(
      { error: 'Error al corregir la visita' },
      { status: 500 }
    )
  }
}
