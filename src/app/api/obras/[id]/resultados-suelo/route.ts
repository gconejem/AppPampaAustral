import { NextResponse } from 'next/server'

import { prisma } from '@/lib/prisma'
import { buildSoilPeriodLabel, fetchSoilResultsForObras, formatAndSortSoilResults } from '@/lib/soil-results'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const guard = await requireAuth({ anyPermissions: ['empresa.read', 'agenda.read', 'control.read', 'cotizaciones.read'] })
  if (!guard.ok) return guard.response
  try {
    const obraId = Number(params.id)
    if (!Number.isInteger(obraId) || obraId <= 0) {
      return NextResponse.json({ error: 'ID de obra inválido.' }, { status: 400 })
    }

    const obra = await prisma.obra.findUnique({
      where: { obraId },
      select: {
        obraId: true,
        numeroObra: true,
        nombreObra: true,
        comuna: true,
        sector: true,
        razonSocial: true,
        nombreCliente: true
      }
    })

    if (!obra) {
      return NextResponse.json({ error: 'Obra no encontrada.' }, { status: 404 })
    }

    const obraMetaById = new Map([[obra.obraId, { comuna: obra.comuna || '', sector: obra.sector || '' }]])
    const rawSoilResults = await fetchSoilResultsForObras([obra.obraId], obraMetaById)
    const resultados = formatAndSortSoilResults(rawSoilResults)

    const cutoffDate = new Date()
    cutoffDate.setUTCHours(0, 0, 0, 0)
    cutoffDate.setUTCFullYear(cutoffDate.getUTCFullYear() - 1)
    const cutoffTimestamp = cutoffDate.getTime()
    const recentCount = resultados.filter(r => r.fechaSort >= cutoffTimestamp).length

    return NextResponse.json({
      obra: {
        obraId: obra.obraId,
        numeroObra: obra.numeroObra || '',
        nombreObra: obra.nombreObra || '',
        comuna: obra.comuna || '',
        sector: obra.sector || '',
        clienteNombre: obra.razonSocial || obra.nombreCliente || ''
      },
      resultados,
      totalCount: resultados.length,
      recentCount,
      cutoffTimestamp,
      periodLabel: buildSoilPeriodLabel(resultados)
    })
  } catch (error) {
    console.error('Error al obtener resultados de suelo de la obra:', error)
    return NextResponse.json({ error: 'Error al obtener los resultados de suelo de la obra.' }, { status: 500 })
  }
}
