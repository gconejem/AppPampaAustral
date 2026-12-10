import { NextResponse } from 'next/server'

import type { NextRequest } from 'next/server'

import { prisma } from '@/lib/prisma'
import { formatRut, normalizarRut } from '@/utils/rut-utils'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function POST(req: NextRequest) {
  const guard = await requireAuth({ anyPermissions: ['empresa.create'] })
  if (!guard.ok) return guard.response
  try {
    const body = await req.json()

    // Asegurar que mailRecepcionFactura sea un array
    const mailRecepcionFactura = Array.isArray(body.mailRecepcionFactura)
      ? body.mailRecepcionFactura
      : typeof body.mailRecepcionFactura === 'string'
        ? body.mailRecepcionFactura.split(',').map((email: string) => email.trim()).filter((email: string) => email !== '')
        : []

    // Usar una transacción para asegurar que todo se guarde correctamente
    const obra = await prisma.$transaction(async tx => {
      // Crear la obra principal con los campos requeridos
      const nuevaObra = await tx.obra.create({
        data: {
          numeroObra: body.numeroObra,
          fechaIngreso: new Date(body.fechaIngreso),
          estado: body.estado || 'activo',
          estadoObra: body.estadoObra,
          rut: body.rut,
          nombreCliente: body.nombreCliente,
          razonSocial: body.razonSocial,
          nombreObra: body.nombreObra,
          direccion: body.direccion,
          region: body.region,
          comuna: body.comuna,
          sector: body.sector,
          georreferencia: body.georreferencia,
          referencia: body.referencia,
          mandante: body.mandante,
          informeMandante: body.informeMandante || false,
          textoMandante: body.textoMandante,
          correos: body.correos || [],
          acreditacionPersonal: body.acreditacionPersonal || false,
          especificacionesTecnicas: body.especificacionesTecnicas || false,
          acreditacionEquipos: body.acreditacionEquipos || false,
          cartaCompromiso: body.cartaCompromiso || false,
          mandatoServiu: body.mandatoServiu || false,
          otrosRequisitos: body.otrosRequisitos || '',
          giro: body.giro,
          direccionComercial: body.direccionComercial,
          comunaFacturacion: body.comunaFacturacion,
          telefonoFacturacion: body.telefonoFacturacion,
          listaPrecios: body.listaPrecios,
          mailRecepcionFactura: mailRecepcionFactura,
          estadoPago: body.estadoPago || false,
          hes: body.hes || false,
          oc: body.oc || false,
          envioInformes: body.envioInformes || false,
          otrasReferencias: body.otrasReferencias,
          rutRepresentanteLegal: body.rutRepresentanteLegal || '',
          representanteLegal: body.representanteLegal || '',
          createdAt: new Date(),
          updatedAt: new Date()
        }
      })

      // Crear los contactos uno por uno dentro de la transacción
      for (const contacto of body.contactos || []) {
        // Buscar si el contacto ya existe por email o teléfono
        let contactoExistente = null

        if (contacto.email) {
          contactoExistente = await tx.contacto.findFirst({
            where: { email: contacto.email }
          })
        }

        if (!contactoExistente && contacto.telefono1) {
          contactoExistente = await tx.contacto.findFirst({
            where: { telefono1: contacto.telefono1 }
          })
        }

        let contactoId = null

        if (contactoExistente) {
          contactoId = contactoExistente.contactId
        } else {
          const nuevoContacto = await tx.contacto.create({
            data: {
              nombre: contacto.nombre,
              cargo: contacto.rol,
              email: contacto.email,
              telefono1: contacto.telefono1,
              telefono2: contacto.telefono2 || ''
            }
          })

          contactoId = nuevoContacto.contactId
        }

        // Crear la relación ContactoObra
        await tx.contactoObra.create({
          data: {
            nombre: contacto.nombre,
            rol: contacto.rol,
            email: contacto.email,
            telefono1: contacto.telefono1,
            telefono2: contacto.telefono2,
            isPrincipal: contacto.isPrincipal || false,
            obraId: nuevaObra.obraId,
            contactId: contactoId
          }
        })
      }

      // Retornar la obra con sus contactos
      return tx.obra.findUnique({
        where: { obraId: nuevaObra.obraId },
        include: {
          contactos: true
        }
      })
    })

    return NextResponse.json(obra, { status: 201 })
  } catch (error) {
    console.error('Error al crear obra:', error)

    return NextResponse.json(
      { error: 'Error al crear la obra', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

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

export async function GET(req: NextRequest) {
  const guard = await requireAuth()
  if (!guard.ok) return guard.response
  try {
    const { searchParams } = new URL(req.url)
    const rut = searchParams.get('rut')
    const search = searchParams.get('search')?.trim()
    const clienteId = searchParams.get('clienteId')
    const estadoObra = searchParams.get('estadoObra')?.trim()
    const lite = searchParams.get('lite') === 'true' || searchParams.get('lite') === '1'
    const limitParam = searchParams.get('limit')

    // Construir el filtro where dinámicamente
    const whereClause: any = {}

    if (estadoObra) {
      whereClause.estadoObra = estadoObra
    }

    let targetRut = rut

    // Si se proporciona clienteId, necesitamos buscar el RUT del cliente primero
    if (clienteId && !targetRut) {
      const cliente = await prisma.cliente.findUnique({
        where: { clienteId: parseInt(clienteId) },
        select: { rut: true }
      })

      if (cliente) {
        targetRut = cliente.rut
      }
    }

    if (targetRut) {
      const rutVariants = buildRutVariants(targetRut)
      whereClause.rut = rutVariants.length > 1
        ? { in: rutVariants, mode: 'insensitive' }
        : { equals: targetRut, mode: 'insensitive' }
    }

    if (search) {
      whereClause.OR = [
        { nombreObra: { contains: search, mode: 'insensitive' } },
        { numeroObra: { contains: search, mode: 'insensitive' } },
        { nombreCliente: { contains: search, mode: 'insensitive' } },
        { razonSocial: { contains: search, mode: 'insensitive' } },
        { direccion: { contains: search, mode: 'insensitive' } },
        { comuna: { contains: search, mode: 'insensitive' } }
      ]
    }

    if (lite) {
      const parsedLimit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 30, 1), 100) : 30
      const obrasLite = await prisma.obra.findMany({
        where: whereClause,
        select: {
          obraId: true,
          numeroObra: true,
          nombreObra: true,
          comuna: true,
          direccion: true,
          rut: true,
          nombreCliente: true,
          razonSocial: true,
          estadoObra: true
        },
        orderBy: { obraId: 'desc' },
        take: parsedLimit
      })

      return NextResponse.json(obrasLite)
    }

    const obras = await prisma.obra.findMany({
      where: whereClause,
      include: {
        contactos: true,
        cotizaciones: true,
        solicitudes: true
      }
    })

    // Ordenar las obras por número de obra de forma numérica
    obras.sort((a, b) => {
      const numA = parseInt(a.numeroObra) || 0
      const numB = parseInt(b.numeroObra) || 0
      return numA - numB
    })

    return NextResponse.json(obras)
  } catch (error) {
    console.error('Error al obtener obras:', error)

    return NextResponse.json({ error: 'Error al obtener obras' }, { status: 500 })
  }
}
