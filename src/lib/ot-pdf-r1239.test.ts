import assert from 'node:assert/strict'
import { OT_PDF_ACCENT_COLOR, OT_PDF_BORDER_COLOR, OT_PDF_SUBTLE_BG, OT_PDF_SURFACE_BG } from './ot-pdf-header'
import { renderMuestreoHormigonFrescoHTML } from './ot-pdf-r1239'

const run = () => {
  const fullOt = {
    id: 'ot-r1239-full',
    numeroCorrelativo: 1277,
    tipoOT: { codigo: 'R-12-39', descripcion: 'Muestreo de Hormigón Fresco' },
    user: { name: 'App Pruebas' },
    agenda: {
      cliente: { rut: '76800373-4', nombreCliente: 'CONIX Ingenieria y Construccion' },
      obra: {
        numeroObra: '9211',
        nombreObra: 'Conservación Obras de Riego Canal Quillón',
        comuna: 'Quillón',
        region: 'Ñuble'
      }
    },
    jsonOT: {
      RESPUESTA: {
        item: 'Muro boca',
        muestreado_por: 'Laboratorio',
        fecha_muestreo: '10/12/2026',
        hora_muestreo: '10:20',
        t_inicio_curado: 20,
        fecha_ingreso: '10/12/2026',
        lugar_extraccion: 'Sector Norte Canal Matriz',
        n_correlativo_muestra_obra: 'M-014',
        num_tarjeta: 45698,
        elemento_hormigonado: 'Muro de contención',
        ubicacion_hormigonado: 'Eje A-B Km 12.900',
        termometro: 'T-0-34',
        cono_abrams: 'L-0-50',
        vibradores: 'X-0-268',
        regla: 'L-0-09',
        tipo_probeta: '3MATHORPCI',
        cantidad_probetas: 3,
        clima: 'Nuboso',
        t_ambiente: 19.5,
        t_hormigon: 26.5,
        numero_guia: 'G-9001',
        numero_camion: 'C-12',
        patente_camion: 'ABCD-12',
        tipo_hormigon: 'G-25 (90) 20 8',
        ensayo_solicitado: 'PH001',
        hora_salida_planta: '09:09',
        hora_llegada_obra: '09:45',
        hora_inicio_descarga: '10:09',
        hora_termino_descarga: '10:15',
        tipo_transporte: 'Camión Mixer',
        volumen_hormigon: 7,
        cono_asentamiento: 8,
        tipo_muestra: 'Simple',
        compactacion_probeta: 'Vibrado',
        tipo_colocacion: 'Bombeado',
        caracteristicas_mezcla: 'Plástica',
        curado_inicial: ['Polietileno', 'Caja térmica'],
        codigo_moldes: '190-214-227',
        procedencia_hormigon: 'Planta Chillán',
        observaciones: 'Sin novedad en terreno',
        probetas: [
          { cantidad: '1', dias: 7 },
          { cantidad: '2', dias: 28 }
        ]
      }
    }
  }

  const html = renderMuestreoHormigonFrescoHTML(fullOt, '', '001277')

  // 1. Verificar los tres subtítulos con fondo gris suave en el orden exacto
  assert.ok(html.includes(`.section-subtitle {`))
  assert.ok(html.includes(`background-color: ${OT_PDF_SURFACE_BG};`))
  const idxSub1 = html.indexOf('<div class="section-subtitle">Antecedentes del muestreo</div>')
  const idxSub2 = html.indexOf('<div class="section-subtitle">Equipos utilizados</div>')
  const idxSub3 = html.indexOf('<div class="section-subtitle">Datos del hormigón y confección de probetas</div>')
  assert.ok(idxSub1 > 0 && idxSub2 > idxSub1 && idxSub3 > idxSub2, 'Los 3 subtítulos deben existir en orden')

  // 2. Verificar bloque Cliente / Obra con ubicación en sublínea
  assert.ok(html.includes('76800373-4 - CONIX Ingenieria y Construccion'))
  assert.ok(html.includes('9211 - Conservación Obras de Riego Canal Quillón'))
  assert.ok(html.includes('<div class="info-subvalue">Comuna de Quillón · Región de Ñuble</div>'))

  // 3. Verificar distribución exacta de las 6 filas en Antecedentes del muestreo
  const antecedentesSection = html.slice(idxSub1, idxSub2)
  const rowMatches = [
    ...antecedentesSection.matchAll(
      /<div class="(info-row-(?:1col|2col|3col|4col))">([\s\S]*?)<\/div>\s*(?=<div class="info-row-|<\/div>)/g
    )
  ]
  assert.equal(rowMatches.length, 6, 'Antecedentes del muestreo debe tener exactamente 6 filas')
  assert.equal(rowMatches[0][1], 'info-row-2col')
  assert.ok(rowMatches[0][2].includes('Laboratorista:') && rowMatches[0][2].includes('Muestreado por:'))
  assert.equal(rowMatches[1][1], 'info-row-1col')
  assert.ok(rowMatches[1][2].includes('Ítem:') && rowMatches[1][2].includes('Muro boca'))
  assert.equal(rowMatches[2][1], 'info-row-4col')
  assert.ok(
    rowMatches[2][2].includes('Fecha muestreo:') &&
      rowMatches[2][2].includes('Hora muestreo:') &&
      rowMatches[2][2].includes('T° inicio curado:') &&
      rowMatches[2][2].includes('20 °C') &&
      rowMatches[2][2].includes('Fecha ingreso:')
  )
  assert.equal(rowMatches[3][1], 'info-row-1col')
  assert.ok(rowMatches[3][2].includes('Lugar de extracción:') && rowMatches[3][2].includes('Sector Norte Canal Matriz'))
  assert.equal(rowMatches[4][1], 'info-row-2col')
  assert.ok(
    rowMatches[4][2].includes('N° correlativo muestra para obra:') &&
      rowMatches[4][2].includes('M-014') &&
      rowMatches[4][2].includes('N° de tarjeta:') &&
      rowMatches[4][2].includes('<span class="tarjeta-value">45698</span>')
  )
  assert.equal(rowMatches[5][1], 'info-row-2col')
  assert.ok(
    rowMatches[5][2].includes('Elemento hormigonado:') &&
      rowMatches[5][2].includes('Muro de contención') &&
      rowMatches[5][2].includes('Ubicación elemento hormigonado:') &&
      rowMatches[5][2].includes('Eje A-B Km 12.900')
  )

  // 4. Verificar estilo azul corporativo y negrita en el valor del N° de tarjeta
  assert.ok(
    html.includes(`.tarjeta-value {\n          color: ${OT_PDF_ACCENT_COLOR};\n          font-weight: bold;\n        }`)
  )

  // 5. Verificar que los 4 equipos estén en una sola fila con 4 celdas (etiqueta izquierda, valor derecha)
  const equiposSection = html.slice(idxSub2, idxSub3)
  assert.ok(equiposSection.includes('<div class="equipment-grid">'))
  const cellMatches = equiposSection.match(/<div class="equipment-cell">/g) || []
  assert.equal(cellMatches.length, 4, 'Equipos utilizados debe tener exactamente 4 celdas en una sola fila')
  assert.ok(
    equiposSection.includes('Termómetro:') &&
      equiposSection.includes('T-0-34') &&
      equiposSection.includes('Cono Abrams:') &&
      equiposSection.includes('L-0-50') &&
      equiposSection.includes('Vibrador:') &&
      equiposSection.includes('X-0-268') &&
      equiposSection.includes('Regla:') &&
      equiposSection.includes('L-0-09')
  )

  // 6. Verificar distribución exacta de las 12 filas en Datos del hormigón y confección de probetas
  const idxNotes = html.indexOf('<div class="note-section">')
  const hormigonSection = html.slice(idxSub3, idxNotes)
  const hormigonRows = [
    ...hormigonSection.matchAll(
      /<div class="(info-row-(?:1col|2col|3col|4col))">([\s\S]*?)<\/div>\s*(?=<div class="info-row-|<\/div>)/g
    )
  ]
  assert.equal(hormigonRows.length, 12, 'Datos del hormigón debe tener exactamente 12 filas')
  assert.equal(hormigonRows[0][1], 'info-row-3col')
  assert.ok(
    hormigonRows[0][2].includes('Clima:') &&
      hormigonRows[0][2].includes('T° ambiente:') &&
      hormigonRows[0][2].includes('19,5 °C') &&
      hormigonRows[0][2].includes('T° hormigón:') &&
      hormigonRows[0][2].includes('26,5 °C')
  )
  assert.equal(hormigonRows[1][1], 'info-row-3col')
  assert.ok(
    hormigonRows[1][2].includes('Número de guía:') &&
      hormigonRows[1][2].includes('Número de camión:') &&
      hormigonRows[1][2].includes('Patente camión:')
  )
  assert.equal(hormigonRows[2][1], 'info-row-2col')
  assert.ok(
    hormigonRows[2][2].includes('Tipo de probeta:') &&
      hormigonRows[2][2].includes('Cilíndricas (300x150)') &&
      hormigonRows[2][2].includes('Cantidad de probetas:')
  )
  assert.equal(hormigonRows[3][1], 'info-row-1col')
  assert.ok(hormigonRows[3][2].includes('Tipo de hormigón:'))
  assert.equal(hormigonRows[4][1], 'info-row-1col')
  assert.ok(hormigonRows[4][2].includes('Ensayo solicitado:') && hormigonRows[4][2].includes('Compresión'))
  assert.equal(hormigonRows[5][1], 'info-row-2col')
  assert.ok(hormigonRows[5][2].includes('Hora salida planta:') && hormigonRows[5][2].includes('Hora llegada obra:'))
  assert.equal(hormigonRows[6][1], 'info-row-2col')
  assert.ok(
    hormigonRows[6][2].includes('Hora inicio descarga:') && hormigonRows[6][2].includes('Hora término descarga:')
  )
  assert.equal(hormigonRows[7][1], 'info-row-2col')
  assert.ok(
    hormigonRows[7][2].includes('Tipo de transporte:') && hormigonRows[7][2].includes('Procedencia del hormigón:')
  )
  assert.equal(hormigonRows[8][1], 'info-row-2col')
  assert.ok(
    hormigonRows[8][2].includes('Volumen hormigón:') &&
      hormigonRows[8][2].includes('7 m³') &&
      hormigonRows[8][2].includes('Cono asentamiento:') &&
      hormigonRows[8][2].includes('8 cm')
  )
  assert.equal(hormigonRows[9][1], 'info-row-2col')
  assert.ok(
    hormigonRows[9][2].includes('Tipo de muestra:') && hormigonRows[9][2].includes('Características de la mezcla:')
  )
  assert.equal(hormigonRows[10][1], 'info-row-2col')
  assert.ok(
    hormigonRows[10][2].includes('Compactación de la probeta:') && hormigonRows[10][2].includes('Tipo de colocación:')
  )
  assert.equal(hormigonRows[11][1], 'info-row-2col')
  assert.ok(hormigonRows[11][2].includes('Curado inicial:') && hormigonRows[11][2].includes('Código de los moldes:'))

  // 7. Verificar notas estándar tal cual en posición original (antes de probetas-section)
  assert.ok(html.includes(`border: 1px solid ${OT_PDF_BORDER_COLOR};`))
  assert.ok(html.includes(`background-color: ${OT_PDF_SUBTLE_BG};`))
  const idxProbetas = html.indexOf('<div class="probetas-section">')
  assert.ok(idxNotes > idxSub3 && idxProbetas > idxNotes, 'Notas deben mantenerse antes de probetas-section')

  // 8. Verificar manejo de campos vacíos y banderas *_na (sin unidades huérfanas)
  const naOt = {
    id: 'ot-r1239-na',
    numeroCorrelativo: 1291,
    tipoOT: { codigo: 'R-12-39' },
    user: { name: 'App Pruebas' },
    agenda: { cliente: { rut: '1-9', nombreCliente: 'Cliente' }, obra: { numeroObra: '1', nombreObra: 'Obra' } },
    jsonOT: {
      RESPUESTA: {
        item: 'Losa',
        t_inicio_curado: '',
        t_inicio_curado_na: true,
        t_ambiente: '',
        t_ambiente_na: true,
        t_hormigon: '',
        t_hormigon_na: true,
        volumen_hormigon: '',
        volumen_hormigon_na: true,
        cono_asentamiento: '',
        cono_asentamiento_na: true,
        n_correlativo_muestra_obra: '',
        n_correlativo_muestra_obra_na: true,
        num_tarjeta: '',
        nTarjetaArray: ['46598']
      }
    }
  }
  const naHtml = renderMuestreoHormigonFrescoHTML(naOt, '', '001291')
  assert.ok(naHtml.includes('No informado'))
  assert.ok(naHtml.includes('<span class="tarjeta-value">46598</span>'))
  assert.ok(!naHtml.includes('>°C<') && !naHtml.includes(': °C'))
  assert.ok(!naHtml.includes(': m³'))
  assert.ok(!naHtml.includes(': cm'))

  console.log('ot-pdf-r1239.test.ts: ALL PASSED')
}

run()
