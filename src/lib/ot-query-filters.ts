export interface OtQueryFilterParams {
  fechaInicio?: string | null
  fechaFin?: string | null
  agendaIds?: string | null
  clienteId?: string | null
  obraId?: string | null
  sectorComercial?: string | null
  comuna?: string | null
}

/**
 * Construye el filtro `where` de Prisma para `GET /api/ot`.
 * - Con `agendaIds`: restringe exclusivamente a las visitas seleccionadas.
 * - Sin `agendaIds`: aplica el rango de fechas sobre `Agenda.fechaInicio` (mismo criterio que `/api/agenda`)
 *   y los filtros generales (`clienteId`, `obraId`, `sectorComercial`, `comuna`), independientemente del estado de las visitas.
 */
export const buildOtWhereFilter = (params: OtQueryFilterParams): Record<string, any> => {
  const { fechaInicio, fechaFin, agendaIds, clienteId, obraId, sectorComercial, comuna } = params
  const whereFilter: Record<string, any> = {}
  if (agendaIds) {
    const agendaIdArray = agendaIds
      .split(',')
      .map(id => parseInt(id.trim(), 10))
      .filter(id => !Number.isNaN(id))
    if (agendaIdArray.length > 0) {
      whereFilter.agendaId = {
        in: agendaIdArray
      }
      return whereFilter
    }
  }
  const agendaFilter: Record<string, any> = {}
  if (fechaInicio && fechaFin) {
    agendaFilter.fechaInicio = {
      gte: new Date(`${fechaInicio}T00:00:00.000Z`),
      lte: new Date(`${fechaFin}T23:59:59.999Z`)
    }
  } else if (fechaInicio) {
    agendaFilter.fechaInicio = {
      gte: new Date(`${fechaInicio}T00:00:00.000Z`)
    }
  } else if (fechaFin) {
    agendaFilter.fechaInicio = {
      lte: new Date(`${fechaFin}T23:59:59.999Z`)
    }
  }
  if (clienteId) {
    const parsedClienteId = parseInt(clienteId, 10)
    if (!Number.isNaN(parsedClienteId)) {
      agendaFilter.clienteId = parsedClienteId
    }
  }
  if (obraId) {
    const parsedObraId = parseInt(obraId, 10)
    if (!Number.isNaN(parsedObraId)) {
      agendaFilter.obraId = parsedObraId
    }
  }
  if (sectorComercial) {
    const sectoresArray = sectorComercial
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    if (sectoresArray.length === 1) {
      agendaFilter.sectorComercial = sectoresArray[0]
    } else if (sectoresArray.length > 1) {
      agendaFilter.sectorComercial = { in: sectoresArray }
    }
  }
  if (comuna) {
    const comunasArray = comuna
      .split(',')
      .map(c => c.trim())
      .filter(Boolean)
    if (comunasArray.length === 1) {
      agendaFilter.comuna = comunasArray[0]
    } else if (comunasArray.length > 1) {
      agendaFilter.comuna = { in: comunasArray }
    }
  }
  if (Object.keys(agendaFilter).length > 0) {
    whereFilter.agenda = agendaFilter
  }
  return whereFilter
}
