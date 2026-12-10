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
  type AgendaDiariaVisitInput
} from '@/lib/agenda-diaria-report'
import { fetchSoilResultsForObras } from '@/lib/soil-results'
import { requireAuth } from '@/lib/auth-guard'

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
  const guard = await requireAuth({ anyPermissions: ['agenda.read'] })
  if (!guard.ok) return guard.response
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

    const obraMetaById = new Map<number, { comuna: string; sector: string }>()
    agendas.forEach(a => {
      if (a.obraId && a.obra && !obraMetaById.has(a.obraId)) {
        obraMetaById.set(a.obraId, {
          comuna: a.obra.comuna || '',
          sector: a.obra.sector || ''
        })
      }
    })
    const [productos, soilResults] = await Promise.all([
      serviceSkus.length > 0
        ? prisma.producto.findMany({
            where: { sku: { in: serviceSkus } },
            select: { sku: true, nombre: true, norma: true }
          })
        : Promise.resolve([]),
      fetchSoilResultsForObras(obraIds, obraMetaById)
    ])
    const productoBySku = new Map(productos.map(p => [p.sku.trim(), p]))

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
