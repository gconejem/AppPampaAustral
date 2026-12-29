import assert from 'node:assert/strict'
import {
  OT_PDF_BASE_CSS,
  OT_PDF_BORDER_COLOR,
  OT_PDF_DIVIDER_COLOR,
  OT_PDF_HEADER_CSS,
  OT_PDF_PAGE_FORMAT,
  OT_PDF_PAGE_MARGIN,
  OT_PDF_PAGE_MARGINS,
  OT_PDF_SURFACE_BG,
  formatProctorClienteNotice,
  formatUbicacionObra,
  getOTDisplayName,
  isTruthyPdfFlag,
  renderOTFooterTemplate,
  renderOTHeaderHTML
} from './ot-pdf-header'

const run = () => {
  // 1. Verificar mapa oficial de códigos y nombres de OT
  assert.equal(getOTDisplayName('R-12-03'), 'Control de Compactación')
  assert.equal(getOTDisplayName('R-12-39'), 'Muestreo de Hormigón Fresco')
  assert.equal(getOTDisplayName('R-12-99'), 'Retiro de Probeta Hormigón')
  assert.equal(getOTDisplayName('R-12-27'), 'Muestreo de Materiales')
  assert.equal(getOTDisplayName('R-12-58'), 'Testigos')
  assert.equal(getOTDisplayName('R-12-31'), 'Extracción Asfáltica')
  assert.equal(getOTDisplayName('R-12-69'), 'Dosificación')
  assert.equal(getOTDisplayName('R-12-34'), 'General')
  assert.equal(getOTDisplayName('X-1 001'), 'Suspendido en Terreno')
  assert.equal(getOTDisplayName('X-1'), 'Suspendido en Terreno')
  assert.equal(getOTDisplayName('DESCONOCIDO', 'Personalizado'), 'Personalizado')
  assert.equal(getOTDisplayName(null, null), 'Tipo de OT no definido')

  // 2. Verificar CSS base y encabezado con hoja Carta, márgenes 12mm, tipografía Arial 9pt/7pt e interlineado 1.25
  assert.equal(OT_PDF_PAGE_FORMAT, 'Letter')
  assert.equal(OT_PDF_PAGE_MARGIN, '12mm')
  assert.deepEqual(OT_PDF_PAGE_MARGINS, { top: '12mm', right: '12mm', bottom: '15mm', left: '12mm' })
  assert.ok(OT_PDF_BASE_CSS.includes('size: letter;'))
  assert.ok(OT_PDF_BASE_CSS.includes('margin: 12mm 12mm 15mm 12mm;'))
  assert.ok(OT_PDF_BASE_CSS.includes('font-family: Arial, Helvetica, sans-serif;'))
  assert.ok(OT_PDF_BASE_CSS.includes('font-size: 9pt;'))
  assert.ok(OT_PDF_BASE_CSS.includes('line-height: 1.25;'))
  assert.equal(OT_PDF_DIVIDER_COLOR, '#D9DCE2')
  assert.equal(OT_PDF_SURFACE_BG, '#F5F6F8')
  assert.ok(OT_PDF_HEADER_CSS.includes(`border: 1px solid ${OT_PDF_BORDER_COLOR};`))
  assert.ok(OT_PDF_HEADER_CSS.includes(`border-right: 1px solid ${OT_PDF_BORDER_COLOR};`))
  assert.ok(OT_PDF_HEADER_CSS.includes(`border-left: 1px solid ${OT_PDF_BORDER_COLOR};`))
  assert.ok(OT_PDF_HEADER_CSS.includes('margin-bottom: 10px;'))
  assert.ok(OT_PDF_HEADER_CSS.includes('font-size: 7pt;'))
  assert.ok(!OT_PDF_HEADER_CSS.includes('#000;'))

  // 3. Verificar HTML con logo base64, leyenda, OT Nº y fechas vacías por defecto
  const htmlWithLogo = renderOTHeaderHTML({
    logoBase64: 'data:image/png;base64,AAAA',
    otNumber: '001275',
    codigo: 'R-12-03',
    titles: ['ORDEN DE TRABAJO', 'CONTROL DE COMPACTACIÓN'],
    subtitle: 'Método Nuclear',
    referenceHtml: 'Según 8.502.1 - 8.502.2 Diciembre 2003 MC-V8'
  })
  assert.ok(htmlWithLogo.includes('<img src="data:image/png;base64,AAAA" alt="Logo PAMPA AUSTRAL">'))
  assert.ok(htmlWithLogo.includes('Laboratorio Oficial Acreditado<br>INN - CHILE'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-number">OT Nº 001275</div>'))
  assert.ok(htmlWithLogo.includes('Código: R-12-03'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-meta-line">Fecha de emisión:</div>'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-meta-line">Fecha de aprobación:</div>'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-meta-line">Revisión: N° 00</div>'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-title-line">ORDEN DE TRABAJO</div>'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-title-line">CONTROL DE COMPACTACIÓN</div>'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-subtitle">Método Nuclear</div>'))
  assert.ok(htmlWithLogo.includes('<div class="ot-header-reference">Según 8.502.1 - 8.502.2 Diciembre 2003 MC-V8</div>'))

  // 4. Verificar fallback cuando no hay logo
  const htmlFallback = renderOTHeaderHTML({
    logoBase64: '',
    otNumber: '000042',
    codigo: 'R-12-69',
    titles: ['ORDEN DE TRABAJO', 'DOSIFICACIÓN']
  })
  assert.ok(htmlFallback.includes('<div class="ot-header-logo-fallback">PAMPA AUSTRAL</div>'))
  assert.ok(!htmlFallback.includes('<img'))

  // 5. Verificar soporte de Visita N° para Aceptación Visita Terreno (R-12-47)
  const htmlVisita = renderOTHeaderHTML({
    logoBase64: 'data:image/png;base64,BBBB',
    numberLabel: 'Visita N°',
    otNumber: '261',
    codigo: 'R-12-47',
    titles: ['ACEPTACIÓN VISITA TERRENO'],
    fechaEmision: '',
    fechaAprobacion: '',
    revision: '2'
  })
  assert.ok(htmlVisita.includes('<div class="ot-header-number">Visita N° 261</div>'))
  assert.ok(htmlVisita.includes('Código: R-12-47'))
  assert.ok(htmlVisita.includes('<div class="ot-header-meta-line">Fecha de emisión:</div>'))
  assert.ok(htmlVisita.includes('<div class="ot-header-meta-line">Fecha de aprobación:</div>'))
  assert.ok(htmlVisita.includes('<div class="ot-header-meta-line">Revisión: 2</div>'))

  // 6. Verificar pie de página con recuento "1 de n" abajo a la derecha en Arial 7pt
  const footerHtml = renderOTFooterTemplate()
  assert.ok(footerHtml.includes('font-family:Arial,Helvetica,sans-serif;'))
  assert.ok(footerHtml.includes('font-size:7pt;'))
  assert.ok(footerHtml.includes('text-align:right;'))
  assert.ok(footerHtml.includes('padding:0 12mm 0 12mm;'))
  assert.ok(footerHtml.includes('<span class="pageNumber"></span> de <span class="totalPages"></span>'))

  // 7. Verificar flag estricto y texto fijo de proctor_cliente
  assert.equal(isTruthyPdfFlag(true), true)
  assert.equal(isTruthyPdfFlag(1), true)
  assert.equal(isTruthyPdfFlag('true'), true)
  assert.equal(isTruthyPdfFlag('1'), true)
  assert.equal(isTruthyPdfFlag(false), false)
  assert.equal(isTruthyPdfFlag('false'), false)
  assert.equal(isTruthyPdfFlag(0), false)
  assert.equal(isTruthyPdfFlag('0'), false)
  assert.equal(isTruthyPdfFlag(null), false)
  assert.equal(
    formatProctorClienteNotice({
      proctor_cliente: true,
      autoriza: 'Nombre y Apellido',
      fecha_analisis: '02/11/2026',
      referencia_informe: 'Resultados 1234Afkd5'
    }),
    'Resultados entregados por cliente, Autorizado por: Nombre y Apellido, Fecha Análisis: 02/11/2026, Referencia Informe: Resultados 1234Afkd5'
  )
  assert.equal(
    formatProctorClienteNotice({
      proctor_cliente: 1,
      autoriza: 'Nlmrbe',
      fecha_analisis: null,
      referencia_informe: 'Nfkdk'
    }),
    'Resultados entregados por cliente, Autorizado por: Nlmrbe, Fecha Análisis: —, Referencia Informe: Nfkdk'
  )
  assert.equal(formatProctorClienteNotice({ proctor_cliente: 'false', autoriza: 'X' }), null)
  assert.equal(formatProctorClienteNotice({}), null)

  // 8. Verificar formato de ubicación de obra (Comuna · Región sin duplicar prefijos)
  assert.equal(formatUbicacionObra('Quillón', 'Ñuble'), 'Comuna de Quillón · Región de Ñuble')
  assert.equal(formatUbicacionObra('Comuna de Chillán', 'Región de Ñuble'), 'Comuna de Chillán · Región de Ñuble')
  assert.equal(formatUbicacionObra('', 'Biobío'), 'Región de Biobío')
  assert.equal(formatUbicacionObra(null, null), '')

  console.log('ot-pdf-header.test.ts: ALL PASSED')
}

run()
