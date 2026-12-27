export const COMPROBANTE_OT_SNAPSHOT_KEY = 'estadoOtsAppTerreno'

export type ComprobanteAppTerrenoStatus = 'Completada' | 'Incompleta' | 'Cancelada'

export type ComprobanteOtStatusSnapshot = Record<string, ComprobanteAppTerrenoStatus>

export interface ComprobanteOtStatusInput {
  id?: string | null
  clave?: string | null
  estado?: string | null
  jsonOT?: unknown
  estadoOT?: {
    estado?: string | null
  } | null
}

const APP_TERRENO_CODE_TO_LABEL: Record<string, ComprobanteAppTerrenoStatus> = {
  C: 'Completada',
  COMPLETADA: 'Completada',
  COMPLETADO: 'Completada',
  P: 'Incompleta',
  INCOMPLETA: 'Incompleta',
  INCOMPLETO: 'Incompleta',
  EN_PROCESO: 'Incompleta',
  'EN PROCESO': 'Incompleta',
  PENDIENTE: 'Incompleta',
  X: 'Cancelada',
  CANCELADA: 'Cancelada',
  CANCELADO: 'Cancelada'
}

const FALLBACK_PLATFORM_STATE_TO_LABEL: Record<string, ComprobanteAppTerrenoStatus> = {
  ...APP_TERRENO_CODE_TO_LABEL,
  DISPONIBLE: 'Completada',
  CODIFICADA: 'Completada',
  CODIFICADA_PARCIAL: 'Completada',
  'CODIFICADA PARCIAL': 'Completada',
  AGENDADA: 'Incompleta',
  EN_REVISION: 'Incompleta',
  'EN REVISION': 'Incompleta',
  'EN REVISIÓN': 'Incompleta',
  ANULADA: 'Cancelada',
  ANULADO: 'Cancelada'
}

const normalizeStateKey = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  return String(value).trim().toUpperCase()
}

const extractRawJsonEstado = (jsonOT: unknown): string => {
  if (!jsonOT) return ''
  let obj: Record<string, unknown> | null = null
  if (typeof jsonOT === 'string') {
    try {
      const parsed = JSON.parse(jsonOT)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>
      }
    } catch {
      return ''
    }
  } else if (typeof jsonOT === 'object' && !Array.isArray(jsonOT)) {
    obj = jsonOT as Record<string, unknown>
  }
  if (!obj) return ''
  const raw = obj.ESTADO ?? obj.estado
  return normalizeStateKey(raw)
}

export const mapAppTerrenoCodeToComprobanteEstado = (rawCode: unknown): ComprobanteAppTerrenoStatus | null => {
  const key = normalizeStateKey(rawCode)
  if (!key) return null
  return APP_TERRENO_CODE_TO_LABEL[key] || null
}

export const extractComprobanteOtStatusSnapshot = (
  comprobanteVisitaJSON: unknown
): ComprobanteOtStatusSnapshot | null => {
  if (!comprobanteVisitaJSON || typeof comprobanteVisitaJSON !== 'object' || Array.isArray(comprobanteVisitaJSON)) {
    return null
  }
  const rawSnapshot = (comprobanteVisitaJSON as Record<string, unknown>)[COMPROBANTE_OT_SNAPSHOT_KEY]
  if (!rawSnapshot || typeof rawSnapshot !== 'object' || Array.isArray(rawSnapshot)) {
    return null
  }
  const result: ComprobanteOtStatusSnapshot = {}
  for (const [key, value] of Object.entries(rawSnapshot as Record<string, unknown>)) {
    const mapped = mapAppTerrenoCodeToComprobanteEstado(value)
    if (mapped) {
      result[key] = mapped
    }
  }
  return Object.keys(result).length > 0 ? result : null
}

export const resolveComprobanteOtEstado = (
  ot: ComprobanteOtStatusInput,
  snapshot?: ComprobanteOtStatusSnapshot | null
): ComprobanteAppTerrenoStatus => {
  // 1. Prioridad máxima: snapshot inmutable capturado al sincronizar/enviar el comprobante al cliente
  if (snapshot) {
    const idKey = ot.id ? String(ot.id).trim() : ''
    const claveKey = ot.clave ? String(ot.clave).trim() : ''
    if (idKey && snapshot[idKey]) return snapshot[idKey]
    if (claveKey && snapshot[claveKey]) return snapshot[claveKey]
  }
  // 2. Estado original enviado por App Terreno en jsonOT.ESTADO (C, P, X)
  const jsonEstado = extractRawJsonEstado(ot.jsonOT)
  const fromJson = mapAppTerrenoCodeToComprobanteEstado(jsonEstado)
  if (fromJson) return fromJson
  // 3. Fallback controlado para OTs sin jsonOT.ESTADO
  const candidates = [ot.estado, ot.estadoOT?.estado]
  for (const candidate of candidates) {
    const key = normalizeStateKey(candidate)
    if (key && FALLBACK_PLATFORM_STATE_TO_LABEL[key]) {
      return FALLBACK_PLATFORM_STATE_TO_LABEL[key]
    }
  }
  return 'Incompleta'
}

export const buildComprobanteOtStatusSnapshot = (
  ordenesTrabajo: ComprobanteOtStatusInput[]
): ComprobanteOtStatusSnapshot => {
  const snapshot: ComprobanteOtStatusSnapshot = {}
  const list = Array.isArray(ordenesTrabajo) ? ordenesTrabajo : []
  for (const ot of list) {
    const resolved = resolveComprobanteOtEstado(ot)
    const idKey = ot.id ? String(ot.id).trim() : ''
    const claveKey = ot.clave ? String(ot.clave).trim() : ''
    if (idKey) snapshot[idKey] = resolved
    if (claveKey) snapshot[claveKey] = resolved
  }
  return snapshot
}
