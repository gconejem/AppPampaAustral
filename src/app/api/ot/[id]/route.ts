import { NextResponse } from 'next/server'

import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { normalizeOrdenTrabajoTarjetas } from '@/lib/orden-trabajo-tarjetas'
import { OT_AUDIT_KEY, OT_OBSERVACIONES_KEY, appendOtEditAudit, extractOtEditAudit } from '@/lib/ot-edit-audit'
import { syncAgendaSuspensionEstado } from '@/lib/visit-suspension-sync'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const baseInclude = {
  tipoOT: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true
    }
  },
  agenda: {
    include: {
      obra: true,
      cliente: true,
      servicios: true
    }
  }
} as const

// GET /api/ot/[id] - Obtener una OT específica
export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    let ordenTrabajo: any = null

    try {
      ordenTrabajo = await prisma.ordenTrabajo.findUnique({
        where: { id: params.id },
        include: {
          aceptacionVisita: true,
          densidad: true,
          hormigonFresco: true,
          testigos: true,
          extraccionAsfaltica: true,
          muestreoMaterial: true,
          retiroProbeta: true,
          ...baseInclude
        }
      })
    } catch (fullIncludeError) {
      console.warn('GET /api/ot/[id]: fallo include completo, usando include base', {
        id: params.id,
        error: fullIncludeError
      })

      ordenTrabajo = await prisma.ordenTrabajo.findUnique({
        where: { id: params.id },
        include: baseInclude
      })
    }

    if (!ordenTrabajo) {
      return NextResponse.json({ error: 'Orden de trabajo no encontrada' }, { status: 404 })
    }

    // Enriquecer servicios sin romper el endpoint completo si un lookup de producto falla.
    if (ordenTrabajo.agenda?.servicios) {
      const serviciosConProducto = await Promise.all(
        ordenTrabajo.agenda.servicios.map(async (servicio: any) => {
          const codigo = String(servicio?.codigo ?? '').trim()

          if (!codigo) {
            return {
              ...servicio,
              area: null,
              familia: null,
              nombreProducto: servicio?.servicio ?? null
            }
          }

          try {
            // Usar findFirst evita fallar por diferencias inesperadas en el origen del dato.
            const producto = await prisma.producto.findFirst({
              where: { sku: codigo },
              select: {
                area: true,
                familia: true,
                nombre: true
              }
            })

            return {
              ...servicio,
              area: producto?.area ?? null,
              familia: producto?.familia ?? null,
              nombreProducto: producto?.nombre ?? servicio?.servicio ?? null
            }
          } catch (serviceError) {
            console.warn('No se pudo enriquecer servicio de agenda:', {
              ordenTrabajoId: params.id,
              agendaServicioId: servicio?.id,
              codigo,
              error: serviceError
            })

            return {
              ...servicio,
              area: null,
              familia: null,
              nombreProducto: servicio?.servicio ?? null
            }
          }
        })
      )

      ordenTrabajo.agenda.servicios = serviciosConProducto
    }
    if (ordenTrabajo.agendaId) {
      await syncAgendaSuspensionEstado(ordenTrabajo.agendaId)
    }
    return NextResponse.json(ordenTrabajo)
  } catch (error) {
    console.error('Error al obtener OT:', error)

    return NextResponse.json({ error: 'Error al obtener la orden de trabajo' }, { status: 500 })
  }
}

// PUT /api/ot/[id] - Actualizar una OT específica
export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const data = await request.json()
    const numeroTarjeta = normalizeOrdenTrabajoTarjetas(data.numeroTarjeta)

    // Verificar que la OT existe
    const existingOT = await prisma.ordenTrabajo.findUnique({
      where: { id: params.id }
    })

    if (!existingOT) {
      return NextResponse.json({ error: 'Orden de trabajo no encontrada' }, { status: 404 })
    }

    const ordenTrabajo = await prisma.ordenTrabajo.update({
      where: { id: params.id },
      data: {
        ...data,
        numeroTarjeta
      },
      include: {
        aceptacionVisita: true,
        densidad: true,
        hormigonFresco: true,
        testigos: true,
        extraccionAsfaltica: true,
        muestreoMaterial: true,
        retiroProbeta: true,
        tipoOT: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        agenda: {
          include: {
            obra: true,
            cliente: true,
            servicios: true
          }
        }
      }
    })

    // Enriquecer servicios sin romper la respuesta si falla algún producto.
    if (ordenTrabajo.agenda?.servicios) {
      const serviciosConProducto = await Promise.all(
        ordenTrabajo.agenda.servicios.map(async (servicio: any) => {
          const codigo = String(servicio?.codigo ?? '').trim()

          if (!codigo) {
            return {
              ...servicio,
              area: null,
              familia: null,
              nombreProducto: servicio?.servicio ?? null
            }
          }

          try {
            const producto = await prisma.producto.findFirst({
              where: { sku: codigo },
              select: {
                area: true,
                familia: true,
                nombre: true
              }
            })

            return {
              ...servicio,
              area: producto?.area ?? null,
              familia: producto?.familia ?? null,
              nombreProducto: producto?.nombre ?? servicio?.servicio ?? null
            }
          } catch (serviceError) {
            console.warn('No se pudo enriquecer servicio de agenda (PUT):', {
              ordenTrabajoId: params.id,
              agendaServicioId: servicio?.id,
              codigo,
              error: serviceError
            })

            return {
              ...servicio,
              area: null,
              familia: null,
              nombreProducto: servicio?.servicio ?? null
            }
          }
        })
      )

      ordenTrabajo.agenda.servicios = serviciosConProducto
    }
    if (ordenTrabajo.agendaId) {
      await syncAgendaSuspensionEstado(ordenTrabajo.agendaId)
    }
    return NextResponse.json(ordenTrabajo)
  } catch (error) {
    console.error('Error al actualizar OT:', error)

    return NextResponse.json({ error: 'Error al actualizar la orden de trabajo' }, { status: 500 })
  }
}

// PATCH /api/ot/[id] - Actualizar parcialmente una OT específica (para jsonOT, estado, fecha de generación y auditoría)
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const rawData = await request.json()
    const { editDescription, camposModificados, observacionesOT, ...restData } = rawData || {}
    const hasEditDescription = Object.prototype.hasOwnProperty.call(rawData || {}, 'editDescription')
    const hasObservacionesOT = Object.prototype.hasOwnProperty.call(rawData || {}, 'observacionesOT')
    const hasJsonOT = Object.prototype.hasOwnProperty.call(restData, 'jsonOT')
    const hasCreatedAt = Object.prototype.hasOwnProperty.call(restData, 'createdAt')
    const hasNumeroTarjeta = Object.prototype.hasOwnProperty.call(restData, 'numeroTarjeta')
    const numeroTarjeta = hasNumeroTarjeta ? normalizeOrdenTrabajoTarjetas(restData.numeroTarjeta) : undefined

    // Verificar que la OT existe
    const existingOT = await prisma.ordenTrabajo.findUnique({
      where: { id: params.id }
    })

    if (!existingOT) {
      return NextResponse.json({ error: 'Orden de trabajo no encontrada' }, { status: 404 })
    }

    const updateData: Record<string, any> = {
      ...restData,
      ...(hasNumeroTarjeta ? { numeroTarjeta } : {}),
      updatedAt: new Date()
    }

    if (hasCreatedAt) {
      const parsedCreatedAt = new Date(restData.createdAt)
      if (Number.isNaN(parsedCreatedAt.getTime())) {
        return NextResponse.json({ error: 'Fecha de generación inválida' }, { status: 400 })
      }
      updateData.createdAt = parsedCreatedAt
    }

    if (hasEditDescription) {
      const descripcion = typeof editDescription === 'string' ? editDescription.trim() : ''
      if (!descripcion) {
        return NextResponse.json({ error: 'Debe ingresar una descripción de la modificación' }, { status: 400 })
      }
      const session = await auth()
      const usuario = session?.user?.name || session?.user?.email || 'Usuario'
      const usuarioId = session?.user?.id || null
      const { cleanJson: existingCleanJson } = extractOtEditAudit(existingOT.jsonOT, existingOT.createdAt)
      const nextCleanJson = hasJsonOT ? extractOtEditAudit(restData.jsonOT, existingOT.createdAt).cleanJson : existingCleanJson
      const validCampos = Array.isArray(camposModificados)
        ? camposModificados.filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0)
        : undefined
      updateData.jsonOT = appendOtEditAudit(
        nextCleanJson,
        existingOT.jsonOT,
        existingOT.createdAt,
        {
          fecha: new Date().toISOString(),
          usuario,
          usuarioId,
          descripcion,
          camposModificados: validCampos
        },
        hasObservacionesOT ? (typeof observacionesOT === 'string' ? observacionesOT : '') : undefined
      )
    } else if (hasJsonOT || hasObservacionesOT) {
      // Preservar auditoría y observaciones existentes cuando se actualiza jsonOT o solo observacionesOT sin modal de edición
      const { audit: existingAudit, observacionesOT: existingObs, cleanJson: existingCleanJson } = extractOtEditAudit(
        existingOT.jsonOT,
        existingOT.createdAt
      )
      const nextCleanJson = hasJsonOT
        ? extractOtEditAudit(restData.jsonOT, existingOT.createdAt).cleanJson
        : existingCleanJson
      const nextObs = hasObservacionesOT
        ? (typeof observacionesOT === 'string' ? observacionesOT : '')
        : existingObs
      updateData.jsonOT = {
        ...nextCleanJson,
        ...(nextObs ? { [OT_OBSERVACIONES_KEY]: nextObs } : {}),
        ...(existingAudit.ediciones.length > 0 ? { [OT_AUDIT_KEY]: existingAudit } : {})
      }
    }

    // Solo actualizar los campos que se envían
    const ordenTrabajo = await prisma.ordenTrabajo.update({
      where: { id: params.id },
      data: updateData,
      include: baseInclude
    })
    if (ordenTrabajo.agendaId) {
      await syncAgendaSuspensionEstado(ordenTrabajo.agendaId)
    }
    return NextResponse.json(ordenTrabajo)
  } catch (error) {
    console.error('Error al actualizar OT:', error)

    return NextResponse.json({ error: 'Error al actualizar la orden de trabajo' }, { status: 500 })
  }
}

// DELETE /api/ot/[id] - Eliminar una OT específica
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    // Verificar que la OT existe
    const existingOT = await prisma.ordenTrabajo.findUnique({
      where: { id: params.id }
    })

    if (!existingOT) {
      return NextResponse.json({ error: 'Orden de trabajo no encontrada' }, { status: 404 })
    }

    await prisma.ordenTrabajo.delete({
      where: { id: params.id }
    })

    return NextResponse.json({ message: 'Orden de trabajo eliminada' })
  } catch (error) {
    console.error('Error al eliminar OT:', error)

    return NextResponse.json({ error: 'Error al eliminar la orden de trabajo' }, { status: 500 })
  }
}
