import fs from 'fs'
import path from 'path'

import { NextResponse } from 'next/server'
import puppeteer from 'puppeteer'

import { prisma } from '@/lib/prisma'
import {
  buildAgendaDiariaReport,
  renderAgendaDiariaFooterTemplate,
  renderAgendaDiariaHTML,
  validateDateRange,
  type AgendaDiariaVisitInput,
  type SoilResultInput
} from '@/lib/agenda-diaria-report'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const sanitizeFilenamePart = (value: string): string => {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60)
}

const buildComunaSector = (comuna?: string | null, sectorOrUbicacion?: string | null): string => {
  const cleanComuna = String(comuna ?? '').trim()
  const cleanDetail = String(sectorOrUbicacion ?? '').trim()
  if (cleanComuna && cleanDetail) {
    if (cleanDetail.toLowerCase().includes(cleanComuna.toLowerCase())) return cleanDetail
    return `${cleanComuna} / ${cleanDetail}`
  }
  return cleanDetail || cleanComuna || ''
}

const extractDateParam = (value: unknown): string => {
  if (!value) return ''
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10)
    const parsed = new Date(trimmed)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10)
  }
  return ''
}

export async function POST(request: Request) {
  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null
  try {
    const body = await request.json()
    const laboratoristaId = String(body?.laboratoristaId || body?.laboratorista?.id || '').trim()
    const rawFechaInicio = extractDateParam(body?.fechaInicio || body?.fecha)
    const rawFechaFin = extractDateParam(body?.fechaFin || body?.fechaInicio || body?.fecha)

    if (!laboratoristaId) {
      return NextResponse.json({ error: 'Debe seleccionar un laboratorista.' }, { status: 400 })
    }

    const rangeValidation = validateDateRange(rawFechaInicio, rawFechaFin)
    if (!rangeValidation.ok) {
      return NextResponse.json({ error: rangeValidation.error }, { status: 400 })
    }

    const { fechaInicio, fechaFin } = rangeValidation
    const laboratorista = await prisma.user.findUnique({
      where: { id: laboratoristaId },
      select: { id: true, name: true, email: true }
    })

    if (!laboratorista) {
      return NextResponse.json({ error: 'El laboratorista seleccionado no fue encontrado.' }, { status: 404 })
    }

    const startUtc = new Date(`${fechaInicio}T00:00:00.000Z`)
    const endUtc = new Date(`${fechaFin}T23:59:59.999Z`)

    const agendas = await prisma.agenda.findMany({
      where: {
        estado: 'AGENDADA',
        fechaInicio: {
          gte: startUtc,
          lte: endUtc
        },
        asignados: {
          some: {
            userId: laboratoristaId
          }
        }
      },
      include: {
        cliente: true,
        obra: {
          include: {
            contactos: true
          }
        },
        servicios: true,
        contactos: true
      },
      orderBy: [{ fechaInicio: 'asc' }, { id: 'asc' }]
    })

    const serviceSkus = Array.from(
      new Set(
        agendas
          .flatMap(a => a.servicios.map(s => String(s.codigo || '').trim()))
          .filter(Boolean)
      )
    )
    const obraIds = Array.from(
      new Set(agendas.map(a => a.obraId).filter((id): id is number => typeof id === 'number'))
    )

    const [productos, referenciasDensidad, referenciasLbotmae, muestrasConResultados] = await Promise.all([
      serviceSkus.length > 0
        ? prisma.producto.findMany({
          where: { sku: { in: serviceSkus } },
          select: { sku: true, nombre: true, norma: true }
        })
        : Promise.resolve([]),
      obraIds.length > 0
        ? prisma.referenciaDensidad.findMany({
          where: { obraId: { in: obraIds } },
          orderBy: [{ fecha: 'desc' }, { codigo: 'asc' }]
        })
        : Promise.resolve([]),
      obraIds.length > 0
        ? prisma.referenciaLbotmae.findMany({
          where: { obraId: { in: obraIds } },
          select: { obraId: true, codigo: true, estado: true, item: true, procedencia: true, ubicacion: true }
        })
        : Promise.resolve([]),
      obraIds.length > 0
        ? prisma.muestra.findMany({
          where: {
            rcm: { obraId: { in: obraIds } },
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
        : Promise.resolve([])
    ])

    // Enriquecer códigos históricos con sector/ubicación desde formulario RCM si existen en Control Interno
    const refCodigos = Array.from(new Set(referenciasDensidad.map(r => r.codigo).filter(Boolean)))
    const rcmsPorCodigo =
      obraIds.length > 0 && refCodigos.length > 0
        ? await prisma.rCM.findMany({
          where: {
            obraId: { in: obraIds },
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

    const productoBySku = new Map(productos.map(p => [p.sku.trim(), p]))
    const obraMetaById = new Map<number, { comuna: string; sector: string }>()
    agendas.forEach(a => {
      if (a.obraId && a.obra && !obraMetaById.has(a.obraId)) {
        obraMetaById.set(a.obraId, {
          comuna: a.obra.comuna || '',
          sector: a.obra.sector || ''
        })
      }
    })

    const lbotmaeByKey = new Map(referenciasLbotmae.map(row => [`${row.obraId}::${row.codigo}`, row]))
    const rcmMetaByKey = new Map(
      rcmsPorCodigo
        .filter(row => row.obraId !== null)
        .map(row => [`${row.obraId}::${row.numeroRcm}`, row])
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

    const visits: AgendaDiariaVisitInput[] = agendas.map(agenda => {
      const contactoAgenda = agenda.contactos.find(c => c.isPrincipal) || agenda.contactos[0]
      const contactoObra = agenda.obra?.contactos?.find(c => c.isPrincipal) || agenda.obra?.contactos?.[0]
      const solicitante = contactoAgenda || contactoObra
      const clienteNombre =
        agenda.cliente?.razonSocial ||
        agenda.cliente?.nombreCliente ||
        agenda.obra?.razonSocial ||
        agenda.obra?.nombreCliente ||
        ''

      return {
        id: agenda.id,
        fechaInicio: agenda.fechaInicio,
        fechaFin: agenda.fechaFin,
        estado: agenda.estado,
        obraId: agenda.obraId,
        numeroObra: agenda.obra?.numeroObra || '',
        nombreObra: agenda.obra?.nombreObra || agenda.titulo || '',
        clienteNombre,
        comuna: agenda.comuna || agenda.obra?.comuna || '',
        direccion: agenda.direccion || agenda.obra?.direccion || '',
        sectorComercial: agenda.sectorComercial || agenda.sector || agenda.obra?.sector || '',
        referencia: agenda.referencia || agenda.obra?.referencia || '',
        georreferencia: agenda.georreferencia || agenda.obra?.georreferencia || '',
        solicitanteNombre: solicitante?.nombre || '',
        solicitanteTelefono: solicitante?.telefono1 || solicitante?.telefono2 || '',
        servicios: agenda.servicios.map(s => {
          const sku = String(s.codigo || '').trim()
          const producto = productoBySku.get(sku)
          return {
            codigo: sku,
            nombre: s.servicio || producto?.nombre || 'Servicio',
            cantidad: s.cantidad,
            norma: producto?.norma || null,
            observacion: s.observacion || null
          }
        })
      }
    })

    const report = buildAgendaDiariaReport({
      laboratoristaNombre: laboratorista.name || laboratorista.email || 'Laboratorista',
      fechaInicio,
      fechaFin,
      visits,
      soilResults
    })

    const logoPath = path.join(process.cwd(), 'public', 'images', 'logos', 'PAMPA_MG_2025_017-2.png')
    const logoBase64 = fs.existsSync(logoPath)
      ? `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`
      : ''

    const html = renderAgendaDiariaHTML(report, logoBase64)
    const footerTemplate = renderAgendaDiariaFooterTemplate(report)

    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security', '--disable-features=VizDisplayCompositor']
    })
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'domcontentloaded' })
    await page.evaluateHandle('document.fonts.ready')

    const pdfBuffer = await page.pdf({
      format: 'A4',
      landscape: false,
      printBackground: true,
      margin: { top: '8mm', right: '8mm', bottom: '18mm', left: '8mm' },
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate
    })

    const labSlug = sanitizeFilenamePart(report.laboratoristaNombre) || 'laboratorista'
    const rangeSlug = fechaInicio === fechaFin ? fechaInicio : `${fechaInicio}_al_${fechaFin}`
    const filename = `agenda-laboratorista-${labSlug}-${rangeSlug}.pdf`

    return new NextResponse(Buffer.from(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store'
      }
    })
  } catch (error) {
    console.error('Error al generar PDF de agenda diaria:', error)
    return NextResponse.json({ error: 'Error al generar el PDF de agenda del laboratorista.' }, { status: 500 })
  } finally {
    if (browser) {
      await browser.close().catch(() => { })
    }
  }
}
