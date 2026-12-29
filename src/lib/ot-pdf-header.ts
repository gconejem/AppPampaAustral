export const OT_PDF_PAGE_FORMAT = 'Letter' as const
export const OT_PDF_PAGE_MARGIN = '12mm'
export const OT_PDF_PAGE_MARGINS = {
  top: '12mm',
  right: '12mm',
  bottom: '15mm',
  left: '12mm'
} as const
export const OT_PDF_BORDER_COLOR = '#C0C4CC'
export const OT_PDF_DIVIDER_COLOR = '#D9DCE2'
export const OT_PDF_SURFACE_BG = '#F5F6F8'
export const OT_PDF_SUBTLE_BG = '#FAFBFC'
export const OT_PDF_ACCENT_COLOR = '#0000A8'

export const OT_NOMBRE_BY_CODIGO: Record<string, string> = {
  'R-12-03': 'Control de Compactación',
  'R-12-39': 'Muestreo de Hormigón Fresco',
  'R-12-99': 'Retiro de Probeta Hormigón',
  'R-12-27': 'Muestreo de Materiales',
  'R-12-58': 'Testigos',
  'R-12-31': 'Extracción Asfáltica',
  'R-12-69': 'Dosificación',
  'R-12-34': 'General',
  'X-1 001': 'Suspendido en Terreno',
  'X-1': 'Suspendido en Terreno'
}

export const getOTDisplayName = (codigo?: string | null, fallback?: string | null): string => {
  const normalized = (codigo || '').trim().toUpperCase()
  if (normalized && OT_NOMBRE_BY_CODIGO[normalized]) {
    return OT_NOMBRE_BY_CODIGO[normalized]
  }
  if (fallback && fallback.trim()) {
    return fallback.trim()
  }
  return 'Tipo de OT no definido'
}

export const OT_PDF_BASE_CSS = `
        @page {
          size: letter;
          margin: ${OT_PDF_PAGE_MARGINS.top} ${OT_PDF_PAGE_MARGINS.right} ${OT_PDF_PAGE_MARGINS.bottom} ${OT_PDF_PAGE_MARGINS.left};
        }
        * {
          box-sizing: border-box;
        }
        body {
          font-family: Arial, Helvetica, sans-serif;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
          margin: 0;
          padding: 0;
        }
`

export const OT_PDF_HEADER_CSS = `
        .ot-header {
          display: flex;
          align-items: stretch;
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          margin-bottom: 10px;
          min-height: 76px;
          box-sizing: border-box;
          font-family: Arial, Helvetica, sans-serif;
        }
        .ot-header-logo {
          width: 22%;
          border-right: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 6px 8px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          box-sizing: border-box;
        }
        .ot-header-logo img {
          max-width: 100%;
          max-height: 44px;
          width: auto;
          height: auto;
          object-fit: contain;
        }
        .ot-header-logo-fallback {
          font-weight: bold;
          font-size: 11pt;
          color: #0000A8;
          letter-spacing: 0.4px;
        }
        .ot-header-logo-caption {
          font-size: 7pt;
          line-height: 1.2;
          color: #222222;
          margin-top: 4px;
        }
        .ot-header-title {
          width: 48%;
          padding: 6px 8px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          box-sizing: border-box;
        }
        .ot-header-title-line {
          font-weight: bold;
          font-size: 11pt;
          line-height: 1.2;
          color: #111111;
        }
        .ot-header-subtitle {
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
          margin-top: 2px;
        }
        .ot-header-reference {
          font-size: 7pt;
          line-height: 1.25;
          color: #444444;
          margin-top: 2px;
        }
        .ot-header-meta {
          width: 30%;
          border-left: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 6px 8px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          text-align: left;
          box-sizing: border-box;
        }
        .ot-header-number {
          font-weight: bold;
          font-size: 11.5pt;
          line-height: 1.2;
          color: #0000A8;
          margin-bottom: 3px;
        }
        .ot-header-meta-line {
          font-size: 7.5pt;
          line-height: 1.25;
          color: #1A1A1A;
        }
`

export interface RenderOTHeaderOptions {
  logoBase64: string
  otNumber: string
  numberLabel?: string
  codigo: string
  titles: string[]
  subtitle?: string
  referenceHtml?: string
  fechaEmision?: string
  fechaAprobacion?: string
  revision?: string
}

export const renderOTHeaderHTML = ({
  logoBase64,
  otNumber,
  numberLabel = 'OT Nº',
  codigo,
  titles,
  subtitle,
  referenceHtml,
  fechaEmision = '',
  fechaAprobacion = '',
  revision = 'N° 00'
}: RenderOTHeaderOptions): string => {
  const logoHtml = logoBase64
    ? `<img src="${logoBase64}" alt="Logo PAMPA AUSTRAL">`
    : '<div class="ot-header-logo-fallback">PAMPA AUSTRAL</div>'
  const titlesHtml = titles
    .filter(Boolean)
    .map(line => `<div class="ot-header-title-line">${line}</div>`)
    .join('')
  const subtitleHtml = subtitle ? `<div class="ot-header-subtitle">${subtitle}</div>` : ''
  const refHtml = referenceHtml ? `<div class="ot-header-reference">${referenceHtml}</div>` : ''
  return `
      <div class="ot-header">
        <div class="ot-header-logo">
          ${logoHtml}
          <div class="ot-header-logo-caption">Laboratorio Oficial Acreditado<br>INN - CHILE</div>
        </div>
        <div class="ot-header-title">
          ${titlesHtml}
          ${subtitleHtml}
          ${refHtml}
        </div>
        <div class="ot-header-meta">
          <div class="ot-header-number">${numberLabel} ${otNumber}</div>
          <div class="ot-header-meta-line">Código: ${codigo}</div>
          <div class="ot-header-meta-line">Fecha de emisión:${fechaEmision ? ` ${fechaEmision}` : ''}</div>
          <div class="ot-header-meta-line">Fecha de aprobación:${fechaAprobacion ? ` ${fechaAprobacion}` : ''}</div>
          <div class="ot-header-meta-line">Revisión: ${revision}</div>
        </div>
      </div>`
}

export const renderOTFooterTemplate = (): string => `
  <div style="width:100%;padding:0 ${OT_PDF_PAGE_MARGINS.right} 0 ${OT_PDF_PAGE_MARGINS.left};box-sizing:border-box;font-family:Arial,Helvetica,sans-serif;font-size:7pt;line-height:1.25;color:#555555;text-align:right;">
    <span class="pageNumber"></span> de <span class="totalPages"></span>
  </div>
`

export const isTruthyPdfFlag = (value: unknown): boolean => {
  if (value === true || value === 1) return true
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    return normalized === 'true' || normalized === '1'
  }
  return false
}

export const formatProctorClienteNotice = (respuesta: Record<string, any> | null | undefined): string | null => {
  if (!respuesta || !isTruthyPdfFlag(respuesta.proctor_cliente)) return null
  const autoriza = String(respuesta.autoriza ?? '').trim() || '—'
  const fechaAnalisis = String(respuesta.fecha_analisis ?? '').trim() || '—'
  const referenciaInforme = String(respuesta.referencia_informe ?? '').trim() || '—'
  return `Resultados entregados por cliente, Autorizado por: ${autoriza}, Fecha Análisis: ${fechaAnalisis}, Referencia Informe: ${referenciaInforme}`
}

export const formatUbicacionObra = (comuna?: string | null, region?: string | null): string => {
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
