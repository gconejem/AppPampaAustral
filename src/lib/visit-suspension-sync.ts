import type { EstadoAgenda } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  resolveAgendaEstadoOnComprobante,
  shouldPromoteAgendaToSuspendidaTerreno
} from '@/lib/visit-reception-rules'

const loadEstadoOTMap = async (): Promise<Map<string, string>> => {
  const rows = await prisma.estadoOT.findMany({ select: { tipoJSON: true, estado: true } })
  const map = new Map<string, string>()
  for (const row of rows) {
    if (row.tipoJSON && row.estado) {
      map.set(row.tipoJSON.trim().toUpperCase(), row.estado.trim().toUpperCase())
    }
  }
  return map
}

export const syncAgendaSuspensionEstado = async (agendaId: number): Promise<boolean> => {
  if (!Number.isFinite(agendaId) || agendaId <= 0) return false
  const agenda = await prisma.agenda.findUnique({
    where: { id: agendaId },
    select: {
      id: true,
      estado: true,
      ordenesTrabajo: {
        select: {
          id: true,
          estado: true,
          fklbdocver: true,
          tipoOT: { select: { codigo: true, descripcion: true } }
        }
      }
    }
  })
  if (!agenda) return false
  const estadoOTMap = await loadEstadoOTMap()
  if (!shouldPromoteAgendaToSuspendidaTerreno(agenda.estado, agenda.ordenesTrabajo, estadoOTMap)) {
    return false
  }
  await prisma.agenda.update({
    where: { id: agendaId },
    data: { estado: 'SUSPENDIDA_TERRENO' }
  })
  return true
}

export const syncAgendasSuspensionEstado = async (agendaIds: Array<number | null | undefined>): Promise<number[]> => {
  const uniqueIds = Array.from(
    new Set(agendaIds.filter((id): id is number => typeof id === 'number' && Number.isFinite(id) && id > 0))
  )
  if (uniqueIds.length === 0) return []
  const updated: number[] = []
  for (const id of uniqueIds) {
    try {
      if (await syncAgendaSuspensionEstado(id)) updated.push(id)
    } catch (error) {
      console.error('[visit-suspension-sync] Error sincronizando agendaId:', id, error)
    }
  }
  return updated
}

export const resolveComprobanteAgendaEstado = async (
  agendaId: number,
  estadoActual?: string | null
): Promise<EstadoAgenda> => {
  const [ordenesTrabajo, estadoOTMap] = await Promise.all([
    prisma.ordenTrabajo.findMany({
      where: { agendaId },
      select: {
        id: true,
        estado: true,
        fklbdocver: true,
        tipoOT: { select: { codigo: true, descripcion: true } }
      }
    }),
    loadEstadoOTMap()
  ])
  return resolveAgendaEstadoOnComprobante(estadoActual, ordenesTrabajo, estadoOTMap) as EstadoAgenda
}
