import { NextResponse } from 'next/server'

import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// GET - Obtener todos los servicios activos
export async function GET() {
  const guard = await requireAuth()
  if (!guard.ok) return guard.response
  try {
    const servicios = await prisma.servicio.findMany({
      where: {
        estado: true
      },
      orderBy: {
        codigo: 'asc'
      }
    })

    return NextResponse.json(servicios)
  } catch (error) {
    console.error('Error al obtener servicios:', error)

    return NextResponse.json({ error: 'Error al obtener los servicios' }, { status: 500 })
  }
}

// POST - Crear un nuevo servicio
export async function POST(req: Request) {
  const guard = await requireAuth({ anyPermissions: ['agenda.create'] })
  if (!guard.ok) return guard.response
  try {
    const data = await req.json()

    const servicio = await prisma.servicio.create({
      data: {
        codigo: data.codigo,
        nombre: data.nombre,
        descripcion: data.descripcion,
        estado: true
      }
    })

    return NextResponse.json(servicio)
  } catch (error) {
    console.error('Error al crear servicio:', error)

    return NextResponse.json({ error: 'Error al crear el servicio' }, { status: 500 })
  }
}
