export const POST_RECEPTION_CONSULTA_STATES = ['RECIBIDA_OK', 'RECIBIDA_PARCIAL', 'CODIFICADA'] as const
export const BLOCKED_CORRECTION_VISIT_STATES = ['ANULADA', 'ELIMINADA'] as const
export const MINUTA_FACTURA_ADMIN_STATES = ['MINUTAS_OK', 'FACTURADO', 'PAGADO'] as const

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
  'cargosHabilitadosParaMinuta'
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
