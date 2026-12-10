import { PrismaClient } from '@prisma/client'
import { requireAuth } from '@/lib/auth-guard'

const prisma = new PrismaClient()

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  const guard = await requireAuth({ roles: ['Administrador'] })
  if (!guard.ok) return guard.response
  try {
    const [productos, areas, familias, tipos, listasPrecio] = await Promise.all([
      prisma.producto.findMany(),
      prisma.producto.findMany({ select: { area: true }, distinct: ['area'] }),
      prisma.producto.findMany({ select: { familia: true }, distinct: ['familia'] }),
      prisma.producto.findMany({ select: { tipo: true }, distinct: ['tipo'] }),
      prisma.listaPrecio.findMany()
    ])

    const response = {
      productos,
      areas: areas.map(a => a.area).filter(Boolean),
      familias: familias.map(f => f.familia).filter(Boolean),
      tipos: tipos.map(t => t.tipo).filter(Boolean),
      listasPrecio
    }

    console.log('Datos cargados:', response)

    return Response.json(response)
  } catch (error) {
    console.error('Error en debug endpoint:', error)

    return new Response(JSON.stringify({ error: 'Error en debug endpoint' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}

export async function POST() {
  const guard = await requireAuth({ roles: ['Administrador'] })
  if (!guard.ok) return guard.response
  try {
    // Actualizar todos los productos que son paquetes
    const updated = await prisma.producto.updateMany({
      where: {
        tipo: 'Paquete'
      },
      data: {
        esPaquete: true
      }
    })

    return Response.json({ message: 'Paquetes actualizados', updated })
  } catch (error) {
    console.error('Error:', error)

    return Response.json({ error: 'Error al actualizar paquetes' }, { status: 500 })
  }
}
