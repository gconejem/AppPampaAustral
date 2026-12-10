import { NextResponse } from 'next/server'

import type { EstadoAgenda } from '@prisma/client'

import { prisma } from '@/lib/prisma'
import { resolveAgendaEstado } from '@/utils/agendaStatusUtils'
import { SIN_ASIGNAR_LABORATORISTA_ID } from '@/types/apps/calendarTypes'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function POST(request: Request) {
  const guard = await requireAuth({ anyPermissions: ['agenda.create'] })
  if (!guard.ok) return guard.response
  try {
    const data = await request.json()

    // Función helper para parsear fechas que vienen del frontend
    const parseLocalDate = (dateString: string) => {
      // La fecha viene ya ajustada desde el frontend para compensar la zona horaria
      return new Date(dateString)
    }

    const rawTipoVisita = typeof data.tipoVisita === 'string' ? data.tipoVisita.trim() : ''
    const tipoVisita = rawTipoVisita || (data.esRecurrente ? 'RECURRENTE' : 'EVENTO')
    const fechaInicioParsed = parseLocalDate(data.fechaInicio)
    const fechaFinParsed = parseLocalDate(data.fechaFin)
    const serviciosList = Array.isArray(data.servicios) ? data.servicios : []
    const laboratoristasList = Array.isArray(data.laboratoristas) ? data.laboratoristas : []
    const equiposList = Array.isArray(data.equipos) ? data.equipos : []
    const contactosList = Array.isArray(data.contactos) ? data.contactos : []

    const estadoFinal = resolveAgendaEstado(data.estado || 'CREADA', {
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

    const agenda = await prisma.agenda.create({
      data: {
        titulo: data.titulo,
        tipoVisita,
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
            esPrincipal: false
          }))
        },

        // Crear asignaciones de equipos
        equipos: {
          create: equiposList.map((equipo: any) => ({
            equipoId: equipo.id,
            cantidad: 1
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
      }
    })

    return NextResponse.json(agenda)
  } catch (error) {
    console.error('Error al crear agenda:', error)

    return NextResponse.json({ error: 'Error al crear la agenda' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  const guard = await requireAuth({ anyPermissions: ['agenda.read', 'control.read'] })
  if (!guard.ok) return guard.response
  try {
    const { searchParams } = new URL(request.url)
    const fechaInicio = searchParams.get('fechaInicio')
    const fechaFin = searchParams.get('fechaFin')
    const clienteIds = searchParams.get('clienteIds')
    const clienteId = searchParams.get('clienteId')
    const obraIds = searchParams.get('obraIds')
    const obraId = searchParams.get('obraId')
    const laboratoristaIds = searchParams.get('laboratoristaIds')
    const sectoresComerciales = searchParams.get('sectoresComerciales')
    const regiones = searchParams.get('regiones')
    const comunas = searchParams.get('comunas')
    const tiposEvento = searchParams.get('tiposEvento')
    // Nuevos parámetros para filtros adicionales
    const estado = searchParams.get('estado')
    const laboratorista = searchParams.get('laboratorista')
    const porRecibir = searchParams.get('porRecibir')


    // Construir el filtro base
    const whereFilter: any = {}

    console.log('Query params:', {
      fechaInicio,
      fechaFin,
      clienteId,
      obraIds,
      obraId,
      laboratoristaIds,
      sectoresComerciales,
      regiones,
      comunas,
      tiposEvento,
      estado,
      laboratorista,
      porRecibir
    })

    // Filtro de fechas
    if (fechaInicio && fechaFin) {
      const startDate = new Date(fechaInicio + 'T00:00:00.000Z')
      const endDate = new Date(fechaFin + 'T23:59:59.999Z')

      console.log('Date range filter:', { startDate, endDate })

      whereFilter.fechaInicio = {
        gte: startDate,
        lte: endDate
      }
    } else if (fechaInicio) {
      const startDate = new Date(fechaInicio + 'T00:00:00.000Z')
      console.log('Start date filter:', { startDate })
      whereFilter.fechaInicio = {
        gte: startDate
      }
    } else if (fechaFin) {
      const endDate = new Date(fechaFin + 'T23:59:59.999Z')
      console.log('End date filter:', { endDate })
      whereFilter.fechaInicio = {
        lte: endDate
      }
    }

    // Filtro por clientes (múltiples)
    if (clienteIds) {
      const clienteIdsArray = clienteIds
        .split(',')
        .map(id => parseInt(id))
        .filter(id => !Number.isNaN(id))
      if (clienteIdsArray.length > 0) {
        whereFilter.clienteId = {
          in: clienteIdsArray
        }
      }
    } else if (clienteId) {
      whereFilter.clienteId = parseInt(clienteId)
    }

    // Filtro por obras (múltiples)
    if (obraIds) {
      const obraIdsArray = obraIds.split(',').map(id => parseInt(id))
      whereFilter.obraId = {
        in: obraIdsArray
      }
    }

    // Filtro por obra (una sola)
    if (obraId && !obraIds) {
      whereFilter.obraId = parseInt(obraId)
    }

    // Filtro por sectores comerciales
    if (sectoresComerciales) {
      const sectoresArray = sectoresComerciales.split(',')
      whereFilter.sectorComercial = {
        in: sectoresArray
      }
    }

    // Filtro por regiones
    if (regiones) {
      const regionesArray = regiones.split(',')
      whereFilter.region = {
        in: regionesArray
      }
    }

    // Filtro por comunas
    if (comunas) {
      const comunasArray = comunas.split(',')
      whereFilter.comuna = {
        in: comunasArray
      }
    }

    // Filtro por tipo de evento
    if (tiposEvento) {
      const tiposArray = tiposEvento.split(',')
      // Para campos booleanos, solo podemos usar equals, no in
      // Si hay múltiples tipos seleccionados, no aplicamos filtro (mostrar todos)
      if (tiposArray.length === 1) {
        const tipo = tiposArray[0]
        if (tipo === 'Evento') {
          whereFilter.esRecurrente = false
        } else if (tipo === 'Recurrente') {
          whereFilter.esRecurrente = true
        }
      }
      // Si hay múltiples tipos seleccionados, no aplicamos filtro (mostrar todos)
    }

    // Filtro por servicios de terreno: visitas con al menos uno de los códigos (SKU) indicados
    const serviciosCodigos = searchParams.get('serviciosCodigos')
    if (serviciosCodigos) {
      const codigosArray = serviciosCodigos
        .split(',')
        .map(c => c.trim())
        .filter(c => c.length > 0)
      if (codigosArray.length > 0) {
        whereFilter.servicios = {
          some: {
            codigo: { in: codigosArray }
          }
        }
      }
    }

    // Filtro por estado (puede ser múltiple, separado por comas)
    if (estado) {
      const estadosArray = estado.split(',').map(e => e.trim()).filter(e => e.length > 0)
      if (estadosArray.length === 1) {
        whereFilter.estado = estadosArray[0]
      } else if (estadosArray.length > 1) {
        whereFilter.estado = {
          in: estadosArray
        }
      }
    }

    // Nota: El filtro de búsqueda global se maneja en el frontend

    console.log('Final whereFilter:', whereFilter)

    const agendas = await prisma.agenda.findMany({
      where: whereFilter,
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
        contactos: true
      },
      orderBy: {
        fechaInicio: 'asc'
      }
    })

    // Filtrar por laboratoristas si se especifica (esto se hace en memoria porque requiere join complejo)
    let filteredAgendas = agendas

    // Filtrar por IDs de laboratoristas (incluye opción "Sin Asignar")
    if (laboratoristaIds) {
      const laboratoristaIdsArray = laboratoristaIds.split(',')
      const incluirSinAsignar = laboratoristaIdsArray.includes(SIN_ASIGNAR_LABORATORISTA_ID)
      filteredAgendas = filteredAgendas.filter(agenda => {
        if (incluirSinAsignar && agenda.asignados.length === 0) return true
        const agendaLaboratoristaIds = agenda.asignados.map(asignado => asignado.user.id)
        return agendaLaboratoristaIds.some(id =>
          laboratoristaIdsArray.includes(String(id))
        )
      })
    }

    // Filtrar por nombre de laboratorista
    if (laboratorista) {
      console.log('Filtrando por nombre de laboratorista:', laboratorista)
      filteredAgendas = filteredAgendas.filter(agenda => {
        return agenda.asignados.some(asignado =>
          asignado.user?.name?.toLowerCase().includes(laboratorista.toLowerCase())
        )
      })
    }

    // Filtrar por "Por Recibir" (visitas con estado COMPLETADA o EN_REVISION)
    if (porRecibir === 'true') {
      console.log('Filtrando por visitas por recibir (COMPLETADA o EN_REVISION)')
      filteredAgendas = filteredAgendas.filter(agenda => {
        // Verificar si la agenda tiene estado COMPLETADA o EN_REVISION
        return agenda.estado === 'COMPLETADA' || agenda.estado === 'EN_REVISION'
      })
    }

    return NextResponse.json(filteredAgendas)
  } catch (error) {
    console.error('Error al obtener agendas:', error)

    return NextResponse.json({ error: 'Error al obtener las agendas' }, { status: 500 })
  }
}
