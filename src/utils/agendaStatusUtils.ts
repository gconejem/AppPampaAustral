export interface AgendaAgendadaValidationInput {
  fechaInicio?: Date | string | null
  fechaFin?: Date | string | null
  horaInicio?: string | null
  horaFin?: string | null
  clienteId?: number | string | null
  obraId?: number | string | null
  sectorComercial?: string | null
  region?: string | null
  comuna?: string | null
  direccion?: string | null
  contactosCount?: number
  serviciosCount?: number
  laboratoristasCount?: number
}

export interface AgendaAgendadaValidationResult {
  isValid: boolean
  missingFields: string[]
}

const isValidDateValue = (value?: Date | string | null): boolean => {
  if (!value) return false

  if (value instanceof Date) {
    return !isNaN(value.getTime())
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()

    if (!trimmed) return false

    return !isNaN(new Date(trimmed).getTime())
  }

  return false
}

const hasNonEmptyString = (value?: string | null): boolean => {
  return typeof value === 'string' && value.trim().length > 0
}

/**
 * Valida si una visita cumple la regla para pasar a estado AGENDADA:
 * todos los campos obligatorios completos (incluyendo hora 00:00) y al menos un laboratorista asignado.
 */
export const validateAgendaForAgendada = (input: AgendaAgendadaValidationInput): AgendaAgendadaValidationResult => {
  const missingFields: string[] = []

  const hasValidFechaInicio = isValidDateValue(input.fechaInicio)
  const hasValidFechaFin = isValidDateValue(input.fechaFin)
  const hasValidHoraInicio = input.horaInicio === undefined ? true : hasNonEmptyString(input.horaInicio)
  const hasValidHoraFin = input.horaFin === undefined ? true : hasNonEmptyString(input.horaFin)

  if (!hasValidFechaInicio) missingFields.push('Fecha de inicio')
  if (!hasValidFechaFin) missingFields.push('Fecha de término')
  if (!hasValidHoraInicio) missingFields.push('Hora de inicio')
  if (!hasValidHoraFin) missingFields.push('Hora de término')

  if (!input.clienteId) missingFields.push('Cliente')
  if (!input.obraId) missingFields.push('Obra')
  if (!hasNonEmptyString(input.sectorComercial)) missingFields.push('Sector Comercial')
  if (!hasNonEmptyString(input.region)) missingFields.push('Región')
  if (!hasNonEmptyString(input.comuna)) missingFields.push('Comuna')
  if (!hasNonEmptyString(input.direccion)) missingFields.push('Dirección')

  if ((input.contactosCount ?? 0) === 0) missingFields.push('Al menos un contacto')
  if ((input.serviciosCount ?? 0) === 0) missingFields.push('Al menos un servicio')
  if ((input.laboratoristasCount ?? 0) === 0) missingFields.push('Laboratorista')

  return {
    isValid: missingFields.length === 0,
    missingFields
  }
}

/**
 * Determina el estado final de una visita: si está en CREADA (o sin estado)
 * y cumple todos los campos obligatorios + laboratorista (incluyendo hora 00:00), pasa a AGENDADA.
 */
export const resolveAgendaEstado = (
  estadoActual: string | null | undefined,
  input: AgendaAgendadaValidationInput
): string => {
  const normalizedEstado = estadoActual || 'CREADA'

  if (normalizedEstado === 'CREADA' && validateAgendaForAgendada(input).isValid) {
    return 'AGENDADA'
  }

  return normalizedEstado
}

export const ESTADOS_VISITA_NO_EDITABLES = ['SUSPENDIDA', 'SUSPENDIDA_TERRENO', 'ELIMINADA', 'COMPLETADA', 'CODIFICADA'] as const

export const AGENDA_ESTADO_LABELS: Record<string, string> = {
  CREADA: 'Creada',
  AGENDADA: 'Agendada',
  SUSPENDIDA: 'Suspendida',
  SUSPENDIDA_TERRENO: 'Suspendida en Terreno',
  ELIMINADA: 'Eliminada',
  COMPLETADA: 'Completada',
  EN_REVISION: 'En Revisión',
  RECIBIDA_PARCIAL: 'Recibida Parcial',
  ANULADA: 'Anulada',
  RECIBIDA_OK: 'Recibida OK',
  CODIFICADA: 'Codificada'
}

export const formatAgendaEstadoLabel = (estado?: string | null): string => {
  if (!estado) return 'Sin estado'
  return AGENDA_ESTADO_LABELS[estado] || estado.replace(/_/g, ' ')
}

export const canEditAgendaVisita = (estado?: string | null): boolean => {
  if (!estado) return true
  return !(ESTADOS_VISITA_NO_EDITABLES as readonly string[]).includes(estado)
}

export const getAgendaNoEditableMessage = (estado?: string | null): string => {
  return `No se puede editar una visita en estado ${formatAgendaEstadoLabel(estado)}.`
}
