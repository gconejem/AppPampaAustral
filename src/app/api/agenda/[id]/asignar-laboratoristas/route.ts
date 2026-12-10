import { NextResponse } from 'next/server'

import type { EstadoAgenda } from '@prisma/client'

import { prisma } from '@/lib/prisma'
import { resolveAgendaEstado } from '@/utils/agendaStatusUtils'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireAuth({ anyPermissions: ['agenda.update'] })
  if (!guard.ok) return guard.response
  try {
    const id = parseInt(params.id)
    const { laboratoristas } = await request.json()

    // Verificar que la agenda existe
    const existeAgenda = await prisma.agenda.findUnique({
      where: { id },
      include: {
        asignados: true,
        servicios: true,
        contactos: true
      }
    })

    if (!existeAgenda) {
      return NextResponse.json({ error: 'Agenda no encontrada' }, { status: 404 })
    }

    if (existeAgenda.estado !== 'CREADA' && existeAgenda.estado !== 'AGENDADA') {
      return NextResponse.json(
        { error: 'Solo se puede asignar laboratorista cuando la visita está en estado Creada o Agendada' },
        { status: 400 }
      )
    }

    // Obtener los roles de laboratorista
    const rolesLaboratorista = await prisma.rol.findMany({
      where: {
        nombre: {
          in: ['Laboratorista', 'Laboratorista / E. de Área Sala']
        }
      }
    })

    if (rolesLaboratorista.length === 0) {
      return NextResponse.json({ error: 'Roles de laboratorista no encontrados' }, { status: 404 })
    }

    // Verificar que todos los usuarios existen y tienen alguno de los roles de laboratorista
    const usuarios = await prisma.user.findMany({
      where: {
        id: {
          in: laboratoristas
        },
        roles: {
          some: {
            rolId: {
              in: rolesLaboratorista.map(rol => rol.id)
            }
          }
        }
      }
    })

    if (usuarios.length !== laboratoristas.length) {
      return NextResponse.json({ error: 'Uno o más usuarios no existen o no tienen rol de laboratorista' }, { status: 400 })
    }

    // Eliminar asignaciones existentes
    await prisma.agendaAsignado.deleteMany({
      where: {
        agendaId: id
      }
    })

    // Crear nuevas asignaciones
    await prisma.agendaAsignado.createMany({
      data: laboratoristas.map((userId: string) => ({
        agendaId: id,
        userId,
        esPrincipal: false
      }))
    })

    // Si estaba en CREADA y ahora cumple campos obligatorios + laboratorista (incluyendo hora 00:00), pasa a AGENDADA
    const nuevoEstado = resolveAgendaEstado(existeAgenda.estado, {
      fechaInicio: existeAgenda.fechaInicio,
      fechaFin: existeAgenda.fechaFin,
      clienteId: existeAgenda.clienteId,
      obraId: existeAgenda.obraId,
      sectorComercial: existeAgenda.sectorComercial,
      region: existeAgenda.region,
      comuna: existeAgenda.comuna,
      direccion: existeAgenda.direccion,
      contactosCount: existeAgenda.contactos.length,
      serviciosCount: existeAgenda.servicios.length,
      laboratoristasCount: laboratoristas.length
    }) as EstadoAgenda

    if (nuevoEstado !== existeAgenda.estado) {
      await prisma.agenda.update({
        where: { id },
        data: { estado: nuevoEstado }
      })
    }

    // Obtener la agenda actualizada con las nuevas asignaciones
    const agendaActualizada = await prisma.agenda.findUnique({
      where: { id },
      include: {
        asignados: {
          include: {
            user: {
              include: {
                roles: {
                  include: {
                    rol: true
                  }
                }
              }
            }
          }
        }
      }
    })

    return NextResponse.json(agendaActualizada)
  } catch (error) {
    console.error('Error al asignar laboratoristas:', error)

    return NextResponse.json({ error: 'Error al asignar laboratoristas' }, { status: 500 })
  }
}
