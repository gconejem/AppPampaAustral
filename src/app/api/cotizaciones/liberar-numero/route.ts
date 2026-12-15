import { NextResponse } from 'next/server'
import { liberarReservaCotizacion } from '@/lib/cotizacion-correlativo'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function POST(request: Request) {
  try {
    let token: string | null = null
    let numeroCotizacion: string | null = null
    const rawText = await request.text()
    if (rawText) {
      try {
        const parsed = JSON.parse(rawText)
        token = typeof parsed?.token === 'string' ? parsed.token : null
        numeroCotizacion = typeof parsed?.numeroCotizacion === 'string' ? parsed.numeroCotizacion : null
      } catch {
        // Cuerpo no JSON ignorado
      }
    }
    const liberadas = await liberarReservaCotizacion({ token, numeroCotizacion })
    return NextResponse.json({ ok: true, liberadas })
  } catch (error) {
    console.error('Error al liberar reserva de cotización:', error)
    return NextResponse.json({ error: 'Error al liberar reserva de cotización' }, { status: 500 })
  }
}
