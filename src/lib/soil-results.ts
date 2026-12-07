import { prisma } from '@/lib/prisma'
import { formatDateKeyDDMMYYYY, type SoilResultFormatted, type SoilResultInput } from '@/lib/agenda-diaria-report'

export interface ObraSoilMeta {
  comuna: string
  sector: string
}

export const buildComunaSector = (comuna?: string | null, sectorOrUbicacion?: string | null): string => {
  const cleanComuna = String(comuna ?? '').trim()
  const cleanDetail = String(sectorOrUbicacion ?? '').trim()
  if (cleanComuna && cleanDetail) {
    if (cleanDetail.toLowerCase().includes(cleanComuna.toLowerCase())) return cleanDetail
    return `${cleanComuna} / ${cleanDetail}`
  }
  return cleanDetail || cleanComuna || ''
}

export const formatSoilDate = (value: Date | string | null | undefined): { display: string; sort: number } => {
  if (!value) return { display: '—', sort: 0 }
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return { display: '—', sort: 0 }
  const dateKey = date.toISOString().slice(0, 10)
  return { display: formatDateKeyDDMMYYYY(dateKey), sort: date.getTime() }
}

export const formatAndSortSoilResults = (rows: SoilResultInput[]): SoilResultFormatted[] => {
  const formatted: SoilResultFormatted[] = rows.map(row => {
    const { display, sort } = formatSoilDate(row.fecha)
    return {
      procedencia: String(row.procedencia ?? '').trim() || '—',
      item: String(row.item ?? '').trim() || '—',
      fechaDisplay: display,
      fechaSort: sort,
      comunaSector: String(row.comunaSector ?? '').trim() || '—',
      rcm: String(row.rcm ?? '').trim() || '—',
      proctor: row.proctor ?? null,
      humedad: row.humedad ?? null,
      densidadMin: row.densidadMin ?? null,
      densidadMax: row.densidadMax ?? null
    }
  })
  formatted.sort((a, b) => {
    if (b.fechaSort !== a.fechaSort) return b.fechaSort - a.fechaSort
    return b.rcm.localeCompare(a.rcm, 'es', { numeric: true })
  })
  return formatted
}

export const buildSoilPeriodLabel = (rows: SoilResultFormatted[]): string => {
  const validDated = rows.filter(r => r.fechaSort > 0)
  if (validDated.length === 0) return ''
  const newest = validDated[0].fechaDisplay
  const oldest = validDated[validDated.length - 1].fechaDisplay
  return oldest === newest ? `Fecha: ${newest}` : `Período: ${oldest} al ${newest}`
}

export const fetchSoilResultsForObras = async (
  obraIds: number[],
  providedObraMetaById?: Map<number, ObraSoilMeta>
): Promise<SoilResultInput[]> => {
  const uniqueObraIds = Array.from(new Set(obraIds.filter(id => Number.isInteger(id) && id > 0)))
  if (uniqueObraIds.length === 0) return []

  const obraMetaById = new Map<number, ObraSoilMeta>(
    providedObraMetaById ? Array.from(providedObraMetaById.entries()) : []
  )
  const missingMetaIds = uniqueObraIds.filter(id => !obraMetaById.has(id))

  const [obrasMeta, referenciasDensidad, referenciasLbotmae, muestrasConResultados] = await Promise.all([
    missingMetaIds.length > 0
      ? prisma.obra.findMany({
          where: { obraId: { in: missingMetaIds } },
          select: { obraId: true, comuna: true, sector: true }
        })
      : Promise.resolve([]),
    prisma.referenciaDensidad.findMany({
      where: { obraId: { in: uniqueObraIds } },
      orderBy: [{ fecha: 'desc' }, { codigo: 'asc' }]
    }),
    prisma.referenciaLbotmae.findMany({
      where: { obraId: { in: uniqueObraIds } },
      select: { obraId: true, codigo: true, estado: true, item: true, procedencia: true, ubicacion: true }
    }),
    prisma.muestra.findMany({
      where: {
        rcm: { obraId: { in: uniqueObraIds } },
        resultadosEnsayo: { some: {} }
      },
      include: {
        rcm: {
          select: {
            obraId: true,
            numeroRcm: true,
            procedencia: true,
            item: true,
            ubicacionSector: true,
            fechaMuestreo: true,
            fechaIngreso: true
          }
        },
        resultadosEnsayo: true
      }
    })
  ])

  obrasMeta.forEach(obra => {
    obraMetaById.set(obra.obraId, {
      comuna: obra.comuna || '',
      sector: obra.sector || ''
    })
  })

  // Enriquecer códigos históricos con sector/ubicación desde formulario RCM si existen en Control Interno
  const refCodigos = Array.from(new Set(referenciasDensidad.map(r => r.codigo).filter(Boolean)))
  const rcmsPorCodigo =
    refCodigos.length > 0
      ? await prisma.rCM.findMany({
          where: {
            obraId: { in: uniqueObraIds },
            numeroRcm: { in: refCodigos }
          },
          select: {
            obraId: true,
            numeroRcm: true,
            procedencia: true,
            item: true,
            ubicacionSector: true
          }
        })
      : []

  const lbotmaeByKey = new Map(referenciasLbotmae.map(row => [`${row.obraId}::${row.codigo}`, row]))
  const rcmMetaByKey = new Map(
    rcmsPorCodigo.filter(row => row.obraId !== null).map(row => [`${row.obraId}::${row.numeroRcm}`, row])
  )

  const soilResults: SoilResultInput[] = []
  const seenSoilRcmKeys = new Set<string>()

  for (const ref of referenciasDensidad) {
    const key = `${ref.obraId}::${ref.codigo}`
    const lbot = lbotmaeByKey.get(key)
    if (lbot?.estado === 'F') continue
    const rcmMeta = rcmMetaByKey.get(key)
    const obraMeta = obraMetaById.get(ref.obraId)
    const procedencia = ref.procedencia || lbot?.procedencia || rcmMeta?.procedencia || ''
    const item = ref.item || lbot?.item || rcmMeta?.item || ''
    const ubicacion = rcmMeta?.ubicacionSector || ref.ubicacion || lbot?.ubicacion || obraMeta?.sector || ''
    soilResults.push({
      obraId: ref.obraId,
      procedencia,
      item,
      fecha: ref.fecha,
      comunaSector: buildComunaSector(obraMeta?.comuna, ubicacion),
      rcm: ref.codigo,
      proctor: ref.proctor,
      humedad: ref.humedad,
      densidadMin: ref.densidadMin,
      densidadMax: ref.densidadMax
    })
    seenSoilRcmKeys.add(key)
  }

  // Incorporar resultados técnicos registrados en el módulo de Control Interno (RCM / Muestra)
  for (const muestra of muestrasConResultados) {
    const rcm = muestra.rcm
    if (!rcm || rcm.obraId === null) continue
    const key = `${rcm.obraId}::${rcm.numeroRcm}`
    if (seenSoilRcmKeys.has(key)) continue
    let proctor: number | null = null
    let densidadMin: number | null = null
    let densidadMax: number | null = null
    let latestDate: Date | null = null
    for (const res of muestra.resultadosEnsayo) {
      if (typeof res.dmcs === 'number' && res.dmcs > 0) proctor = res.dmcs
      if (typeof res.drMinima === 'number' && res.drMinima > 0) densidadMin = res.drMinima
      if (typeof res.drMaxima === 'number' && res.drMaxima > 0) densidadMax = res.drMaxima
      const candidateDate = res.updatedAt || res.createdAt
      if (candidateDate && (!latestDate || candidateDate > latestDate)) {
        latestDate = candidateDate
      }
    }
    if (proctor === null && densidadMin === null && densidadMax === null) continue
    const obraMeta = obraMetaById.get(rcm.obraId)
    const ubicacion = muestra.ubicacionSector || rcm.ubicacionSector || obraMeta?.sector || ''
    soilResults.push({
      obraId: rcm.obraId,
      procedencia: muestra.procedencia || rcm.procedencia || '',
      item: muestra.item || rcm.item || '',
      fecha: latestDate || rcm.fechaMuestreo || rcm.fechaIngreso,
      comunaSector: buildComunaSector(obraMeta?.comuna, ubicacion),
      rcm: rcm.numeroRcm,
      proctor,
      humedad: null,
      densidadMin,
      densidadMax
    })
    seenSoilRcmKeys.add(key)
  }

  return soilResults
}
