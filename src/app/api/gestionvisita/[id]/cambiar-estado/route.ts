import { NextResponse } from 'next/server'

import type { MotivoSuspension } from '@prisma/client';

import { prisma } from '@/lib/prisma'
import { areChargesEnabledForMinuta } from '@/lib/visit-reception-rules'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const visitaId = parseInt(params.id)

    if (isNaN(visitaId)) {
      return NextResponse.json({ error: 'ID de visita inválido' }, { status: 400 })
    }

    const data = await request.json()
    const {
      estado,
      ordenesTrabajoEstado,
      observacionEliminada,
      motivoSuspension,
      observacionSuspendida,
      observacionEnRevision,
      observacionAnulada,
      observacionRecibidaOK
    } = data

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

    if ((estado === 'EN_REVISION' || estado === 'ANULADA') &&
      !observacionEnRevision?.trim() && !observacionAnulada?.trim()) {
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
    } else if (estado === 'RECIBIDA_OK' || estado === 'RECIBIDA_PARCIAL') {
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
      updateData.comprobanteVisitaJSON = {
        ...(agendaExistente.comprobanteVisitaJSON as Record<string, any>),
        cargosHabilitadosParaMinuta: areChargesEnabledForMinuta(estado)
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

    // Al recepcionar (total o parcial), liberar a DISPONIBLE solo las OTs elegibles (no anuladas, canceladas, codificadas ni en revisión)
    if ((estado === 'RECIBIDA_OK' || estado === 'RECIBIDA_PARCIAL') && visita.ordenesTrabajo && visita.ordenesTrabajo.length > 0) {
      const estadosBloqueadosOT = ['ANULADA', 'CANCELADA', 'CODIFICADA', 'EN_REVISION']
      const otIdsALiberar = visita.ordenesTrabajo
        .filter(ot => !estadosBloqueadosOT.includes(ot.estado))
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
