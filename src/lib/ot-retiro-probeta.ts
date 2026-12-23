export type EstadoRetiroProbeta = 'SIN_RETIRAR' | 'RETIRADO' | 'NO_APLICA'

export const ESTADO_RETIRO_PROBETA_OPTIONS: ReadonlyArray<{
  value: '' | EstadoRetiroProbeta
  label: string
}> = [
  { value: '', label: 'Todos' },
  { value: 'SIN_RETIRAR', label: 'Sin retirar' },
  { value: 'RETIRADO', label: 'Retirado' },
  { value: 'NO_APLICA', label: 'No aplica' }
]

const ESTADOS_RETIRO_CONFIRMADO = new Set([
  'C',
  'COMPLETADA',
  'DISPONIBLE',
  'CODIFICADA',
  'CODIFICADA_PARCIAL'
])

const ESTADOS_MUESTREO_NO_APLICA = new Set(['X', 'CANCELADA', 'ANULADA'])

export interface RetiroOtInput {
  estado?: string | null
  estadoOriginal?: string | null
  jsonOT?: unknown
  numeroTarjeta?: string[] | null
  retiroProbeta?: {
    otMuestreo?: string | null
    numTarjeta?: string | null
  } | null
}

export interface MuestreoOtInput {
  clave?: string | null
  fklbdocver?: string | null
  estado?: string | null
  estadoOriginal?: string | null
  jsonOT?: unknown
  numeroTarjeta?: string[] | null
  tipoOT?: { codigo?: string | null } | null
  hormigonFresco?: { cantidadProbetas?: number | null } | null
  retiroProbeta?: { otMuestreo?: string | null } | null
}

export interface NormalizedRetiroInfo {
  otMuestreo: string
  tarjetas: string[]
  cantidadRetirada: number | null
}

const normalizeReference = (value: unknown) => String(value ?? '').trim()

const getJsonObject = (jsonOT: unknown): Record<string, any> => {
  if (!jsonOT || typeof jsonOT !== 'object') return {}
  return jsonOT as Record<string, any>
}

export const getRespuestaFromJsonOT = (jsonOT: unknown): Record<string, any> => {
  const parsed = getJsonObject(jsonOT)
  return parsed.RESPUESTA && typeof parsed.RESPUESTA === 'object'
    ? (parsed.RESPUESTA as Record<string, any>)
    : parsed
}

const parsePositiveNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num >= 0 ? num : null
}

const extractTarjetas = (numeroTarjeta?: string[] | null, respuesta?: Record<string, any>, fallback?: string | null): string[] => {
  const set = new Set<string>()
  const add = (val: unknown) => {
    const clean = normalizeReference(val)
    if (clean) set.add(clean)
  }
  if (Array.isArray(numeroTarjeta)) {
    numeroTarjeta.forEach(add)
  }
  if (respuesta && Array.isArray(respuesta.nTarjetaArray)) {
    respuesta.nTarjetaArray.forEach(add)
  }
  if (respuesta?.num_tarjeta !== undefined && respuesta?.num_tarjeta !== null) {
    String(respuesta.num_tarjeta)
      .split(',')
      .forEach(add)
  }
  if (fallback) {
    String(fallback)
      .split(',')
      .forEach(add)
  }
  return Array.from(set)
}

export const isRetiroConfirmadoEstado = (estado?: string | null, estadoOriginal?: string | null): boolean => {
  const primary = normalizeReference(estado).toUpperCase()
  const original = normalizeReference(estadoOriginal).toUpperCase()
  return ESTADOS_RETIRO_CONFIRMADO.has(primary) || ESTADOS_RETIRO_CONFIRMADO.has(original)
}

export const isMuestreoHormigonOT = (ot: MuestreoOtInput): boolean => {
  const jsonObj = getJsonObject(ot.jsonOT)
  const jsonDocVer = normalizeReference(jsonObj.FKLBDOCVER).toUpperCase()
  if (jsonDocVer.startsWith('R-12-99')) return false
  const fklbdocver = normalizeReference(ot.fklbdocver).toUpperCase()
  const tipoCodigo = normalizeReference(ot.tipoOT?.codigo).toUpperCase()
  return fklbdocver.startsWith('R-12-39') || tipoCodigo === 'R-12-39'
}

const getCantidadProbetasRequeridas = (ot: MuestreoOtInput): number => {
  if (typeof ot.hormigonFresco?.cantidadProbetas === 'number') {
    return Math.max(0, ot.hormigonFresco.cantidadProbetas)
  }
  const respuesta = getRespuestaFromJsonOT(ot.jsonOT)
  const directCount = parsePositiveNumber(respuesta.cantidad_probetas)
  if (directCount !== null) return directCount
  if (Array.isArray(respuesta.probetas)) {
    return respuesta.probetas.reduce((acc, item) => {
      const qty = parsePositiveNumber(item?.cantidad)
      return acc + (qty ?? 0)
    }, 0)
  }
  return 0
}

export const extractRetiroInfo = (retiro: RetiroOtInput): NormalizedRetiroInfo | null => {
  if (!isRetiroConfirmadoEstado(retiro.estado, retiro.estadoOriginal)) return null
  const respuesta = getRespuestaFromJsonOT(retiro.jsonOT)
  const otMuestreo = normalizeReference(respuesta.ot_muestreo || retiro.retiroProbeta?.otMuestreo)
  if (!otMuestreo) return null
  const tarjetas = extractTarjetas(retiro.numeroTarjeta, respuesta, retiro.retiroProbeta?.numTarjeta)
  const cantidadRetirada =
    parsePositiveNumber(respuesta.cantidad_retirada) ??
    parsePositiveNumber(respuesta.probetas_retiradas) ??
    parsePositiveNumber(respuesta.cantidad_probetas)
  return {
    otMuestreo,
    tarjetas,
    cantidadRetirada
  }
}

export const buildRetirosByMuestreoMap = (retiros: RetiroOtInput[]): Map<string, NormalizedRetiroInfo[]> => {
  const map = new Map<string, NormalizedRetiroInfo[]>()
  retiros.forEach(retiro => {
    const info = extractRetiroInfo(retiro)
    if (!info) return
    const list = map.get(info.otMuestreo) || []
    list.push(info)
    map.set(info.otMuestreo, list)
  })
  return map
}

export const resolveOtEstadoRetiroProbeta = (
  ot: MuestreoOtInput,
  retirosByMuestreo: Map<string, NormalizedRetiroInfo[]>
): EstadoRetiroProbeta => {
  if (!isMuestreoHormigonOT(ot)) return 'NO_APLICA'
  const estadoUpper = normalizeReference(ot.estado).toUpperCase()
  const estadoOriginalUpper = normalizeReference(ot.estadoOriginal).toUpperCase()
  if (ESTADOS_MUESTREO_NO_APLICA.has(estadoUpper) || ESTADOS_MUESTREO_NO_APLICA.has(estadoOriginalUpper)) {
    return 'NO_APLICA'
  }
  const cantidadRequerida = getCantidadProbetasRequeridas(ot)
  if (cantidadRequerida <= 0) return 'NO_APLICA'
  if (ot.retiroProbeta) return 'RETIRADO'
  const clave = normalizeReference(ot.clave)
  const retiros = clave ? retirosByMuestreo.get(clave) || [] : []
  if (retiros.length === 0) return 'SIN_RETIRAR'
  const hasExplicitQuantities = retiros.some(item => item.cantidadRetirada !== null)
  if (hasExplicitQuantities) {
    const totalRetiradas = retiros.reduce((acc, item) => acc + (item.cantidadRetirada ?? 0), 0)
    return totalRetiradas >= cantidadRequerida ? 'RETIRADO' : 'SIN_RETIRAR'
  }
  const respuesta = getRespuestaFromJsonOT(ot.jsonOT)
  const tarjetasRequeridas = extractTarjetas(ot.numeroTarjeta, respuesta)
  if (tarjetasRequeridas.length > 1) {
    const tarjetasRetiradas = new Set<string>()
    retiros.forEach(item => item.tarjetas.forEach(t => tarjetasRetiradas.add(t)))
    if (tarjetasRetiradas.size > 0) {
      const todasCubiertas = tarjetasRequeridas.every(t => tarjetasRetiradas.has(t))
      return todasCubiertas ? 'RETIRADO' : 'SIN_RETIRAR'
    }
  }
  return 'RETIRADO'
}
