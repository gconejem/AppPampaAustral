import { NextResponse } from 'next/server'

import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireAuth()
  if (!guard.ok) return guard.response
  try {
    const productos = await prisma.producto.findMany({
      include: {
        listasPrecios: {
          include: {
            listaPrecio: true
          },
          where: params.id !== 'all' ? { listaPrecioId: parseInt(params.id) } : undefined
        }
      }
    })

    // Formatear la respuesta
    const productosFormateados = productos.map(producto => ({
      productoId: producto.productoId,
      sku: producto.sku,
      nombre: producto.nombre,
      area: producto.area,
      familia: producto.familia,
      tipo: producto.tipo,
      precio: producto.precio,
      listasPrecios: producto.listasPrecios.map(plp => ({
        id: plp.id,
        precio: plp.precio,
        activo: plp.activo,
        listaPrecio: plp.listaPrecio
      }))
    }))

    return NextResponse.json(productosFormateados)
  } catch (error) {
    console.error('Error al obtener productos:', error)

    return NextResponse.json({ error: 'Error al obtener productos' }, { status: 500 })
  }
}
