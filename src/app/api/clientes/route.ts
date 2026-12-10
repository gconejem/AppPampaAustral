import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { prisma } from '@/lib/prisma'
import { formatRut, normalizarRut } from '@/utils/rut-utils'

export const dynamic = 'force-dynamic'
export const revalidate = 0
import { createCliente, getClientes, getClienteById, updateCliente, deleteCliente } from './index'
import { requireAuth } from '@/lib/auth-guard'

function buildRutVariants(rut: string): string[] {
  const variants = new Set<string>()
  const trimmed = rut.trim()
  if (trimmed) variants.add(trimmed)
  const formatted = formatRut(trimmed)
  if (formatted) variants.add(formatted)
  const normalized = normalizarRut(trimmed)
  if (normalized) {
    variants.add(normalized)
    if (normalized.length >= 2) {
      variants.add(`${normalized.slice(0, -1)}-${normalized.slice(-1)}`)
    }
  }
  return Array.from(variants)
}

// GET - Obtener todos los clientes (o modo ligero paginado con ?lite=true)
export async function GET(req: NextRequest) {
  const guard = await requireAuth()
  if (!guard.ok) return guard.response
  try {
    const { searchParams } = new URL(req.url)
    const lite = searchParams.get('lite') === 'true' || searchParams.get('lite') === '1'
    const search = searchParams.get('search')?.trim()
    const rut = searchParams.get('rut')?.trim()
    const clienteIdParam = searchParams.get('clienteId')?.trim()
    const estado = searchParams.get('estado')?.trim()
    const limitParam = searchParams.get('limit')

    if (lite) {
      const whereClause: any = {}

      if (estado) {
        whereClause.estado = estado
      }

      if (clienteIdParam) {
        const parsedId = parseInt(clienteIdParam, 10)
        if (!Number.isNaN(parsedId)) {
          whereClause.clienteId = parsedId
        }
      }

      if (rut) {
        const rutVariants = buildRutVariants(rut)
        whereClause.rut = rutVariants.length > 1
          ? { in: rutVariants, mode: 'insensitive' }
          : { equals: rut, mode: 'insensitive' }
      }

      if (search) {
        const orConditions: any[] = [
          { razonSocial: { contains: search, mode: 'insensitive' } },
          { nombreCliente: { contains: search, mode: 'insensitive' } },
          { rut: { contains: search, mode: 'insensitive' } }
        ]
        const rutNormalized = normalizarRut(search)
        if (rutNormalized && rutNormalized !== search.toUpperCase()) {
          orConditions.push({ rut: { contains: rutNormalized, mode: 'insensitive' } })
        }
        const rutFormatted = formatRut(search)
        if (rutFormatted && rutFormatted !== search) {
          orConditions.push({ rut: { contains: rutFormatted, mode: 'insensitive' } })
        }
        whereClause.OR = orConditions
      }

      const parsedLimit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 30, 1), 100) : 30
      const clientesLite = await prisma.cliente.findMany({
        where: whereClause,
        select: {
          clienteId: true,
          razonSocial: true,
          nombreCliente: true,
          rut: true,
          estado: true
        },
        orderBy: { razonSocial: 'asc' },
        take: parsedLimit
      })

      return NextResponse.json(clientesLite)
    }

    const clientes = await prisma.cliente.findMany({
      include: {
        clientesContactos: {
          include: {
            contacto: true
          }
        },
        condicionesComerciales: true,
        cotizaciones: true,
        solicitudes: true
      },
      orderBy: {
        fechaCreacion: 'desc'
      }
    })

    return NextResponse.json(clientes)
  } catch (error) {
    console.error('Error detallado al obtener clientes:', error)

    return NextResponse.json({ error: 'Error al obtener los clientes' }, { status: 500 })
  }
}

// POST - Crear un nuevo cliente
export async function POST(request: Request) {
  const guard = await requireAuth({ anyPermissions: ['empresa.create'] })
  if (!guard.ok) return guard.response
  try {
    const body = await request.json()

    console.log('Datos recibidos en POST:', body)

    const cliente = await prisma.cliente.create({
      data: {
        rut: body.rut,
        estado: body.estado,
        razonSocial: body.razonSocial,
        nombreCliente: body.nombreCliente,
        pais: body.pais,
        region: body.region,
        ciudad: body.ciudad || '',
        comuna: body.comuna || '',
        direccion: body.direccion || '',
        telefono: body.telefono || '',
        sitioWeb: body.sitioWeb || '',
        segmento: body.segmento || '',
        industria: body.industria || '',
        giro: body.giro || '',
        emailFacturacion: Array.isArray(body.emailFacturacion) ? body.emailFacturacion : [],
        otroRut: body.otroRut || '',
        representanteLegal: body.representanteLegal || '',
        fechaCreacion: new Date(body.fechaCreacion),
        clientesContactos: {
          create: body.clientesContactos.map((contacto: any) => ({
            contacto: {
              connect: {
                contactId: contacto.contactId
              }
            },
            cargo: contacto.cargo,
            isPrincipal: contacto.isPrincipal
          }))
        },
        condicionesComerciales: {
          create: body.condicionesComerciales.create
        }
      },
      include: {
        clientesContactos: {
          include: {
            contacto: true
          }
        },
        condicionesComerciales: true,
        cotizaciones: true,
        solicitudes: true
      }
    })

    console.log('Cliente creado:', cliente)

    return NextResponse.json(cliente, { status: 201 })
  } catch (error) {
    console.error('Error al crear cliente:', error)

    return NextResponse.json({ error: 'Error al crear el cliente' }, { status: 500 })
  }
}

// PUT - Actualizar un cliente
export async function PUT(request: Request) {
  const guard = await requireAuth({ anyPermissions: ['empresa.update'] })
  if (!guard.ok) return guard.response
  try {
    const body = await request.json()
    const { id, ...data } = body

    if (!id) {
      return NextResponse.json({ error: 'ID del cliente es requerido' }, { status: 400 })
    }

    const cliente = await updateCliente(id, data)

    return NextResponse.json(cliente)
  } catch (error) {
    console.error('Error updating client:', error)

    return NextResponse.json({ error: 'Error al actualizar el cliente' }, { status: 500 })
  }
}

// DELETE - Eliminar un cliente
export async function DELETE(request: Request) {
  const guard = await requireAuth({ anyPermissions: ['empresa.delete'] })
  if (!guard.ok) return guard.response
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ error: 'ID del cliente es requerido' }, { status: 400 })
    }

    await deleteCliente(Number(id))

    return NextResponse.json({ message: 'Cliente eliminado correctamente' })
  } catch (error) {
    console.error('Error deleting client:', error)

    return NextResponse.json({ error: 'Error al eliminar el cliente' }, { status: 500 })
  }
}
