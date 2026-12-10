import { NextResponse } from 'next/server'

import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const equiposIniciales = [
  {
    codigo: 'EQ-001',
    nombre: 'Densímetro Nuclear',
    descripcion: 'Equipo para medición de densidad',
    estado: 'Activo',
    tipoEquipoId: 1 // Asumiendo que el tipo 1 existe
  },
  {
    codigo: 'EQ-002',
    nombre: 'Prensa Hidráulica',
    descripcion: 'Equipo para ensayos de compresión',
    estado: 'Activo',
    tipoEquipoId: 1 // Asumiendo que el tipo 1 existe
  },
  {
    codigo: 'EQ-003',
    nombre: 'Tamizador',
    descripcion: 'Equipo para análisis granulométrico',
    estado: 'Activo',
    tipoEquipoId: 1 // Asumiendo que el tipo 1 existe
  },
  {
    codigo: 'EQ-004',
    nombre: 'Cono de Arena',
    descripcion: 'Equipo para densidad in situ',
    estado: 'Activo',
    tipoEquipoId: 1 // Asumiendo que el tipo 1 existe
  }
]

export async function GET() {
  const guard = await requireAuth({ roles: ['Administrador'] })
  if (!guard.ok) return guard.response
  try {
    const equiposCreados = await Promise.all(
      equiposIniciales.map(equipo =>
        prisma.equipo.upsert({
          where: { codigo: equipo.codigo },
          update: equipo,
          create: equipo
        })
      )
    )

    return NextResponse.json(equiposCreados)
  } catch (error) {
    console.error('Error al crear equipos iniciales:', error)

    return NextResponse.json({ error: 'Error al crear equipos iniciales' }, { status: 500 })
  }
}
