import { NextResponse } from 'next/server'

import { REGIONES_CHILE } from '@/data/clientData'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request, { params }: { params: { region: string } }) {
  const guard = await requireAuth()
  if (!guard.ok) return guard.response
  try {
    const region = decodeURIComponent(params.region) as keyof typeof REGIONES_CHILE
    const comunas = REGIONES_CHILE[region]?.comunas || []

    return NextResponse.json(comunas)
  } catch (error) {
    console.error('Error al obtener comunas:', error)

    return NextResponse.json({ error: 'Error al obtener las comunas' }, { status: 500 })
  }
}
