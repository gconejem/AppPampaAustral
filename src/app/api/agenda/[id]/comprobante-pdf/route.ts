import { NextResponse } from 'next/server'
import fs from 'fs'
import puppeteer from 'puppeteer'
import { prisma } from '@/lib/prisma'
import { hasVisitComprobante } from '@/lib/visit-reception-rules'
import {
  OT_PDF_BASE_CSS,
  OT_PDF_BORDER_COLOR,
  OT_PDF_DIVIDER_COLOR,
  OT_PDF_HEADER_CSS,
  OT_PDF_PAGE_MARGIN,
  OT_PDF_SURFACE_BG,
  getOTDisplayName,
  renderOTHeaderHTML
} from '@/lib/ot-pdf-header'
import { parseDateFromBackend } from '@/utils/dateUtils'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const formatUbicacionObra = (comuna?: string | null, region?: string | null): string => {
    const parts: string[] = []
    const comunaTrim = String(comuna || '').trim()
    const regionTrim = String(region || '').trim()
    if (comunaTrim) {
        parts.push(/^comuna\b/i.test(comunaTrim) ? comunaTrim : `Comuna de ${comunaTrim}`)
    }
    if (regionTrim) {
        parts.push(/^regi[oó]n\b/i.test(regionTrim) ? regionTrim : `Región de ${regionTrim}`)
    }
    return parts.join(' · ')
}

const formatEstadoOT = (estado?: string | null): string => {
    const raw = String(estado || '').trim()
    if (!raw) return 'Completado'
    const clean = raw.replace(/_/g, ' ').toLowerCase()
    return clean.charAt(0).toUpperCase() + clean.slice(1)
}

const resolveFirmaSrc = (acepVisita: Record<string, any>, comprobanteData: Record<string, any>): string => {
    const raw =
        acepVisita.firma ??
        acepVisita.firma_persona_recibe ??
        acepVisita.imagen_firma ??
        acepVisita.signature ??
        comprobanteData.firma ??
        ''
    const str = String(raw || '').trim()
    if (!str) return ''
    if (str.startsWith('data:image/') || str.startsWith('http://') || str.startsWith('https://')) {
        return str
    }
    return ''
}

// Función para renderizar el HTML del PDF para Comprobante de Visita (R-12-47)
function renderComprobanteVisitaHTML(agenda: any, logoBase64: string) {
    const comprobanteData = (agenda.comprobanteVisitaJSON as any) || {}
    const acepVisita = comprobanteData.ACEPVISITA || {}

    // Información del cliente y obra
    const cliente = agenda.cliente
    const obra = agenda.obra
    const ubicacionObra = formatUbicacionObra(obra?.comuna, obra?.region)

    // Información del laboratorista (principal o primer usuario asignado)
    const laboratorista =
        agenda.asignados?.find((item: any) => item.esPrincipal)?.user?.name ||
        agenda.asignados?.[0]?.user?.name ||
        'No asignado'
    const horaLlegada = acepVisita.hora_llegada || agenda.horaLlegada || ''
    const horaSalida = acepVisita.hora_salida || agenda.horaSalida || ''
    const movilizacionRaw = String(acepVisita.movilizacion ?? agenda.movilizacion ?? '').trim().toLowerCase()
    const movilizacionLabel = movilizacionRaw === 'si' || movilizacionRaw === 'sí' ? 'Sí' : 'No'
    const kmRaw = acepVisita.kms_adicionales ?? acepVisita.km_adicionales ?? agenda.kmAdicionales
    const kmAdicionalesLabel = kmRaw !== undefined && kmRaw !== null && String(kmRaw).trim() !== '' ? String(kmRaw) : 'N/A'

    // Persona que recibe y firma
    const nombrePersonaRecibe = String(
        acepVisita.nombre_persona_recibe ?? acepVisita.nombrePersonaRecibe ?? ''
    ).trim()
    const rutPersonaRecibe = String(acepVisita.rut_persona_recibe ?? acepVisita.rutPersonaRecibe ?? '').trim()
    const firmaSrc = resolveFirmaSrc(acepVisita, comprobanteData)

    // Fecha de la visita en formato DD/MM/AAAA
    const fechaVisita = agenda.fechaInicio ? parseDateFromBackend(agenda.fechaInicio) : new Date()
    const fechaFormateada = `${String(fechaVisita.getDate()).padStart(2, '0')}/${String(
        fechaVisita.getMonth() + 1
    ).padStart(2, '0')}/${fechaVisita.getFullYear()}`

    // Información de las órdenes de trabajo
    const ordenesTrabajo = agenda.ordenesTrabajo || []

    return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .details-block {
          margin-top: 4px;
          margin-bottom: 16px;
        }
        .detail-row {
          display: flex;
          align-items: flex-start;
          padding: 8px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .detail-label {
          width: 110px;
          font-weight: bold;
          color: #111111;
          flex-shrink: 0;
        }
        .detail-value {
          flex: 1;
          color: #1A1A1A;
        }
        .detail-subvalue {
          font-size: 9px;
          color: #555555;
          margin-top: 2px;
        }
        .detail-grid-3 {
          display: flex;
          align-items: center;
          padding: 8px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .detail-grid-col {
          flex: 1;
          display: flex;
          align-items: baseline;
          gap: 8px;
        }
        .detail-grid-label {
          font-weight: bold;
          color: #111111;
        }
        .detail-grid-value {
          color: #1A1A1A;
        }
        .table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 12px;
        }
        .table th,
        .table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 8px 10px;
          font-size: 9.5px;
          vertical-align: middle;
        }
        .table th {
          background-color: ${OT_PDF_SURFACE_BG};
          font-weight: bold;
          color: #111111;
          text-align: center;
        }
        .table th:nth-child(2),
        .table th:nth-child(5),
        .table td:nth-child(2),
        .table td:nth-child(5) {
          text-align: left;
        }
        .table td:nth-child(1),
        .table td:nth-child(3),
        .table td:nth-child(4) {
          text-align: center;
        }
        .signature-section {
          margin-top: 42px;
          width: 260px;
        }
        .signature-box {
          height: 62px;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding-bottom: 6px;
        }
        .signature-img {
          max-width: 220px;
          max-height: 56px;
          object-fit: contain;
        }
        .signature-line {
          border-top: 1px solid #8A8F99;
          padding-top: 6px;
          text-align: center;
          font-size: 9.5px;
          color: #1A1A1A;
          margin-bottom: 10px;
        }
        .signature-meta-row {
          display: flex;
          margin-bottom: 4px;
          font-size: 9.5px;
        }
        .signature-meta-label {
          width: 68px;
          font-weight: bold;
          color: #111111;
          flex-shrink: 0;
        }
        .signature-meta-value {
          flex: 1;
          color: #1A1A1A;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        numberLabel: 'Visita N°',
        otNumber: String(agenda.id),
        codigo: 'R-12-47',
        titles: ['ACEPTACIÓN VISITA TERRENO'],
        fechaEmision: '',
        fechaAprobacion: '',
        revision: '2'
      })}

      <!-- Información de la Visita -->
      <div class="details-block">
        <div class="detail-row">
          <div class="detail-label">Cliente:</div>
          <div class="detail-value">${cliente?.rut || ''} - ${cliente?.nombreCliente || ''}</div>
        </div>
        <div class="detail-row">
          <div class="detail-label">Obra:</div>
          <div class="detail-value">
            <div>${obra?.numeroObra || ''} - ${obra?.nombreObra || ''}</div>
            ${ubicacionObra ? `<div class="detail-subvalue">${ubicacionObra}</div>` : ''}
          </div>
        </div>
        <div class="detail-row">
          <div class="detail-label">Laboratorista:</div>
          <div class="detail-value">${laboratorista}</div>
        </div>
        <div class="detail-grid-3">
          <div class="detail-grid-col">
            <span class="detail-grid-label">Fecha:</span>
            <span class="detail-grid-value">${fechaFormateada}</span>
          </div>
          <div class="detail-grid-col">
            <span class="detail-grid-label">Hora llegada:</span>
            <span class="detail-grid-value">${horaLlegada}</span>
          </div>
          <div class="detail-grid-col">
            <span class="detail-grid-label">Hora salida:</span>
            <span class="detail-grid-value">${horaSalida}</span>
          </div>
        </div>
        <div class="detail-grid-3">
          <div class="detail-grid-col">
            <span class="detail-grid-label">Movilización:</span>
            <span class="detail-grid-value">${movilizacionLabel}</span>
          </div>
          <div class="detail-grid-col">
            <span class="detail-grid-label">Km adicionales:</span>
            <span class="detail-grid-value">${kmAdicionalesLabel}</span>
          </div>
          <div class="detail-grid-col"></div>
        </div>
      </div>

      <!-- Tabla de Órdenes de Trabajo -->
      <table class="table">
        <thead>
          <tr>
            <th style="width: 13%;">N° OT</th>
            <th style="width: 35%;">Descripción</th>
            <th style="width: 14%;">Tipo</th>
            <th style="width: 16%;">Estado</th>
            <th style="width: 22%;">Observaciones</th>
          </tr>
        </thead>
        <tbody>
          ${ordenesTrabajo.map((ot: any) => {
            const numeroOT = ot.numeroCorrelativo != null ? String(ot.numeroCorrelativo).padStart(6, '0') : ot.clave || ot.id
            const descripcionOT = getOTDisplayName(ot.tipoOT?.codigo, ot.tipoOT?.descripcion || ot.tipoOT?.codigo)
            const estadoOT = formatEstadoOT(ot.estadoOT?.estado || ot.estado)
            return `
            <tr>
              <td>${numeroOT}</td>
              <td>${descripcionOT}</td>
              <td>Digital</td>
              <td>${estadoOT}</td>
              <td>Sin Obs.</td>
            </tr>
          `
          }).join('')}
        </tbody>
      </table>

      <!-- Firma de quien recibe -->
      <div class="signature-section">
        <div class="signature-box">
          ${firmaSrc ? `<img src="${firmaSrc}" alt="Firma de quien recibe" class="signature-img">` : ''}
        </div>
        <div class="signature-line">Firma de quien recibe</div>
        <div class="signature-meta-row">
          <div class="signature-meta-label">Nombre:</div>
          <div class="signature-meta-value">${nombrePersonaRecibe}</div>
        </div>
        <div class="signature-meta-row">
          <div class="signature-meta-label">RUT:</div>
          <div class="signature-meta-value">${rutPersonaRecibe}</div>
        </div>
      </div>
    </body>
    </html>
  `
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
    try {
        const agendaId = parseInt(params.id)

        // Obtener la agenda con toda la información necesaria
        const agenda = await prisma.agenda.findUnique({
            where: { id: agendaId },
            include: {
                cliente: true,
                obra: true,
                asignados: {
                    include: {
                        user: true
                    }
                },
                ordenesTrabajo: {
                    include: {
                        tipoOT: true,
                        estadoOT: true
                    }
                }
            }
        })

        if (!agenda) {
            return new NextResponse('Agenda no encontrada', { status: 404 })
        }

        // Verificar que existe el comprobanteVisitaJSON real de terreno
        if (!hasVisitComprobante(agenda.comprobanteVisitaJSON)) {
            return new NextResponse('No se encontró el comprobante de visita', { status: 404 })
        }

        // Cargar logo como base64 (mismo que se usa en PDFs de OT)
        const logoPath = `${process.cwd()}/public/images/logos/PAMPA_MG_2025_017-2.png`
        const logoBase64 = fs.existsSync(logoPath)
            ? 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64')
            : ''

        // Generar HTML
        const html = renderComprobanteVisitaHTML(agenda, logoBase64)

        // Si la URL tiene ?preview=1, devolver HTML en lugar de PDF
        const url = new URL(request.url)
        if (url.searchParams.get('preview') === '1') {
            return new NextResponse(html, {
                headers: { 'Content-Type': 'text/html; charset=utf-8' }
            })
        }

        // Generar PDF usando Puppeteer
        const browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-web-security', '--disable-features=VizDisplayCompositor']
        })

        const page = await browser.newPage()
        await page.setContent(html, { waitUntil: 'networkidle0' })

        // Esperar a que las fuentes se carguen completamente
        await page.evaluateHandle('document.fonts.ready')
        await new Promise(resolve => setTimeout(resolve, 1000))

        const pdfBuffer = await page.pdf({
            format: 'A4',
            margin: {
                top: OT_PDF_PAGE_MARGIN,
                right: OT_PDF_PAGE_MARGIN,
                bottom: OT_PDF_PAGE_MARGIN,
                left: OT_PDF_PAGE_MARGIN
            },
            printBackground: true,
            preferCSSPageSize: true
        })

        await browser.close()

        // Generar nombre del archivo
        const fileName = `Comprobante_Visita_${agendaId}.pdf`
        const isDownload = url.searchParams.get('download') === '1'
        return new NextResponse(Buffer.from(pdfBuffer), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`
            }
        })

    } catch (error) {
        console.error('Error al generar PDF del comprobante de visita:', error)
        return new NextResponse('Error interno del servidor', { status: 500 })
    }
}
