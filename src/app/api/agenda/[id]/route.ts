import { NextResponse } from 'next/server'

import type { EstadoAgenda } from '@prisma/client'

import { prisma } from '@/lib/prisma'
import { areChargesEnabledForMinuta, hasChargesLinkedToMinutaOrFactura } from '@/lib/visit-reception-rules'
import { canEditAgendaVisita, getAgendaNoEditableMessage, resolveAgendaEstado } from '@/utils/agendaStatusUtils'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const id = parseInt(params.id)
    const data = await request.json()

    // Verificar que el evento existe
    const existeAgenda = await prisma.agenda.findUnique({
      where: { id },
      include: {
        servicios: true,
        asignados: true,
        equipos: true
      }
    })

    if (!existeAgenda) {
      return NextResponse.json({ error: 'Agenda no encontrada' }, { status: 404 })
    }

    if (!canEditAgendaVisita(existeAgenda.estado)) {
      const mensajeError = getAgendaNoEditableMessage(existeAgenda.estado)
      return NextResponse.json({ error: mensajeError, message: mensajeError }, { status: 400 })
    }

    // Eliminar relaciones existentes para reemplazarlas con las nuevas
    await prisma.$transaction([
      prisma.agendaServicio.deleteMany({ where: { agendaId: id } }),
      prisma.agendaAsignado.deleteMany({ where: { agendaId: id } }),
      prisma.agendaEquipo.deleteMany({ where: { agendaId: id } }),
      prisma.contactoAgenda.deleteMany({ where: { agendaId: id } })
    ])

    // Función helper para parsear fechas que vienen del frontend
    const parseLocalDate = (dateString: string) => {
      // La fecha viene ya ajustada desde el frontend para compensar la zona horaria
      return new Date(dateString)
    }

    const fechaInicioParsed = parseLocalDate(data.fechaInicio)
    const fechaFinParsed = parseLocalDate(data.fechaFin)
    const serviciosList = Array.isArray(data.servicios) ? data.servicios : []
    const laboratoristasList = Array.isArray(data.laboratoristas) ? data.laboratoristas : []
    const equiposList = Array.isArray(data.equipos) ? data.equipos : []
    const contactosList = Array.isArray(data.contactos) ? data.contactos : []

    const estadoFinal = resolveAgendaEstado(data.estado || existeAgenda.estado, {
      fechaInicio: fechaInicioParsed,
      fechaFin: fechaFinParsed,
      clienteId: data.clienteId,
      obraId: data.obraId,
      sectorComercial: data.sectorComercial,
      region: data.region,
      comuna: data.comuna,
      direccion: data.direccion,
      contactosCount: contactosList.length,
      serviciosCount: serviciosList.length,
      laboratoristasCount: laboratoristasList.length
    }) as EstadoAgenda

    // Actualizar el evento con los nuevos datos
    const agendaActualizada = await prisma.agenda.update({
      where: { id },
      data: {
        titulo: data.titulo,
        tipoVisita: data.tipoVisita,
        esRecurrente: data.esRecurrente,
        fechaInicio: fechaInicioParsed,
        fechaFin: fechaFinParsed,
        clienteId: data.clienteId,
        obraId: data.obraId,
        solicitudId: data.solicitudId,
        sectorComercial: data.sectorComercial || '',
        region: data.region || '',
        comuna: data.comuna || '',
        sector: data.sector || '',
        direccion: data.direccion || '',
        referencia: data.referencia || '',
        georreferencia: data.georreferencia || '',
        observaciones: data.observaciones,
        estado: estadoFinal,

        // Crear servicios relacionados
        servicios: {
          create: serviciosList.map((servicio: any) => ({
            codigo: servicio.codigo,
            servicio: servicio.servicio,
            cantidad: servicio.cantidad,
            observacion: servicio.observacion,
            esSegundaVisita: servicio.esSegundaVisita
          }))
        },

        // Crear asignaciones de laboratoristas
        asignados: {
          create: laboratoristasList.map((lab: any) => ({
            userId: lab.id,
            esPrincipal: lab.esPrincipal || false
          }))
        },

        // Crear asignaciones de equipos
        equipos: {
          create: equiposList.map((equipo: any) => ({
            equipoId: equipo.id,
            cantidad: equipo.cantidad || 1,
            observacion: equipo.observacion
          }))
        },

        // Crear contactos relacionados
        contactos: {
          create: contactosList.map((contacto: any) => ({
            nombre: contacto.nombre,
            rol: contacto.rol,
            email: contacto.email,
            telefono1: contacto.telefono1,
            telefono2: contacto.telefono2,
            isPrincipal: contacto.isPrincipal
          }))
        }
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
        contactos: true
      }
    })

    return NextResponse.json(agendaActualizada)
  } catch (error) {
    console.error('Error al actualizar agenda:', error)

    return NextResponse.json({ error: 'Error al actualizar la agenda' }, { status: 500 })
  }
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const id = parseInt(params.id)

    const agenda = await prisma.agenda.findUnique({
      where: { id },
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
        solicitud: {
          include: {
            cliente: true,
            obra: true
          }
        },
        ordenesTrabajo: {
          include: {
            tipoOT: true,
            RCM: {
              select: {
                id: true,
                estadoAdministrativo: true
              }
            }
          },
          orderBy: {
            createdAt: 'asc'
          }
        }
      }
    })

    if (!agenda) {
      return NextResponse.json({ error: 'Agenda no encontrada' }, { status: 404 })
    }

    const [estadosOT, productosServicios] = await Promise.all([
      prisma.estadoOT.findMany(),
      prisma.producto.findMany({
        where: { area: 'Servicios' },
        select: { sku: true }
      })
    ])
    const estadoMap = new Map<string, string>()
    estadosOT.forEach(estado => {
      if (estado.tipoJSON) {
        estadoMap.set(estado.tipoJSON, estado.estado)
      }
    })
    const serviciosAreaSkus = new Set(productosServicios.map(p => String(p.sku || '').trim()).filter(Boolean))
    const cargosEnMinutaOFactura = hasChargesLinkedToMinutaOrFactura(agenda)
    const cargosHabilitadosParaMinuta = areChargesEnabledForMinuta(agenda.estado)
    const agendaEnriquecida = {
      ...agenda,
      cargosEnMinutaOFactura,
      cargosHabilitadosParaMinuta,
      servicios: (agenda.servicios || []).map(s => ({
        ...s,
        esServicioAdicional: serviciosAreaSkus.has(String(s.codigo || '').trim())
      })),
      ordenesTrabajo: (agenda.ordenesTrabajo || []).map(ot => ({
        ...ot,
        estadoOriginal: ot.estado,
        estado: estadoMap.get(ot.estado) || ot.estado
      }))
    }

    return NextResponse.json(agendaEnriquecida)
  } catch (error) {
    console.error('Error al obtener agenda:', error)

    return NextResponse.json({ error: 'Error al obtener la agenda' }, { status: 500 })
  }
}
