import { formatRut } from '../utils/rut-utils'

const FIRMA_CANDIDATE_KEYS = [
  'firma',
  'FIRMA',
  'firma_persona_recibe',
  'firmaPersonaRecibe',
  'firma_cliente',
  'firma_recepcion',
  'imagen_firma',
  'signature'
] as const

const isPlainObject = (value: unknown): value is Record<string, any> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const parseJsonObject = (value: unknown): Record<string, any> => {
  if (isPlainObject(value)) return value
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return {}
    try {
      const parsed = JSON.parse(trimmed)
      return isPlainObject(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

export const extractAcepVisitaObject = (
  comprobanteVisitaJSON: unknown
): { root: Record<string, any>; acepVisita: Record<string, any> } => {
  const parsedRoot = parseJsonObject(comprobanteVisitaJSON)
  // Soportar envoltura { data: [ { ACEPVISITA: { ... } } ] }
  const firstDataItem =
    Array.isArray(parsedRoot.data) && parsedRoot.data.length > 0 ? parseJsonObject(parsedRoot.data[0]) : null
  const root = firstDataItem && Object.keys(firstDataItem).length > 0 && !parsedRoot.ACEPVISITA ? firstDataItem : parsedRoot
  const acepVisita = parseJsonObject(root.ACEPVISITA ?? root.acepVisita)
  return { root, acepVisita }
}

const normalizeFirmaValue = (raw: unknown): string => {
  const str = String(raw || '').trim()
  if (!str) return ''
  if (str.startsWith('data:image/') || str.startsWith('http://') || str.startsWith('https://')) {
    return str
  }
  // Detectar base64 crudo de PNG o JPEG (sin prefijo data:image/...)
  const compact = str.replace(/\s+/g, '')
  if (compact.length >= 64 && /^[A-Za-z0-9+/=]+$/.test(compact)) {
    if (compact.startsWith('iVBORw0KGgo')) return `data:image/png;base64,${compact}`
    if (compact.startsWith('/9j/')) return `data:image/jpeg;base64,${compact}`
    return `data:image/png;base64,${compact}`
  }
  return ''
}

export const resolveComprobanteFirmaSrc = (
  acepVisita: Record<string, any>,
  root: Record<string, any>
): string => {
  for (const key of FIRMA_CANDIDATE_KEYS) {
    const fromAcep = normalizeFirmaValue(acepVisita?.[key])
    if (fromAcep) return fromAcep
  }
  for (const key of FIRMA_CANDIDATE_KEYS) {
    const fromRoot = normalizeFirmaValue(root?.[key])
    if (fromRoot) return fromRoot
  }
  return ''
}

const pickFirstNonEmpty = (...values: unknown[]): string => {
  for (const value of values) {
    const str = String(value ?? '').trim()
    if (str) return str
  }
  return ''
}

export interface ComprobanteReceptorInfo {
  nombre: string
  rut: string
  firmaSrc: string
}

export const extractComprobanteReceptorInfo = (agenda: {
  comprobanteVisitaJSON?: unknown
  ordenesTrabajo?: Array<{
    aceptacionVisita?: {
      nombrePersonaRecibe?: string | null
      rutPersonaRecibe?: string | null
    } | null
  }>
}): ComprobanteReceptorInfo => {
  const { root, acepVisita } = extractAcepVisitaObject(agenda?.comprobanteVisitaJSON)
  const appOriginal = parseJsonObject(root.appTerrenoOriginal)
  const aceptaciones = Array.isArray(agenda?.ordenesTrabajo)
    ? agenda.ordenesTrabajo.map(ot => ot?.aceptacionVisita).filter(Boolean)
    : []
  const nombreFromOt = aceptaciones.map(a => a?.nombrePersonaRecibe).find(v => String(v || '').trim())
  const rutFromOt = aceptaciones.map(a => a?.rutPersonaRecibe).find(v => String(v || '').trim())
  const nombre = pickFirstNonEmpty(
    acepVisita.nombre_persona_recibe,
    acepVisita.nombrePersonaRecibe,
    root.nombre_persona_recibe,
    root.nombrePersonaRecibe,
    appOriginal.nombre_persona_recibe,
    nombreFromOt
  )
  const rutRaw = pickFirstNonEmpty(
    acepVisita.rut_persona_recibe,
    acepVisita.rutPersonaRecibe,
    root.rut_persona_recibe,
    root.rutPersonaRecibe,
    appOriginal.rut_persona_recibe,
    rutFromOt
  )
  const rut = rutRaw ? formatRut(rutRaw).toUpperCase() || rutRaw : ''
  const firmaSrc = resolveComprobanteFirmaSrc(acepVisita, root)
  return { nombre, rut, firmaSrc }
}
