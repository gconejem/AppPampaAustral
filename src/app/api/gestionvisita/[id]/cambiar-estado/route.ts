import { NextResponse } from 'next/server'

import type { MotivoSuspension } from '@prisma/client';

import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  areChargesEnabledForMinuta,
  hasChargesLinkedToMinutaOrFactura,
  isPostReceptionConsultaState,
  normalizeOtEstado,
  resolveVisitReceptionOutcome
} from '@/lib/visit-reception-rules'
import type { VisitReceptionOutcome } from '@/lib/visit-reception-rules'
import {
  OT_ESTADOS_BLOQUEAN_ANULACION,
  OT_PENDIENTES_RESOLUCION,
  VISIT_STATUS_ACTIONS,
  VISIT_STATUS_LABELS,
  isManualTransitionAllowed
} from '@/lib/visit-status-transitions'
import type { VisitManualTarget, VisitStatusChangeLogEntry } from '@/lib/visit-status-transitions'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const visitaId = parseInt(params.id)

    if (isNaN(visitaId)) {
      return NextResponse.json({ error: 'ID de visita inválido' }, { status: 400 })
    }

    const data = await request.json()
    // Cambio manual desde "Cambiar estado" (Gestión de Visitas): valida secuencia, permisos, dependencias y motivo obligatorio
    let logCambioEstado: VisitStatusChangeLogEntry | null = null
    if (data.cambioManual === true) {
      const session = await auth()
      const permisosUsuario: string[] = Array.isArray((session?.user as any)?.permissions)
        ? (session?.user as any).permissions
        : []
      if (!session?.user || !permisosUsuario.includes('agenda.update')) {
        return NextResponse.json({ error: 'No tiene autorización para cambiar el estado de la visita' }, { status: 403 })
      }
      const motivo = typeof data.motivo === 'string' ? data.motivo.trim() : ''
      if (!motivo) {
        return NextResponse.json({ error: 'Debe ingresar el motivo / observación del cambio' }, { status: 400 })
      }
      const agendaActual = await prisma.agenda.findUnique({
        where: { id: visitaId },
        select: {
          estado: true,
          comprobanteVisitaJSON: true,
          ordenesTrabajo: { select: { id: true, estado: true, RCM: { select: { id: true, estadoAdministrativo: true } } } }
        }
      })
      if (!agendaActual) {
        return NextResponse.json({ error: 'Visita no encontrada' }, { status: 404 })
      }
      const estadoActual = agendaActual.estado as string
      const labelActual = VISIT_STATUS_LABELS[estadoActual] || estadoActual
      if (!isManualTransitionAllowed(estadoActual, data.estado)) {
        return NextResponse.json(
          { error: `Transición no autorizada: ${labelActual} → ${VISIT_STATUS_LABELS[data.estado] || data.estado}` },
          { status: 409 }
        )
      }
      const accion = VISIT_STATUS_ACTIONS[data.estado as VisitManualTarget]
      if (accion.requierePermiso && !permisosUsuario.includes(accion.requierePermiso)) {
        return NextResponse.json({ error: 'No tiene permiso para anular visitas' }, { status: 403 })
      }
      const ots = agendaActual.ordenesTrabajo || []
      const cargosVinculados = hasChargesLinkedToMinutaOrFactura(agendaActual as any)
      if (data.estado === 'ANULADA') {
        if (cargosVinculados) {
          return NextResponse.json(
            { error: 'No se puede anular: existen cargos asociados a una minuta o factura' },
            { status: 409 }
          )
        }
        const otsConDependencias = ots.filter(
          ot => (OT_ESTADOS_BLOQUEAN_ANULACION as readonly string[]).includes(ot.estado) || (ot.RCM?.length || 0) > 0
        )
        if (otsConDependencias.length > 0) {
          return NextResponse.json(
            { error: `No se puede anular: ${otsConDependencias.length} OT(s) ya codificada(s) o con RCM asociado` },
            { status: 409 }
          )
        }
      }
      if (data.estado === 'RECIBIDA_OK') {
        const pendientes = ots.filter(ot => (OT_PENDIENTES_RESOLUCION as readonly string[]).includes(ot.estado))
        if (pendientes.length > 0) {
          return NextResponse.json(
            { error: `No se puede recibir: ${pendientes.length} OT(s) pendiente(s) de resolución (En revisión)` },
            { status: 409 }
          )
        }
        const comp = (agendaActual.comprobanteVisitaJSON as Record<string, any>) || {}
        const cargosConfirmados = comp.serviciosAdicionalesConfirmados === true || isPostReceptionConsultaState(estadoActual)
        if (!cargosConfirmados) {
          return NextResponse.json(
            { error: 'No se puede recibir: confirme primero los cargos de la visita en Recepción Visita' },
            { status: 409 }
          )
        }
      }
      if (data.estado === 'EN_REVISION' && cargosVinculados) {
        return NextResponse.json(
          { error: 'No se puede enviar a revisión: existen cargos asociados a una minuta o factura' },
          { status: 409 }
        )
      }
      if (data.estado === 'EN_REVISION') data.observacionEnRevision = motivo
      if (data.estado === 'ANULADA') data.observacionAnulada = motivo
      if (data.estado === 'RECIBIDA_OK') data.observacionRecibidaOK = motivo
      delete data.ordenesTrabajoEstado
      logCambioEstado = {
        fecha: new Date().toISOString(),
        usuario: session.user.name || session.user.email || 'Usuario autorizado',
        usuarioId: session.user.id || null,
        estadoAnterior: estadoActual,
        estadoNuevo: data.estado,
        motivo
      }
    }
    const {
      ordenesTrabajoEstado,
      observacionEliminada,
      motivoSuspension,
      observacionSuspendida,
      observacionAnulada,
      observacionRecibidaOK
    } = data
    let { estado, observacionEnRevision } = data
    const recepcionAutomatica = data.recepcionAutomatica === true
    const estadosOTRows = await prisma.estadoOT.findMany()
    const estadoOTMap = new Map<string, string>()
    estadosOTRows.forEach(item => {
      if (item.tipoJSON && item.estado) {
        estadoOTMap.set(item.tipoJSON.trim().toUpperCase(), item.estado.trim().toUpperCase())
      }
    })
    let receptionOutcome: VisitReceptionOutcome | null = null
    if (recepcionAutomatica) {
      const agendaRecepcion = await prisma.agenda.findUnique({
        where: { id: visitaId },
        include: {
          ordenesTrabajo: {
            include: { tipoOT: true },
            orderBy: { createdAt: 'asc' }
          }
        }
      })
      if (!agendaRecepcion) {
        return NextResponse.json({ error: 'Visita no encontrada' }, { status: 404 })
      }
      receptionOutcome = resolveVisitReceptionOutcome(agendaRecepcion.ordenesTrabajo || [], estadoOTMap)
      estado = receptionOutcome.estadoResultante
      if (estado === 'EN_REVISION' && !observacionEnRevision?.trim()) {
        observacionEnRevision = observacionRecibidaOK?.trim() || null
      }
    }

    // Validar que el estado sea uno de los permitidos
    const estadosPermitidos = [
      'CREADA', 'ELIMINADA', 'AGENDADA', 'SUSPENDIDA', 'SUSPENDIDA_TERRENO',
      'COMPLETADA', 'EN_REVISION', 'RECIBIDA_PARCIAL', 'ANULADA', 'RECIBIDA_OK', 'CODIFICADA'
    ]

    if (estado && !estadosPermitidos.includes(estado)) {
      return NextResponse.json({ error: 'Estado de visita no válido' }, { status: 400 })
    }

    // Validaciones específicas por estado
    if (estado === 'ELIMINADA' && !observacionEliminada?.trim()) {
      return NextResponse.json({ error: 'Debe proporcionar observaciones para eliminación' }, { status: 400 })
    }

    if (estado === 'SUSPENDIDA' && !motivoSuspension) {
      return NextResponse.json({ error: 'Debe proporcionar un motivo de suspensión' }, { status: 400 })
    }

    if (estado === 'SUSPENDIDA' && motivoSuspension === 'OTRO' && !observacionSuspendida?.trim()) {
      return NextResponse.json({ error: 'Debe especificar el motivo de suspensión' }, { status: 400 })
    }

    if (
      !recepcionAutomatica &&
      (estado === 'EN_REVISION' || estado === 'ANULADA') &&
      !observacionEnRevision?.trim() &&
      !observacionAnulada?.trim()
    ) {
      return NextResponse.json({ error: 'Debe proporcionar observaciones para este estado' }, { status: 400 })
    }

    // Preparar los datos para actualizar
    const updateData: any = { estado }

    // Manejar campos específicos según el estado
    if (estado === 'ELIMINADA') {
      updateData.observacionEliminada = observacionEliminada
      updateData.motivoSuspension = null
      updateData.observacionSuspendida = null
      updateData.observacionEnRevision = null
      updateData.observacionAnulada = null
      updateData.observacionRecibidaOK = null
    } else if (estado === 'SUSPENDIDA') {
      updateData.motivoSuspension = motivoSuspension as MotivoSuspension
      updateData.observacionSuspendida = motivoSuspension === 'OTRO' ? observacionSuspendida : null
      updateData.observacionEliminada = null
      updateData.observacionEnRevision = null
      updateData.observacionAnulada = null
      updateData.observacionRecibidaOK = null
    } else if (estado === 'EN_REVISION') {
      updateData.observacionEnRevision = observacionEnRevision
      updateData.observacionEliminada = null
      updateData.motivoSuspension = null
      updateData.observacionSuspendida = null
      updateData.observacionAnulada = null
      updateData.observacionRecibidaOK = null
    } else if (estado === 'ANULADA') {
      updateData.observacionAnulada = observacionAnulada
      updateData.observacionEliminada = null
      updateData.motivoSuspension = null
      updateData.observacionSuspendida = null
      updateData.observacionEnRevision = null
      updateData.observacionRecibidaOK = null
    } else if (estado === 'RECIBIDA_OK' || estado === 'RECIBIDA_PARCIAL' || (recepcionAutomatica && estado === 'SUSPENDIDA_TERRENO')) {
      updateData.observacionRecibidaOK = observacionRecibidaOK || null
      updateData.observacionEliminada = null
      updateData.motivoSuspension = null
      updateData.observacionSuspendida = null
      updateData.observacionEnRevision = null
      updateData.observacionAnulada = null
    } else {
      // Limpiar todos los campos de observación para otros estados
      updateData.observacionEliminada = null
      updateData.motivoSuspension = null
      updateData.observacionSuspendida = null
      updateData.observacionEnRevision = null
      updateData.observacionAnulada = null
      updateData.observacionRecibidaOK = null
    }

    // Sincronizar habilitación de cargos para minuta en comprobanteVisitaJSON (bloqueados en RECIBIDA_PARCIAL y ANULADA)
    const agendaExistente = await prisma.agenda.findUnique({
      where: { id: visitaId },
      select: { comprobanteVisitaJSON: true }
    })
    if (agendaExistente?.comprobanteVisitaJSON && typeof agendaExistente.comprobanteVisitaJSON === 'object') {
      const compPrevio = agendaExistente.comprobanteVisitaJSON as Record<string, any>
      const historialPrevio = Array.isArray(compPrevio.historialCambiosEstado) ? compPrevio.historialCambiosEstado : []
      updateData.comprobanteVisitaJSON = {
        ...compPrevio,
        cargosHabilitadosParaMinuta: areChargesEnabledForMinuta(estado),
        ...(logCambioEstado && { historialCambiosEstado: [...historialPrevio, logCambioEstado] })
      }
    }

    // Actualizar el estado de la visita (agenda)
    const visita = await prisma.agenda.update({
      where: { id: visitaId },
      data: updateData,
      include: {
        ordenesTrabajo: true
      }
    })

    // Recepción automática de visita: aplica exactamente el resultado calculado según el estado de las OTs
    if (recepcionAutomatica && receptionOutcome) {
      const otIdsALiberar = receptionOutcome.otIdsALiberar
      if (otIdsALiberar.length > 0) {
        await prisma.ordenTrabajo.updateMany({
          where: { id: { in: otIdsALiberar } },
          data: { estado: 'DISPONIBLE' }
        })
      }
      const ordenesTrabajoRaw = await prisma.ordenTrabajo.findMany({
        where: { agendaId: visitaId },
        include: { tipoOT: true },
        orderBy: { createdAt: 'asc' }
      })
      const ordenesTrabajo = ordenesTrabajoRaw.map(ot => ({
        ...ot,
        estadoOriginal: ot.estado,
        estado: normalizeOtEstado(ot.estado, estadoOTMap)
      }))
      let message = `Visita recepcionada correctamente y ${otIdsALiberar.length} OT(s) completada(s) liberada(s) a Disponible`
      if (estado === 'RECIBIDA_PARCIAL') {
        message = `Visita recepcionada parcialmente (Recibida Parcial): ${otIdsALiberar.length} OT(s) completada(s) liberada(s) a Disponible y ${receptionOutcome.enRevisionCount} OT(s) en revisión mantienen su estado`
      } else if (estado === 'SUSPENDIDA_TERRENO') {
        message = `Visita recepcionada como Suspendida en Terreno y ${otIdsALiberar.length} OT(s) completada(s) liberada(s) a Disponible`
      } else if (estado === 'EN_REVISION') {
        message = 'Visita derivada a En Revisión: todas las OTs están pendientes de resolución y no se liberaron OTs'
      }
      return NextResponse.json({
        visita,
        ordenesTrabajo,
        estadoResultante: estado,
        otIdsALiberar,
        message
      })
    }

    // Al recepcionar (manual o directa), liberar a DISPONIBLE solo las OTs Completadas
    if ((estado === 'RECIBIDA_OK' || estado === 'RECIBIDA_PARCIAL') && visita.ordenesTrabajo && visita.ordenesTrabajo.length > 0) {
      const otIdsALiberar = visita.ordenesTrabajo
        .filter(ot => normalizeOtEstado(ot.estado, estadoOTMap) === 'COMPLETADA')
        .map(ot => ot.id)

      if (otIdsALiberar.length > 0) {
        await prisma.ordenTrabajo.updateMany({
          where: { id: { in: otIdsALiberar } },
          data: { estado: 'DISPONIBLE' }
        })
      }

      const ordenesTrabajo = await prisma.ordenTrabajo.findMany({
        where: { agendaId: visitaId }
      })

      return NextResponse.json({
        visita,
        ordenesTrabajo,
        message:
          estado === 'RECIBIDA_PARCIAL'
            ? `Visita actualizada a RECIBIDA_PARCIAL y ${otIdsALiberar.length} OTs liberadas a DISPONIBLE`
            : `Visita actualizada a RECIBIDA_OK y ${otIdsALiberar.length} OTs actualizadas a DISPONIBLE`
      })
    }

    // Anulación manual: las OTs asociadas (no anuladas/canceladas) quedan anuladas
    if (logCambioEstado && estado === 'ANULADA') {
      const anuladas = await prisma.ordenTrabajo.updateMany({
        where: { agendaId: visitaId, estado: { notIn: ['ANULADA', 'CANCELADA'] } },
        data: { estado: 'ANULADA' }
      })
      const ordenesTrabajo = await prisma.ordenTrabajo.findMany({ where: { agendaId: visitaId } })
      return NextResponse.json({
        visita,
        ordenesTrabajo,
        message: `Visita anulada y ${anuladas.count} OT(s) anulada(s)`
      })
    }
    if (logCambioEstado) {
      const ordenesTrabajo = await prisma.ordenTrabajo.findMany({ where: { agendaId: visitaId } })
      return NextResponse.json({ visita, ordenesTrabajo, message: 'Visita enviada a revisión; las OTs conservan sus estados' })
    }
    // Si se proporcionó un estado para las órdenes de trabajo, actualizarlas
    if (ordenesTrabajoEstado && visita.ordenesTrabajo && visita.ordenesTrabajo.length > 0) {
      // Actualizar todas las órdenes de trabajo asociadas a esta visita
      await prisma.ordenTrabajo.updateMany({
        where: { agendaId: visitaId },
        data: { estado: ordenesTrabajoEstado }
      })

      // Obtener las órdenes de trabajo actualizadas
      const ordenesTrabajo = await prisma.ordenTrabajo.findMany({
        where: { agendaId: visitaId }
      })

      return NextResponse.json({
        visita,
        ordenesTrabajo
      })
    }

    return NextResponse.json({ visita })
  } catch (error) {
    console.error('Error al actualizar el estado de la visita:', error)

    return NextResponse.json({ error: 'Error al actualizar el estado de la visita' }, { status: 500 })
  }
}
