// Manejo de estados de la visita (Gestión de Visitas): transiciones manuales autorizadas según secuencia.
// Recibida Parcial y Codificada son automáticas (Recepción Visita / Control Interno) y no se eligen manualmente.
export type VisitManualTarget = 'EN_REVISION' | 'RECIBIDA_OK' | 'ANULADA'

export interface VisitStatusAction {
  estado: VisitManualTarget
  accion: string
  descripcion: string
  requierePermiso?: string
}

export const VISIT_STATUS_ACTIONS: Record<VisitManualTarget, VisitStatusAction> = {
  EN_REVISION: {
    estado: 'EN_REVISION',
    accion: 'Enviar a revisión',
    descripcion: 'Existen observaciones generales que impiden recibir la visita. Las OTs conservan sus estados.'
  },
  RECIBIDA_OK: {
    estado: 'RECIBIDA_OK',
    accion: 'Marcar como recibida',
    descripcion:
      'Visita validada, con sus cargos confirmados y todas sus OTs resueltas operacionalmente. Las OTs elegibles quedan Disponibles.'
  },
  ANULADA: {
    estado: 'ANULADA',
    accion: 'Anular visita',
    descripcion:
      'Visita invalidada por error. Requiere permiso. Las OTs asociadas quedan anuladas, previa validación de dependencias.',
    requierePermiso: 'agenda.delete'
  }
}

export const VISIT_MANUAL_TRANSITIONS: Record<string, VisitManualTarget[]> = {
  COMPLETADA: ['EN_REVISION', 'RECIBIDA_OK', 'ANULADA'],
  SUSPENDIDA_TERRENO: ['EN_REVISION', 'RECIBIDA_OK', 'ANULADA'],
  EN_REVISION: ['RECIBIDA_OK', 'ANULADA'],
  RECIBIDA_PARCIAL: ['EN_REVISION', 'RECIBIDA_OK', 'ANULADA'],
  RECIBIDA_OK: ['EN_REVISION', 'ANULADA']
}

export const VISIT_STATUS_LABELS: Record<string, string> = {
  CREADA: 'Creada',
  ELIMINADA: 'Eliminada',
  AGENDADA: 'Agendada',
  SUSPENDIDA: 'Suspendida',
  SUSPENDIDA_TERRENO: 'Suspendida en terreno',
  COMPLETADA: 'Completada',
  EN_REVISION: 'En revisión',
  RECIBIDA_PARCIAL: 'Recibida parcial',
  RECIBIDA_OK: 'Recibida',
  CODIFICADA: 'Codificada',
  ANULADA: 'Anulada'
}

// Estados de OT que se consideran resueltos operacionalmente (EN_REVISION queda pendiente de resolución)
export const OT_PENDIENTES_RESOLUCION = ['EN_REVISION'] as const

// Estados de OT que impiden anular la visita (dependencias aguas abajo)
export const OT_ESTADOS_BLOQUEAN_ANULACION = ['CODIFICADA'] as const

export const getManualTransitions = (estadoActual?: string | null): VisitManualTarget[] =>
  (estadoActual && VISIT_MANUAL_TRANSITIONS[estadoActual]) || []

export const isManualTransitionAllowed = (estadoActual: string | null | undefined, estadoNuevo: string): boolean =>
  getManualTransitions(estadoActual).includes(estadoNuevo as VisitManualTarget)

export interface VisitStatusChangeLogEntry {
  fecha: string
  usuario: string
  usuarioId?: string | null
  estadoAnterior: string
  estadoNuevo: string
  motivo: string
}
