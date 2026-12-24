export interface OtEditLogEntry {
  numero: number
  fecha: string
  usuario: string
  usuarioId?: string | null
  descripcion: string
  camposModificados?: string[]
}

export interface OtEditAuditMetadata {
  generacionOriginal: string
  ediciones: OtEditLogEntry[]
}

export const OT_AUDIT_KEY = '_auditoriaEdicion'
export const OT_OBSERVACIONES_KEY = '_observacionesOT'

const OT_JSON_FIELD_LABELS: Record<string, string> = {
  item: 'Ítem',
  item_obs: 'Observación de ítem',
  marca: 'Marca',
  modelo: 'Modelo',
  codigo_equipo: 'Código de equipo',
  numero_de_serie: 'Número de serie',
  tipo_medicion: 'Tipo de medición',
  descrip_suelo: 'Descripción de suelo',
  observaciones: 'Observaciones',
  controles: 'Controles',
  lista_chequeo: 'Lista de chequeo',
  conteo_estandar_d: 'Conteo estándar D',
  conteo_estandar_h: 'Conteo estándar H',
  t_ambiente: 'T° ambiente (°C)',
  t_hormigon: 'T° hormigón (°C)',
  clima: 'Clima',
  regla: 'Regla',
  termometro: 'Termómetro',
  probetas: 'Probetas',
  cantidad: 'Cantidad',
  cantidad_probetas: 'Cantidad de probetas',
  nTarjetaArray: 'N° de tarjeta',
  numeros_tarjeta: 'N° de tarjeta',
  num_tarjeta: 'N° de tarjeta',
  CLAVE: 'Clave',
  ESTADO: 'Estado',
  FKLBRUTAS: 'Visita',
  CORRELATIV: 'Correlativo',
  FKLBDOCVER: 'Documento',
  FKLBRUTSER: 'Servicio'
}

const formatFallbackFieldLabel = (key: string): string => {
  if (OT_JSON_FIELD_LABELS[key]) return OT_JSON_FIELD_LABELS[key]
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim()
    .toLowerCase()
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key
}

const isDeepEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  if (typeof a !== typeof b || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((item, idx) => isDeepEqual(item, b[idx]))
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a as Record<string, unknown>)
    const keysB = Object.keys(b as Record<string, unknown>)
    if (keysA.length !== keysB.length) return false
    return keysA.every(key =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      isDeepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
    )
  }
  return false
}

export const detectModifiedJsonFields = (
  beforeJson: Record<string, any>,
  afterJson: Record<string, any>
): string[] => {
  const modified: string[] = []
  const addLabel = (key: string) => {
    const label = formatFallbackFieldLabel(key)
    if (!modified.includes(label)) {
      modified.push(label)
    }
  }
  const walk = (prev: Record<string, any>, next: Record<string, any>) => {
    const keys = Array.from(new Set([...Object.keys(prev || {}), ...Object.keys(next || {})]))
    for (const key of keys) {
      if (key === OT_AUDIT_KEY || key === OT_OBSERVACIONES_KEY) continue
      const prevVal = prev?.[key]
      const nextVal = next?.[key]
      if (isDeepEqual(prevVal, nextVal)) continue
      if (isPlainObject(prevVal) && isPlainObject(nextVal)) {
        walk(prevVal, nextVal)
      } else {
        addLabel(key)
      }
    }
  }
  walk(beforeJson || {}, afterJson || {})
  return modified
}

const isPlainObject = (value: unknown): value is Record<string, any> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

export const parseOtJson = (rawJson: unknown): Record<string, any> => {
  if (!rawJson) return {}
  if (typeof rawJson === 'string') {
    try {
      const parsed = JSON.parse(rawJson)
      return isPlainObject(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return isPlainObject(rawJson) ? rawJson : {}
}

export const extractOtEditAudit = (
  rawJson: unknown,
  fallbackCreatedAt?: Date | string | null
): { cleanJson: Record<string, any>; audit: OtEditAuditMetadata; observacionesOT: string } => {
  const parsed = parseOtJson(rawJson)
  const { [OT_AUDIT_KEY]: rawAudit, [OT_OBSERVACIONES_KEY]: rawObs, ...rest } = parsed
  const observacionesOT = typeof rawObs === 'string' ? rawObs : ''
  const fallbackIso =
    fallbackCreatedAt instanceof Date
      ? fallbackCreatedAt.toISOString()
      : typeof fallbackCreatedAt === 'string' && fallbackCreatedAt
        ? fallbackCreatedAt
        : ''
  const rawEdiciones = isPlainObject(rawAudit) && Array.isArray(rawAudit.ediciones) ? rawAudit.ediciones : []
  const ediciones: OtEditLogEntry[] = rawEdiciones
    .filter((entry): entry is Record<string, any> => isPlainObject(entry) && typeof entry.descripcion === 'string')
    .map((entry, idx) => ({
      numero: typeof entry.numero === 'number' ? entry.numero : idx + 1,
      fecha: typeof entry.fecha === 'string' ? entry.fecha : '',
      usuario: typeof entry.usuario === 'string' && entry.usuario.trim() ? entry.usuario : 'Usuario',
      usuarioId: entry.usuarioId ?? null,
      descripcion: entry.descripcion,
      camposModificados: Array.isArray(entry.camposModificados)
        ? entry.camposModificados.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        : undefined
    }))
  const generacionOriginal =
    isPlainObject(rawAudit) && typeof rawAudit.generacionOriginal === 'string' && rawAudit.generacionOriginal
      ? rawAudit.generacionOriginal
      : fallbackIso
  return {
    cleanJson: rest,
    observacionesOT,
    audit: {
      generacionOriginal,
      ediciones
    }
  }
}

export const appendOtEditAudit = (
  nextCleanJson: Record<string, any>,
  existingRawJson: unknown,
  existingCreatedAt: Date | string | null | undefined,
  newEntry: Omit<OtEditLogEntry, 'numero'>,
  observacionesOT?: string
): Record<string, any> => {
  const { audit, observacionesOT: existingObs } = extractOtEditAudit(existingRawJson, existingCreatedAt)
  const { [OT_AUDIT_KEY]: _ignoredAudit, [OT_OBSERVACIONES_KEY]: _ignoredObs, ...sanitizedNext } = nextCleanJson
  const nextObservaciones = observacionesOT !== undefined ? observacionesOT : existingObs
  const nextNumero = audit.ediciones.length + 1
  const nextAudit: OtEditAuditMetadata = {
    generacionOriginal: audit.generacionOriginal,
    ediciones: [
      ...audit.ediciones,
      {
        numero: nextNumero,
        fecha: newEntry.fecha,
        usuario: newEntry.usuario,
        usuarioId: newEntry.usuarioId ?? null,
        descripcion: newEntry.descripcion,
        ...(newEntry.camposModificados && newEntry.camposModificados.length > 0
          ? { camposModificados: newEntry.camposModificados }
          : {})
      }
    ]
  }
  return {
    ...sanitizedNext,
    ...(nextObservaciones ? { [OT_OBSERVACIONES_KEY]: nextObservaciones } : {}),
    [OT_AUDIT_KEY]: nextAudit
  }
}
