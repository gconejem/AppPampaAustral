export const POST_RECEPTION_CONSULTA_STATES = ['RECIBIDA_OK', 'RECIBIDA_PARCIAL', 'CODIFICADA'] as const
export const BLOCKED_CORRECTION_VISIT_STATES = ['ANULADA', 'ELIMINADA'] as const
export const MINUTA_FACTURA_ADMIN_STATES = ['MINUTAS_OK', 'FACTURADO', 'PAGADO'] as const
export const OT_INCOMPLETA_STATES = ['EN_PROCESO', 'AGENDADA', 'INCOMPLETA', 'PENDIENTE'] as const
export const OT_YA_LIBERADA_STATES = ['DISPONIBLE', 'CODIFICADA'] as const
export const PRE_RECEPTION_SUSPENSION_SYNC_STATES = ['CREADA', 'AGENDADA', 'COMPLETADA'] as const
const OT_INACTIVE_SUSPENSION_STATES = ['ANULADA', 'CANCELADA'] as const

const OT_RAW_STATE_MAP: Record<string, string> = {
  C: 'COMPLETADA',
  P: 'EN_PROCESO',
  A: 'AGENDADA',
  X: 'CANCELADA'
}

export interface ReceptionOtInput {
  id: string
  estado?: string | null
  fklbdocver?: string | null
  tipoOT?: {
    codigo?: string | null
    descripcion?: string | null
  } | null
}

export type VisitReceptionTargetState = 'RECIBIDA_OK' | 'RECIBIDA_PARCIAL' | 'SUSPENDIDA_TERRENO' | 'EN_REVISION'

export interface VisitReceptionOutcome {
  estadoResultante: VisitReceptionTargetState
  otIdsALiberar: string[]
  completadasCount: number
  yaLiberadasCount: number
  enRevisionCount: number
  incompletasCount: number
  canceladasCount: number
  anuladasCount: number
  tieneSuspensionCompletada: boolean
}

export const normalizeOtEstado = (estado?: string | null, estadoMap?: Map<string, string>): string => {
  const raw = String(estado || '').trim().toUpperCase()
  if (!raw) return ''
  const mapped = estadoMap?.get(raw) || OT_RAW_STATE_MAP[raw]
  return mapped ? mapped.trim().toUpperCase() : raw
}

export const isSuspensionTerrenoOt = (ot: ReceptionOtInput): boolean => {
  const codigo = String(ot.tipoOT?.codigo || '').trim().toUpperCase()
  const docVer = String(ot.fklbdocver || '').trim().toUpperCase()
  return codigo === 'X-1' || docVer.startsWith('X-1')
}

export const isActiveSuspensionTerrenoOt = (ot: ReceptionOtInput, estadoMap?: Map<string, string>): boolean => {
  if (!isSuspensionTerrenoOt(ot)) return false
  const estado = normalizeOtEstado(ot.estado, estadoMap)
  return !(OT_INACTIVE_SUSPENSION_STATES as readonly string[]).includes(estado)
}

export const shouldPromoteAgendaToSuspendidaTerreno = (
  estadoActual: string | null | undefined,
  ots: ReceptionOtInput[],
  estadoMap?: Map<string, string>
): boolean => {
  if (!estadoActual || !(PRE_RECEPTION_SUSPENSION_SYNC_STATES as readonly string[]).includes(estadoActual)) {
    return false
  }
  const list = Array.isArray(ots) ? ots : []
  return list.some(ot => isActiveSuspensionTerrenoOt(ot, estadoMap))
}

export const resolveAgendaEstadoOnComprobante = (
  estadoActual: string | null | undefined,
  ots: ReceptionOtInput[],
  estadoMap?: Map<string, string>
): string => {
  const estado = estadoActual || 'AGENDADA'
  const isPreReception =
    estado === 'SUSPENDIDA_TERRENO' || (PRE_RECEPTION_SUSPENSION_SYNC_STATES as readonly string[]).includes(estado)
  if (!isPreReception) {
    return estado
  }
  const list = Array.isArray(ots) ? ots : []
  if (estado === 'SUSPENDIDA_TERRENO' || list.some(ot => isActiveSuspensionTerrenoOt(ot, estadoMap))) {
    return 'SUSPENDIDA_TERRENO'
  }
  return 'COMPLETADA'
}

export const resolveVisitReceptionOutcome = (
  ots: ReceptionOtInput[],
  estadoMap?: Map<string, string>
): VisitReceptionOutcome => {
  const list = Array.isArray(ots) ? ots : []
  const completadas: ReceptionOtInput[] = []
  const yaLiberadas: ReceptionOtInput[] = []
  const enRevision: ReceptionOtInput[] = []
  const incompletas: ReceptionOtInput[] = []
  const canceladas: ReceptionOtInput[] = []
  const anuladas: ReceptionOtInput[] = []
  for (const ot of list) {
    const estado = normalizeOtEstado(ot.estado, estadoMap)
    if (estado === 'COMPLETADA') completadas.push(ot)
    else if ((OT_YA_LIBERADA_STATES as readonly string[]).includes(estado)) yaLiberadas.push(ot)
    else if (estado === 'EN_REVISION') enRevision.push(ot)
    else if (estado === 'CANCELADA') canceladas.push(ot)
    else if (estado === 'ANULADA') anuladas.push(ot)
    else if ((OT_INCOMPLETA_STATES as readonly string[]).includes(estado)) incompletas.push(ot)
  }
  const tieneSuspensionCompletada =
    completadas.some(isSuspensionTerrenoOt) || yaLiberadas.some(isSuspensionTerrenoOt)
  const tieneResueltasOLiberables = completadas.length > 0 || yaLiberadas.length > 0
  let estadoResultante: VisitReceptionTargetState
  if (enRevision.length > 0) {
    estadoResultante = tieneResueltasOLiberables ? 'RECIBIDA_PARCIAL' : 'EN_REVISION'
  } else if (tieneSuspensionCompletada) {
    estadoResultante = 'SUSPENDIDA_TERRENO'
  } else {
    estadoResultante = 'RECIBIDA_OK'
  }
  const otIdsALiberar = estadoResultante === 'EN_REVISION' ? [] : completadas.map(ot => ot.id)
  return {
    estadoResultante,
    otIdsALiberar,
    completadasCount: completadas.length,
    yaLiberadasCount: yaLiberadas.length,
    enRevisionCount: enRevision.length,
    incompletasCount: incompletas.length,
    canceladasCount: canceladas.length,
    anuladasCount: anuladas.length,
    tieneSuspensionCompletada
  }
}

export interface VisitModificationLogEntry {
  fecha: string
  usuario: string
  usuarioId?: string | null
  motivo: string
  estadoVisita: string
}

export interface VisitCorrectionLogEntry {
  fecha: string
  usuario: string
  usuarioId?: string | null
  motivo: string
  estadoVisita: string
  clienteAnterior: { clienteId: number | null; nombreCliente: string; rut?: string | null }
  obraAnterior: { obraId: number | null; numeroObra: string; nombreObra: string }
  clienteNuevo: { clienteId: number; nombreCliente: string; rut?: string | null }
  obraNueva: { obraId: number; numeroObra: string; nombreObra: string }
  rcmsActualizados: number
}

const COMPROBANTE_METADATA_ONLY_KEYS = new Set([
  'historialModificaciones',
  'historialCambiosEstado',
  'historialCorreccionesVisita',
  'notificacionEmail',
  'cargosHabilitadosParaMinuta',
  'estadoOtsAppTerreno'
])

export const hasVisitComprobante = (comprobanteVisitaJSON: unknown): boolean => {
  if (!comprobanteVisitaJSON || typeof comprobanteVisitaJSON !== 'object' || Array.isArray(comprobanteVisitaJSON)) {
    return false
  }
  const keys = Object.keys(comprobanteVisitaJSON as Record<string, unknown>)
  return keys.some(key => !COMPROBANTE_METADATA_ONLY_KEYS.has(key))
}

export const isPostReceptionConsultaState = (estado?: string | null): boolean =>
  Boolean(estado && (POST_RECEPTION_CONSULTA_STATES as readonly string[]).includes(estado))

export const isBlockedCorrectionVisitState = (estado?: string | null): boolean =>
  Boolean(estado && (BLOCKED_CORRECTION_VISIT_STATES as readonly string[]).includes(estado))

export const areChargesEnabledForMinuta = (estado?: string | null): boolean => {
  if (!estado) return false
  if (estado === 'RECIBIDA_PARCIAL') return false
  return estado === 'RECIBIDA_OK' || estado === 'CODIFICADA'
}

export const hasChargesLinkedToMinutaOrFactura = (agenda: {
  comprobanteVisitaJSON?: any
  ordenesTrabajo?: Array<{ RCM?: Array<{ estadoAdministrativo?: string | null }> }>
}): boolean => {
  const comp = (agenda?.comprobanteVisitaJSON as Record<string, any>) || {}
  if (comp.cargosEnMinutaOFactura === true || Boolean(comp.minutaId) || Boolean(comp.facturaId)) {
    return true
  }
  const ots = Array.isArray(agenda?.ordenesTrabajo) ? agenda.ordenesTrabajo : []
  return ots.some(
    ot =>
      Array.isArray(ot.RCM) &&
      ot.RCM.some(
        rcm =>
          Boolean(
            rcm.estadoAdministrativo &&
              (MINUTA_FACTURA_ADMIN_STATES as readonly string[]).includes(rcm.estadoAdministrativo)
          )
      )
  )
}
