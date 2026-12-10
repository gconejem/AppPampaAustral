import { NextResponse } from 'next/server'

import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireAuth({ anyPermissions: ['empresa.delete'] })
  if (!guard.ok) return guard.response
  try {
    const clienteId = parseInt(params.id)

    // Primero eliminar los contactos asociados
    await prisma.clienteContacto.deleteMany({
      where: {
        clienteId: clienteId
      }
    })

    // Eliminar las condiciones comerciales
    await prisma.condicionComercial.deleteMany({
      where: {
        clienteId: clienteId
      }
    })

    // Finalmente eliminar el cliente
    const deletedClient = await prisma.cliente.delete({
      where: {
        clienteId: clienteId
      }
    })

    return NextResponse.json(deletedClient)
  } catch (error) {
    console.error('Error al eliminar cliente:', error)

    return NextResponse.json({ error: 'Error al eliminar cliente' }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const guard = await requireAuth({ anyPermissions: ['empresa.update'] })
  if (!guard.ok) return guard.response
  try {
    const clienteId = parseInt(params.id)
    const data = await req.json()

    // Actualizar solo los datos básicos del cliente
    const clienteActualizado = await prisma.cliente.update({
      where: {
        clienteId: clienteId
      },
      data: {
        estado: data.estado,
        rut: data.rut,
        razonSocial: data.razonSocial,
        nombreCliente: data.nombreCliente,
        pais: data.pais,
        region: data.region,
        ciudad: data.ciudad,
        comuna: String(data.comuna),
        direccion: data.direccion,
        telefono: data.telefono,
        sitioWeb: data.sitioWeb,
        segmento: data.segmento,
        industria: data.industria,
        giro: data.giro,
        emailFacturacion: Array.isArray(data.emailFacturacion) ? data.emailFacturacion : []
      },
      include: {
        clientesContactos: {
          include: {
            contacto: true
          }
        },
        condicionesComerciales: true
      }
    })

    return NextResponse.json(clienteActualizado)
  } catch (error) {
    console.error('Error al actualizar cliente:', error)

    return NextResponse.json({ error: 'Error al actualizar cliente' }, { status: 500 })
  }
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireAuth()
  if (!guard.ok) return guard.response
  try {
    const clientId = parseInt(params.id, 10)
    if (Number.isNaN(clientId)) {
      return NextResponse.json({ error: 'ID de cliente inválido' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const lite = searchParams.get('lite') === 'true' || searchParams.get('lite') === '1'

    if (lite) {
      const clientLite = await prisma.cliente.findUnique({
        where: { clienteId: clientId },
        select: {
          clienteId: true,
          razonSocial: true,
          nombreCliente: true,
          rut: true,
          estado: true
        }
      })

      if (!clientLite) {
        return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 })
      }

      return NextResponse.json(clientLite)
    }

    const client = await prisma.cliente.findUnique({
      where: {
        clienteId: clientId
      },
      include: {
        clientesContactos: {
          include: {
            contacto: true
          }
        },
        condicionesComerciales: true
      }
    })

    if (!client) {
      return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 })
    }

    // Transformar los datos para que coincidan con la interfaz del frontend
    const clienteFormateado = {
      ...client,
      clientesContactos: client.clientesContactos.map(cc => ({
        contacto: cc.contacto,
        isPrincipal: cc.isPrincipal,
        cargo: cc.cargo,
        nombre: cc.nombre,
        email: cc.email,
        telefono1: cc.telefono1,
        telefono2: cc.telefono2
      })),
      condicionesComerciales: client.condicionesComerciales
    }

    console.log('Condiciones comerciales:', client.condicionesComerciales)
    console.log('Cliente formateado:', clienteFormateado)

    return NextResponse.json(clienteFormateado)
  } catch (error) {
    console.error('Error al obtener cliente:', error)

    return NextResponse.json({ error: 'Error al obtener cliente' }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireAuth({ anyPermissions: ['empresa.update'] })
  if (!guard.ok) return guard.response
  try {
    const clientId = parseInt(params.id)
    const data = await request.json()

    // Primero actualizamos el cliente
    await prisma.cliente.update({
      where: {
        clienteId: clientId
      },
      data: {
        estado: data.estado,
        razonSocial: data.razonSocial,
        nombreCliente: data.nombreCliente,
        pais: data.pais,
        region: data.region,
        ciudad: data.ciudad,
        comuna: data.comuna,
        direccion: data.direccion,
        telefono: data.telefono,
        sitioWeb: data.sitioWeb,
        segmento: data.segmento,
        industria: data.industria,
        giro: data.giro || '',
        emailFacturacion: Array.isArray(data.emailFacturacion) ? data.emailFacturacion : []
      }
    })

    // Actualizar condiciones comerciales
    if (data.condicionesComerciales) {
      await prisma.condicionComercial.upsert({
        where: {
          clienteId: clientId
        },
        update: {
          vendedor: data.condicionesComerciales.vendedor,
          condicionVenta: data.condicionesComerciales.condicionVenta,
          observaciones: data.condicionesComerciales.observaciones
        },
        create: {
          clienteId: clientId,
          vendedor: data.condicionesComerciales.vendedor,
          condicionVenta: data.condicionesComerciales.condicionVenta,
          observaciones: data.condicionesComerciales.observaciones
        }
      })
    }

    // Actualizar contactos si se proporcionaron
    if (data.clientesContactos) {
      console.log('Actualizando contactos:', data.clientesContactos)

      // Primero eliminamos todas las relaciones existentes
      await prisma.clienteContacto.deleteMany({
        where: {
          clienteId: clientId
        }
      })

      // Luego creamos las nuevas relaciones
      for (const contacto of data.clientesContactos) {
        console.log('Creando relación para contacto:', contacto)
        await prisma.clienteContacto.create({
          data: {
            clienteId: clientId,
            contactId: contacto.contactId,
            isPrincipal: contacto.isPrincipal,
            cargo: contacto.cargo || '',
            nombre: contacto.nombre || '',
            email: contacto.email || '',
            telefono1: contacto.telefono1 || '',
            telefono2: contacto.telefono2 || ''
          }
        })
      }
    }

    // Obtener el cliente actualizado con todas sus relaciones
    const clienteActualizado = await prisma.cliente.findUnique({
      where: {
        clienteId: clientId
      },
      include: {
        clientesContactos: {
          include: {
            contacto: true
          }
        },
        condicionesComerciales: true
      }
    })

    return NextResponse.json(clienteActualizado)
  } catch (error) {
    console.error('Error al actualizar cliente:', error)

    return NextResponse.json({ error: 'Error al actualizar cliente' }, { status: 500 })
  }
}
