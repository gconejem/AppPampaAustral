import { NextResponse } from 'next/server'
import { liberarReservaCotizacion, reservarSiguienteNumeroCotizacion } from '@/lib/cotizacion-correlativo'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0'
}

export async function POST(request: Request) {
  try {
    let token: string | null = null
    try {
      const body = await request.json()
      token = typeof body?.token === 'string' ? body.token : null
    } catch {
      token = null
    }
    const reserva = await reservarSiguienteNumeroCotizacion(token)
    return NextResponse.json(reserva, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error('Error al reservar número de cotización:', error)
    return NextResponse.json({ error: 'Error al reservar número de cotización' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    let token = searchParams.get('token')
    let numeroCotizacion = searchParams.get('numeroCotizacion')
    if (!token && !numeroCotizacion) {
      try {
        const body = await request.json()
        token = typeof body?.token === 'string' ? body.token : null
        numeroCotizacion = typeof body?.numeroCotizacion === 'string' ? body.numeroCotizacion : null
      } catch {
        // Sin cuerpo JSON
      }
    }
    const liberadas = await liberarReservaCotizacion({ token, numeroCotizacion })
    return NextResponse.json({ ok: true, liberadas }, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error('Error al liberar número de cotización:', error)
    return NextResponse.json({ error: 'Error al liberar número de cotización' }, { status: 500 })
  }
}
