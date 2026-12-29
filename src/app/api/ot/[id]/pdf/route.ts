import { NextResponse } from 'next/server'
import fs from 'fs'
import puppeteer from 'puppeteer'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'
export const revalidate = 0
import { parseDateFromBackend } from '@/utils/dateUtils'
import {
  OT_PDF_ACCENT_COLOR,
  OT_PDF_BASE_CSS,
  OT_PDF_BORDER_COLOR,
  OT_PDF_DIVIDER_COLOR,
  OT_PDF_HEADER_CSS,
  OT_PDF_PAGE_FORMAT,
  OT_PDF_PAGE_MARGINS,
  OT_PDF_SUBTLE_BG,
  OT_PDF_SURFACE_BG,
  formatProctorClienteNotice,
  getOTDisplayName,
  renderOTFooterTemplate,
  renderOTHeaderHTML
} from '@/lib/ot-pdf-header'
import { formatLabFormularioOptionWithCode, resolveLabFormularioOptionText } from '@/lib/lab-formularios'

const getOTNumber = (ot: any) => {
  if (ot.numeroCorrelativo != null) {
    return String(ot.numeroCorrelativo).padStart(6, '0')
  }

  return ot.tipoOT?.codigo || ot.clave || ot.correlativ || ot.id
}

// Función para renderizar el HTML del PDF para Control de Compactación (R-12-03)
function renderControlCompactacionHTML(ot: any, logoBase64: string, isClientVersion = false) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura real
  // Los datos pueden estar en jsonData.RESPUESTA (estructura del archivo de ejemplo)
  // o directamente en jsonData si se almacena de otra forma
  const respuesta = jsonData.RESPUESTA || jsonData
  const controles = respuesta?.controles || []
  const normalizeTipoControl = (val: unknown): 'proctor' | 'densidad_relativa' | null => {
    if (!val) return null
    const normalized = String(val)
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s-]+/g, '_')
    if (normalized === 'proctor' || normalized.includes('proctor')) return 'proctor'
    if (
      normalized === 'densidad_relativa' ||
      normalized === 'dr' ||
      normalized.includes('densidad_relativa') ||
      normalized.includes('relativa')
    ) {
      return 'densidad_relativa'
    }
    return null
  }
  const controlTypes = new Set<'proctor' | 'densidad_relativa'>(
    (Array.isArray(controles) ? controles : [])
      .map((c: any) => normalizeTipoControl(c?.tipo_control ?? c?.tipoControl))
      .filter((t): t is 'proctor' | 'densidad_relativa' => t !== null)
  )
  const topTipoControl = normalizeTipoControl(respuesta?.tipo_control ?? respuesta?.tipoControl)
  if (controlTypes.size === 0 && topTipoControl) controlTypes.add(topTipoControl)
  const controlColumnHeader =
    controlTypes.size === 1 && controlTypes.has('proctor')
      ? 'DMCS<span class="th-unit">(kg/m³)</span>'
      : controlTypes.size === 1 && controlTypes.has('densidad_relativa')
        ? 'DR<span class="th-unit">(kg/m³)</span>'
        : 'DMCS / DR<span class="th-unit">(kg/m³)</span>'

  // Información del equipo y medición
  const equipoInfo = {
    item: respuesta?.item || '',
    marca: respuesta?.marca || '',
    modelo: respuesta?.modelo || '',
    numeroSerie: respuesta?.numero_de_serie || '',
    codigoEquipo: respuesta?.codigo_equipo || '',
    tipoMedicion: respuesta?.tipo_medicion || '60 seg',
    conteoEstandarD: respuesta?.conteo_estandar_d ?? '',
    conteoEstandarH: respuesta?.conteo_estandar_h ?? '',
    descripSuelo: respuesta?.descrip_suelo || '',
    itemObs: respuesta?.item_obs || ''
  }
  const ubicacionParts: string[] = []
  const comunaTrim = String(obra?.comuna || '').trim()
  const regionTrim = String(obra?.region || '').trim()
  if (comunaTrim) ubicacionParts.push(/^comuna\b/i.test(comunaTrim) ? comunaTrim : `Comuna de ${comunaTrim}`)
  if (regionTrim) ubicacionParts.push(/^regi[oó]n\b/i.test(regionTrim) ? regionTrim : `Región de ${regionTrim}`)
  const ubicacionObra = ubicacionParts.join(' · ')
  const fechaControlDate = parseDateFromBackend(ot.createdAt)
  const fechaControl = `${String(fechaControlDate.getDate()).padStart(2, '0')}/${String(fechaControlDate.getMonth() + 1).padStart(2, '0')}/${fechaControlDate.getFullYear()}`
  const marcaModelo = [equipoInfo.marca, equipoInfo.modelo].map(v => String(v || '').trim()).filter(Boolean).join(' ')
  const densimetroText = [String(equipoInfo.codigoEquipo || '').trim(), marcaModelo].filter(Boolean).join(' · ')
  const rawItem = String(equipoInfo.item || '').trim()
  const resolvedItemText = resolveLabFormularioOptionText('R-12-03001', 'Item', rawItem)
  const formattedItem = formatLabFormularioOptionWithCode('R-12-03001', 'Item', rawItem)
  const itemExtra = String(respuesta?.item_nombre || respuesta?.itemNombre || respuesta?.descripcion_item || '').trim()
  const itemText =
    itemExtra && itemExtra.toLowerCase() !== resolvedItemText.toLowerCase()
      ? [formattedItem, itemExtra].filter(Boolean).join(' · ')
      : formattedItem
  const conteoParts: string[] = []
  if (equipoInfo.conteoEstandarD !== '' && equipoInfo.conteoEstandarD != null) conteoParts.push(`D: ${equipoInfo.conteoEstandarD}`)
  if (equipoInfo.conteoEstandarH !== '' && equipoInfo.conteoEstandarH != null) conteoParts.push(`H: ${equipoInfo.conteoEstandarH}`)
  const conteoEstandarText = conteoParts.join(' · ')
  const formatDecimal = (val: unknown): string => {
    if (val === null || val === undefined || val === '') return ''
    return String(val).replace('.', ',')
  }
  const formatChecklistAnswer = (val: unknown): string => {
    const raw = String(val ?? '').trim()
    const lower = raw.toLowerCase()
    if (lower === 'si' || lower === 'sí') return 'Sí'
    if (lower === 'no') return 'No'
    return raw
  }
  const proctorClienteNotice = formatProctorClienteNotice(respuesta)

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .info-section {
          margin-bottom: 10px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-row-full {
          display: flex;
          align-items: flex-start;
          padding: 3.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-label-fixed {
          width: 132px;
          flex-shrink: 0;
          font-weight: bold;
          color: #111111;
        }
        .info-label-right {
          width: 108px;
          flex-shrink: 0;
          font-weight: bold;
          color: #111111;
        }
        .info-value {
          flex: 1;
          color: #1A1A1A;
        }
        .info-subvalue {
          font-size: 7pt;
          line-height: 1.25;
          color: #555555;
          margin-top: 1px;
        }
        .info-columns {
          display: grid;
          grid-template-columns: 1.15fr 0.85fr;
          column-gap: 16px;
          align-items: start;
        }
        .info-col-row {
          display: flex;
          align-items: flex-start;
          padding: 3.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .client-results-notice {
          margin-top: 6px;
          margin-bottom: 2px;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
        }
        .data-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 8px;
        }
        .data-table th,
        .data-table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 3.5px 3px;
          text-align: center;
          font-size: 8pt;
          line-height: 1.2;
          vertical-align: middle;
          color: #1A1A1A;
        }
        .data-table th {
          background-color: ${OT_PDF_SURFACE_BG};
          color: #111111;
          font-weight: bold;
          font-size: 8pt;
          line-height: 1.15;
        }
        .data-table th .th-unit {
          display: block;
          font-weight: normal;
          font-size: 7pt;
          color: #555555;
          margin-top: 1px;
        }
        .data-table th:nth-child(2),
        .data-table th:nth-child(3),
        .data-table td:nth-child(2),
        .data-table td:nth-child(3) {
          text-align: left;
          padding-left: 5px;
        }
        .data-table-cliente th:nth-child(1),
        .data-table-cliente td:nth-child(1) { width: 6%; }
        .data-table-cliente th:nth-child(2),
        .data-table-cliente td:nth-child(2) { width: 26%; }
        .data-table-cliente th:nth-child(3),
        .data-table-cliente td:nth-child(3) { width: 21%; }
        .data-table-cliente th:nth-child(4),
        .data-table-cliente td:nth-child(4) { width: 18%; }
        .data-table-cliente th:nth-child(5),
        .data-table-cliente td:nth-child(5) { width: 11%; }
        .data-table-cliente th:nth-child(6),
        .data-table-cliente td:nth-child(6) { width: 10%; }
        .data-table-cliente th:nth-child(7),
        .data-table-cliente td:nth-child(7) { width: 8%; }
        .data-table td {
          word-wrap: break-word;
          overflow-wrap: break-word;
        }
        .data-table td.dr-cell {
          padding: 0;
        }
        .dr-top {
          padding: 2px 2px;
          border-bottom: 1px solid ${OT_PDF_BORDER_COLOR};
        }
        .dr-bottom {
          padding: 2px 2px;
        }
        .checklist {
          margin-top: 10px;
        }
        .checklist-title {
          font-weight: bold;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
          padding-bottom: 3.5px;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .checklist-item {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 12px;
          padding: 3px 12px 3px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          font-size: 9pt;
          line-height: 1.25;
          color: #1A1A1A;
        }
        .checklist-question {
          flex: 1;
        }
        .checklist-answer {
          font-weight: bold;
          color: #111111;
          text-align: right;
          white-space: nowrap;
          flex-shrink: 0;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-12-03',
        titles: ['ORDEN DE TRABAJO', 'CONTROL DE COMPACTACIÓN'],
        subtitle: 'Método Nuclear',
        referenceHtml: 'Según 8.502.1 - 8.502.2 Diciembre 2003 MC-V8'
      })}

      <!-- Info Section -->
      <div class="info-section">
        <div class="info-row-full">
          <div class="info-label-fixed">Cliente:</div>
          <div class="info-value">${cliente?.rut || ''} - ${cliente?.nombreCliente || 'Sin cliente'}</div>
        </div>
        <div class="info-row-full">
          <div class="info-label-fixed">Obra:</div>
          <div class="info-value">
            <div>${obra?.numeroObra || ''} - ${obra?.nombreObra || 'Sin obra'}</div>
            ${ubicacionObra ? `<div class="info-subvalue">${ubicacionObra}</div>` : ''}
          </div>
        </div>
        <div class="info-columns">
          <div class="info-col-left">
            <div class="info-col-row">
              <div class="info-label-fixed">Fecha control:</div>
              <div class="info-value">${fechaControl}</div>
            </div>
            ${!isClientVersion ? `
            <div class="info-col-row">
              <div class="info-label-fixed">Densímetro:</div>
              <div class="info-value">${densimetroText}</div>
            </div>
            <div class="info-col-row">
              <div class="info-label-fixed">N° de serie:</div>
              <div class="info-value">${equipoInfo.numeroSerie}</div>
            </div>
            <div class="info-col-row">
              <div class="info-label-fixed">Conteo estándar:</div>
              <div class="info-value">${conteoEstandarText}</div>
            </div>
            <div class="info-col-row">
              <div class="info-label-fixed">Descrip. visual suelo:</div>
              <div class="info-value">${equipoInfo.descripSuelo}</div>
            </div>` : ''}
          </div>
          <div class="info-col-right">
            <div class="info-col-row">
              <div class="info-label-right">Laboratorista:</div>
              <div class="info-value">${ot.user?.name || 'Sin asignar'}</div>
            </div>
            <div class="info-col-row">
              <div class="info-label-right">Ítem:</div>
              <div class="info-value">${itemText}</div>
            </div>
            <div class="info-col-row">
              <div class="info-label-right">Obs. al ítem:</div>
              <div class="info-value">${equipoInfo.itemObs || ''}</div>
            </div>
            ${!isClientVersion ? `
            <div class="info-col-row">
              <div class="info-label-right">Tiempo medición:</div>
              <div class="info-value">${equipoInfo.tipoMedicion}</div>
            </div>` : ''}
          </div>
        </div>
        ${!isClientVersion ? `
        <div class="info-row-full">
          <div class="info-label-fixed">Observaciones:</div>
          <div class="info-value">${respuesta?.observaciones || 'Sin observaciones'}</div>
        </div>` : ''}
        ${proctorClienteNotice ? `<div class="client-results-notice">${proctorClienteNotice}</div>` : ''}
      </div>

      <!-- Data Table -->
      <table class="data-table${isClientVersion ? ' data-table-cliente' : ''}">
        <thead>
          <tr>
            <th>N°</th>
            <th>Ubicación</th>
            <th>Frente a</th>
            <th>Entre</th>
            <th>Faja o Lado</th>
            <th>Prof. de Ensayo</th>
            <th>Capa</th>
            ${!isClientVersion ? `
            <th>D.C.H.<span class="th-unit">(kg/m³)</span></th>
            <th>W<span class="th-unit">(%)</span></th>
            <th>D.C.S.<span class="th-unit">(kg/m³)</span></th>
            <th>${controlColumnHeader}</th>
            <th>COMP.<span class="th-unit">(%)</span></th>
            <th>Exig.<span class="th-unit">(%)</span></th>` : ''}
          </tr>
        </thead>
        <tbody>
          ${controles && controles.length > 0 ? controles.map((control: any) => {
    // Construir campo "Entre" combinando entre_1 y entre_2
    let entreText = ''
    if (control.entre_1 && control.entre_2 && !control.entre_na) {
      entreText = control.entre_2 // Usar entre_2 como principal
    } else if (control.entre_na === 'true' || control.entre_na === true) {
      entreText = 'No Aplica'
    } else if (control.entre_1) {
      entreText = control.entre_1
    } else if (control.entre_2) {
      entreText = control.entre_2
    }

    const fajaLadoRaw = String(control.faja_lado ?? '').trim()
    const fajaText = fajaLadoRaw || (control.faja_na === true || control.faja_na === 'true' ? 'No Aplica' : '')
    const rowTipoControl =
      normalizeTipoControl(control?.tipo_control ?? control?.tipoControl) ??
      (controlTypes.size === 1 ? Array.from(controlTypes)[0] : null)
    const drMax = control.dr_max ?? control.drMax ?? ''
    const drMin = control.dr_min ?? control.drMin ?? ''
    const hasDrValues =
      (drMax !== '' && drMax !== null && Number(drMax) !== 0) ||
      (drMin !== '' && drMin !== null && Number(drMin) !== 0)
    const isDensidadRelativa =
      rowTipoControl === 'densidad_relativa' ||
      (rowTipoControl === null && hasDrValues && (!control.dmcs || Number(control.dmcs) === 0))
    const controlValueCell = isDensidadRelativa
      ? `<td class="dr-cell"><div class="dr-top">${drMax}</div><div class="dr-bottom">${drMin}</div></td>`
      : `<td>${control.dmcs ?? ''}</td>`
    return `
              <tr>
                <td>${control.numero || ''}</td>
                <td>${control.calle_pasaje || ''}</td>
                <td>${control.frente_a || ''}</td>
                <td>${entreText}</td>
                <td>${fajaText}</td>
                <td>${control.profundidad || ''}</td>
                <td>${control.capa || ''}</td>
                ${!isClientVersion ? `
                <td>${control.dch ?? ''}</td>
                <td>${formatDecimal(control.w)}</td>
                <td>${control.dcs ?? ''}</td>
                ${controlValueCell}
                <td>${formatDecimal(control.comp)}</td>
                <td>${control.exig ?? ''}</td>` : ''}
              </tr>
            `
  }).join('') : `
            <tr>
              <td colspan="${isClientVersion ? 7 : 13}" style="text-align: center; padding: 20px;">Sin datos de controles</td>
            </tr>
          `}
        </tbody>
      </table>

      ${!isClientVersion ? `
      <!-- Lista de chequeo -->
      <div class="checklist">
        <div class="checklist-title">Lista de chequeo</div>
        ${respuesta?.lista_chequeo && respuesta.lista_chequeo.length > 0 ? respuesta.lista_chequeo.map((item: any) => `
          <div class="checklist-item">
            <span class="checklist-question">${item.texto}</span>
            <span class="checklist-answer">${formatChecklistAnswer(item.valor)}</span>
          </div>
        `).join('') : `
          <div class="checklist-item"><span class="checklist-question">Sin lista de chequeo disponible</span></div>
        `}
      </div>` : ''}
    </body>
    </html>
  `
}

// Función para renderizar el HTML del PDF para Retiro de Probetas (R-12-99)
function renderRetiroProbetasHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura real
  const respuesta = jsonData.RESPUESTA || jsonData

  // Información del retiro de probetas
  const retiroInfo = {
    horaRetiro: respuesta?.hora_retiro || '',
    numTarjeta: respuesta?.num_tarjeta || '',
    otMuestreo: respuesta?.ot_muestreo || '',
    fechaRetiro: respuesta?.fecha_retiro || '',
    tempFinCurado: respuesta?.temp_fin_curado || '',
    formaTransporte: respuesta?.forma_transporte || '',
    condicionAlRetirar: respuesta?.condicion_al_retirar || '',
    condicionTransporte: respuesta?.condicion_transporte || ''
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .info-section {
          margin-bottom: 10px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-line {
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-line:last-child {
          margin-bottom: 0;
        }
        .info-label {
          font-weight: bold;
          color: #111111;
          display: inline;
        }
        .info-row {
          display: flex;
          gap: 12px;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .info-field {
          flex: 1;
          color: #1A1A1A;
        }
        .info-field-half {
          flex: 0.5;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-12-99',
        titles: ['ORDEN DE TRABAJO', 'RETIRO DE PROBETA HORMIGÓN'],
        referenceHtml: 'Confección y curado en Obra<br>(NCh 1017-2009)'
      })}

      <!-- Info Section -->
      <div class="info-section">
        <div class="info-line">
          <span class="info-label">Cliente:</span> ${cliente?.rut || ''} - ${cliente?.nombreCliente || 'Sin cliente'}
        </div>
        
        <div class="info-line">
          <span class="info-label">Obra:</span> ${obra?.numeroObra || ''} - ${obra?.nombreObra || 'Sin obra'} - Comuna de ${obra?.comuna || 'Sin comuna'} - Región ${obra?.region || 'Sin región'}
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Laboratorista:</span> ${ot.user?.name || 'Sin asignar'}
          </div>
          <div class="info-field info-field-half">
            <span class="info-label">N° Tarjeta:</span> ${retiroInfo.numTarjeta}
          </div>
          <div class="info-field info-field-half">
            <span class="info-label">OT Muestreo:</span> ${retiroInfo.otMuestreo}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Fecha retiro:</span> ${retiroInfo.fechaRetiro}
          </div>
          <div class="info-field">
            <span class="info-label">Hora retiro:</span> ${retiroInfo.horaRetiro}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Condición de Probetas al retirar:</span> ${retiroInfo.condicionAlRetirar}
          </div>
          <div class="info-field">
            <span class="info-label">T° Fin de curado:</span> ${retiroInfo.tempFinCurado}°C
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Forma de transporte:</span> ${retiroInfo.formaTransporte}
          </div>
          <div class="info-field">
            <span class="info-label">Condición Transporte al Lab:</span> ${retiroInfo.condicionTransporte}
          </div>
        </div>
      </div>
    </body>
    </html>
  `
}

// Función para renderizar el HTML del PDF para Muestreo Hormigón Fresco (R-12-39)
function renderMuestreoHormigonFrescoHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura real
  const respuesta = jsonData.RESPUESTA || jsonData

  // Información del muestreo de hormigón fresco
  const muestreoInfo = {
    item: respuesta?.item || '',
    clima: respuesta?.clima || '',
    regla: respuesta?.regla || '',
    tAmbiente: respuesta?.t_ambiente || '',
    tHormigon: respuesta?.t_hormigon || '',
    termometro: respuesta?.termometro || '',
    vibradores: respuesta?.vibradores || '',
    conoAbrams: respuesta?.cono_abrams || '',
    numTarjeta: respuesta?.num_tarjeta || '',
    numeroGuia: respuesta?.numero_guia || '',
    tipoMuestra: respuesta?.tipo_muestra || '',
    tipoProbeta: resolveLabFormularioOptionText('R-12-39010', 'Tipo de Probeta', respuesta?.tipo_probeta),
    codigoMoldes: respuesta?.codigo_moldes || '',
    fechaIngreso: respuesta?.fecha_ingreso || '',
    horaMuestreo: respuesta?.hora_muestreo || '',
    numeroCamion: respuesta?.numero_camion || '',
    observaciones: respuesta?.observaciones || '',
    tipoHormigon: respuesta?.tipo_hormigon || '',
    fechaMuestreo: respuesta?.fecha_muestreo || '',
    muestreadoPor: respuesta?.muestreado_por || '',
    patenteCamion: respuesta?.patente_camion || '',
    tInicioCurado: respuesta?.t_inicio_curado || '',
    tipoColocacion: respuesta?.tipo_colocacion || '',
    tipoTransporte: respuesta?.tipo_transporte || '',
    lugarExtraccion: respuesta?.lugar_extraccion || '',
    volumenHormigon: respuesta?.volumen_hormigon || '',
    cantidadProbetas: respuesta?.cantidad_probetas || '',
    conoAsentamiento: respuesta?.cono_asentamiento || '',
    ensayoSolicitado: resolveLabFormularioOptionText('R-12-39010', 'Ensayo Solicitado', respuesta?.ensayo_solicitado),
    horaLlegadaObra: respuesta?.hora_llegada_obra || '',
    horaSalidaPlanta: respuesta?.hora_salida_planta || '',
    horaInicioDescarga: respuesta?.hora_inicio_descarga || '',
    horaTerminoDescarga: respuesta?.hora_termino_descarga || '',
    compactacionProbeta: respuesta?.compactacion_probeta || '',
    caracteristicasMezcla: respuesta?.caracteristicas_mezcla || '',
    curadoInicial: respuesta?.curado_inicial || [],
    procedenciaHormigon: respuesta?.procedencia_hormigon || '',
    probetas: respuesta?.probetas || []
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .info-section {
          margin-bottom: 6px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-line {
          padding: 2px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-line:last-child {
          margin-bottom: 0;
        }
        .info-label {
          font-weight: bold;
          color: #111111;
          display: inline;
        }
        .info-row {
          display: flex;
          gap: 12px;
          padding: 2px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .info-field {
          flex: 1;
          color: #1A1A1A;
        }
        .info-field-narrow {
          flex: 0.6;
        }
        .equipment-table {
          width: 100%;
          border-collapse: collapse;
          margin: 6px 0;
          font-size: 8pt;
          line-height: 1.25;
        }
        .equipment-table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 3px 5px;
          text-align: center;
          color: #1A1A1A;
        }
        .equipment-table .label {
          font-weight: bold;
          color: #111111;
          background-color: ${OT_PDF_SURFACE_BG};
        }
        .probetas-section {
          display: flex;
          margin: 8px 0;
          gap: 12px;
        }
        .probetas-table {
          border-collapse: collapse;
          font-size: 8pt;
          line-height: 1.25;
        }
        .probetas-table th,
        .probetas-table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 3px 6px;
          text-align: center;
          color: #1A1A1A;
        }
        .probetas-table th {
          background-color: ${OT_PDF_SURFACE_BG};
          color: #111111;
          font-weight: bold;
        }
        .observaciones-box {
          flex: 1;
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          padding: 6px 8px;
          min-height: 52px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .obs-title {
          font-weight: bold;
          color: #111111;
          margin-bottom: 3px;
        }
        .note-section {
          margin-top: 8px;
          padding: 6px 8px;
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          background-color: ${OT_PDF_SUBTLE_BG};
          font-size: 7pt;
          line-height: 1.25;
          color: #333333;
        }
        .note-section p {
          margin: 0 0 3px 0;
        }
        .note-section p:last-child {
          margin-bottom: 0;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-12-39',
        titles: ['ORDEN DE TRABAJO', 'MUESTREO DE HORMIGÓN FRESCO'],
        referenceHtml:
          '<strong>REFERENCIAS:</strong> Extracción de muestra del hormigón<br>fresco (NCh 171:2008) Requisitos generales de calidad (NCh<br>170:2016); Confección y curado en Obra (NCh 1017:2009)<br>Determinación de la docilidad (NCh 1019:Of 2009)'
      })}

      <!-- Client and Work Info -->
      <div class="info-section">
        <div class="info-line">
          <span class="info-label">Cliente:</span> ${cliente?.rut || ''} - ${cliente?.nombreCliente || 'Sin cliente'}
        </div>
        <div class="info-line">
          <span class="info-label">Obra:</span> ${obra?.numeroObra || ''} - ${obra?.nombreObra || 'Sin obra'}
        </div>
      </div>

      <!-- Detailed Info -->
      <div class="info-section">
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Laboratorista:</span> ${ot.user?.name || 'Sin asignar'}
          </div>
          <div class="info-field">
            <span class="info-label">Muestreado por:</span> ${muestreoInfo.muestreadoPor}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Item:</span> ${muestreoInfo.item}
          </div>
          <div class="info-field info-field-narrow">
            <span class="info-label">Fecha Muestreo:</span> ${muestreoInfo.fechaMuestreo}
          </div>
          <div class="info-field info-field-narrow">
            <span class="info-label">Hora Muestreo:</span> ${muestreoInfo.horaMuestreo}
          </div>
          <div class="info-field">
            <span class="info-label">T° Inicio Curado:</span> ${muestreoInfo.tInicioCurado}°C
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Fecha Ingreso:</span> ${muestreoInfo.fechaIngreso}
          </div>
          <div class="info-field">
            <span class="info-label">Lugar de Extracción:</span> ${muestreoInfo.lugarExtraccion}
          </div>
          <div class="info-field">
            <span class="info-label">N° de Tarjeta:</span> ${muestreoInfo.numTarjeta}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">N° Correlativo muestra para obra:</span> (No informado)
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Elemento Hormigonado:</span> ${muestreoInfo.item}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Ubicación elemento hormigonado:</span> ${muestreoInfo.lugarExtraccion}
          </div>
        </div>
      </div>

      <!-- Equipment Table -->
      <table class="equipment-table">
        <tr>
          <td class="label">Termómetro:</td>
          <td>${muestreoInfo.termometro}</td>
          <td class="label">Cono Abrams:</td>
          <td>${muestreoInfo.conoAbrams}</td>
          <td class="label">Vibrador:</td>
          <td>${muestreoInfo.vibradores}</td>
          <td class="label">Regla:</td>
          <td>${muestreoInfo.regla}</td>
        </tr>
      </table>

      <!-- Additional Info Grid -->
      <div class="info-section">
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Tipo de Probeta:</span> ${muestreoInfo.tipoProbeta}
          </div>
          <div class="info-field">
            <span class="info-label">Cantidad de Probetas:</span> ${muestreoInfo.cantidadProbetas}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Clima:</span> ${muestreoInfo.clima}
          </div>
          <div class="info-field">
            <span class="info-label">T° Ambiente:</span> ${muestreoInfo.tAmbiente}°C
          </div>
          <div class="info-field">
            <span class="info-label">T° Hormigón:</span> ${muestreoInfo.tHormigon}°C
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Número de Guía:</span> ${muestreoInfo.numeroGuia}
          </div>
          <div class="info-field">
            <span class="info-label">Número de Camión:</span> ${muestreoInfo.numeroCamion}
          </div>
          <div class="info-field">
            <span class="info-label">Patente Camión:</span> ${muestreoInfo.patenteCamion}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Tipo de Hormigón:</span> ${muestreoInfo.tipoHormigon}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Ensayo Solicitado:</span> ${muestreoInfo.ensayoSolicitado}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Hora Salida Planta:</span> ${muestreoInfo.horaSalidaPlanta}
          </div>
          <div class="info-field">
            <span class="info-label">Hora Llegada Obra:</span> ${muestreoInfo.horaLlegadaObra}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Hora Inicio Descarga:</span> ${muestreoInfo.horaInicioDescarga}
          </div>
          <div class="info-field">
            <span class="info-label">Hora Término Descarga:</span> ${muestreoInfo.horaTerminoDescarga}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Tipo de Transporte:</span> ${muestreoInfo.tipoTransporte}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Volumen Hormigón:</span> ${muestreoInfo.volumenHormigon} m3
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Cono Asentamiento:</span> ${muestreoInfo.conoAsentamiento} cm
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Tipo Muestra:</span> ${muestreoInfo.tipoMuestra}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Compactación de la probeta:</span> ${muestreoInfo.compactacionProbeta}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Tipo de Colocación:</span> ${muestreoInfo.tipoColocacion}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Características de la mezcla:</span> ${muestreoInfo.caracteristicasMezcla}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Curado Inicial:</span> ${Array.isArray(muestreoInfo.curadoInicial) ? muestreoInfo.curadoInicial.join(', ') : muestreoInfo.curadoInicial}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Código de los moldes:</span> ${muestreoInfo.codigoMoldes}
          </div>
        </div>
        
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Procedencia del hormigón:</span> ${muestreoInfo.procedenciaHormigon}
          </div>
        </div>
      </div>

      <!-- Notes -->
      <div class="note-section">
        <p><strong>Nota:</strong> Es responsabilidad del cliente la custodia de las probetas en obra, por tanto ante la pérdida o extravío de estas, serán de su cargo.</p>
        <p>El cliente es responsable del curado inicial de las probetas y no deberán moverse estas del lugar de donde fueron muestreadas hasta el retiro de ellas.</p>
      </div>

      <!-- Probetas Table and Observations -->
      <div class="probetas-section">
        <table class="probetas-table">
          <thead>
            <tr>
              <th>Cantidad</th>
              <th>Días de Ensayo</th>
            </tr>
          </thead>
          <tbody>
            ${muestreoInfo.probetas && muestreoInfo.probetas.length > 0 ? muestreoInfo.probetas.map((probeta: any) => `
              <tr>
                <td>${probeta.cantidad || ''}</td>
                <td>${probeta.dias || ''}</td>
              </tr>
            `).join('') : `
              <tr>
                <td>1</td>
                <td>7</td>
              </tr>
              <tr>
                <td>2</td>
                <td>28</td>
              </tr>
            `}
          </tbody>
        </table>

        <div class="observaciones-box">
          <div class="obs-title">Observaciones:</div>
          <div>${muestreoInfo.observaciones}</div>
        </div>
      </div>
    </body>
    </html>
  `
}

// Función para renderizar el HTML del PDF para Muestreo de Materiales (R-12-27)
function renderMuestreoMaterialesHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura real
  const respuesta = jsonData.RESPUESTA || jsonData
  const controles = respuesta?.controles || []
  const obsServicio = respuesta?.obs_servicio || ''
  const muestreadoPor = respuesta?.muestreado_por || ''

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .info-section {
          margin-bottom: 8px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-line {
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-line:last-child {
          margin-bottom: 0;
        }
        .info-label {
          font-weight: bold;
          color: #111111;
          display: inline;
        }
        .info-row {
          display: flex;
          gap: 12px;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .info-field {
          flex: 1;
          color: #1A1A1A;
        }
        .muestras-title {
          font-weight: bold;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
          margin: 8px 0 4px 0;
        }
        .muestras-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 10px;
          font-size: 8pt;
          line-height: 1.2;
        }
        .muestras-table th,
        .muestras-table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 3.5px 3px;
          vertical-align: top;
          color: #1A1A1A;
          word-wrap: break-word;
          overflow-wrap: break-word;
        }
        .muestras-table th {
          background-color: ${OT_PDF_SURFACE_BG};
          color: #111111;
          font-weight: bold;
          text-align: center;
        }
        .muestra-row {
          page-break-inside: avoid;
        }
        .numero-cell {
          width: 4%;
          text-align: center;
          font-weight: bold;
          vertical-align: middle;
        }
        .tarjeta-cell {
          width: 11%;
        }
        .area-cell {
          width: 10%;
        }
        .ensayos-cell {
          width: 24%;
        }
        .item-cell {
          width: 8%;
        }
        .tipo-cell {
          width: 9%;
        }
        .procedencia-cell {
          width: 13%;
        }
        .sector-cell {
          width: 8%;
        }
        .obs-cell {
          width: 13%;
        }
        .field-label {
          font-weight: bold;
          color: #111111;
          display: block;
          margin-bottom: 1px;
        }
        .field-value {
          display: block;
        }
        .ensayos-list {
          list-style: none;
          padding: 0;
          margin: 0;
        }
        .ensayos-list li {
          margin-bottom: 2px;
          font-size: 8pt;
          line-height: 1.2;
        }
        .observaciones-finales {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          padding: 6px 8px;
          margin-top: 8px;
          min-height: 40px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .obs-title {
          font-weight: bold;
          color: #111111;
          margin-bottom: 3px;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-12-27',
        titles: ['ORDEN DE TRABAJO', 'MUESTREO DE MATERIALES']
      })}

      <!-- Client and Work Info -->
      <div class="info-section">
        <div class="info-line">
          <span class="info-label">Cliente:</span> ${cliente?.rut || ''} - ${cliente?.nombreCliente || 'Sin cliente'}
        </div>
        <div class="info-line">
          <span class="info-label">Obra:</span> ${obra?.numeroObra || ''} - ${obra?.nombreObra || 'Sin obra'} - Comuna de ${obra?.comuna || 'Sin comuna'} - Región ${obra?.region || 'Sin región'}
        </div>
      </div>

      <!-- Date and Laboratorist Info -->
      <div class="info-section">
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Fecha de Muestreo:</span> ${parseDateFromBackend(ot.createdAt).toLocaleDateString('es-CL')}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Laboratorista:</span> ${ot.user?.name || 'Sin asignar'}
          </div>
          <div class="info-field">
            <span class="info-label">Muestreado por:</span> ${muestreadoPor}
          </div>
        </div>
      </div>

      <!-- Muestras Title -->
      <div class="muestras-title">Muestras</div>

      <!-- Muestras Table -->
      <table class="muestras-table">
        <thead>
          <tr>
            <th class="numero-cell">#</th>
            <th class="tarjeta-cell">N° Tarjeta:</th>
            <th class="area-cell">Área:</th>
            <th class="ensayos-cell">Ensayos / Servicios:</th>
            <th class="item-cell">Item:</th>
            <th class="tipo-cell">Tipo Material:</th>
            <th class="procedencia-cell">Procedencia:</th>
            <th class="sector-cell">Sector:</th>
            <th class="obs-cell">Observaciones:</th>
          </tr>
        </thead>
        <tbody>
          ${controles && controles.length > 0 ? controles.map((control: any, index: number) => {
    // Formatear la lista de ensayos/servicios
    const ensayosList = control.services && control.services.length > 0
      ? control.services.map((service: any) => service.descripcion || '').join('<br>- ')
      : 'Sin ensayos definidos'

    return `
              <tr class="muestra-row">
                <td class="numero-cell">${control.numero || (index + 1)}</td>
                <td class="tarjeta-cell">
                  <span class="field-label">N° Tarjeta:</span> <span class="field-value">${control.n_tarjeta || ''}</span><br>
                  <span class="field-label">Item:</span><br>
                  <span class="field-value">${control.item || ''}</span>
                </td>
                <td class="area-cell">
                  <span class="field-label">Área:</span> <span class="field-value">${control.area || ''}</span><br>
                  <span class="field-label">Tipo Material:</span><br>
                  <span class="field-value">${control.tipo_material || ''}</span>
                </td>
                <td class="ensayos-cell">
                  - ${ensayosList}
                </td>
                <td class="item-cell">
                  <!-- Campo vacío según captura -->
                </td>
                <td class="tipo-cell">
                  <!-- Campo vacío según captura -->
                </td>
                <td class="procedencia-cell">
                  <span class="field-label">Procedencia:</span><br>
                  <span class="field-value">${control.procedencia || ''}</span><br><br>
                  <span class="field-label">Sector:</span><br>
                  <span class="field-value">${control.sector || ''}</span>
                </td>
                <td class="sector-cell">
                  <!-- Campo vacío según captura -->
                </td>
                <td class="obs-cell">
                  <span class="field-label">Observaciones:</span> <span class="field-value">${control.obs_control || 'Sin observaciones'}</span>
                </td>
              </tr>
            `
  }).join('') : `
            <tr>
              <td colspan="9" style="text-align: center; padding: 20px;">Sin muestras registradas</td>
            </tr>
          `}
        </tbody>
      </table>

      <!-- Observaciones Finales -->
      <div class="observaciones-finales">
        <div class="obs-title">Observaciones:</div>
        <div>${obsServicio || 'Sin observaciones'}</div>
      </div>
    </body>
    </html>
  `
}

// Función para renderizar el HTML del PDF para Muestreo de Testigos (R-12-58)
function renderMuestreoTestigosHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura real
  const respuesta = jsonData.RESPUESTA || jsonData
  const controles = respuesta?.controles || []

  // Información específica de testigos
  const testigoInfo = {
    grado: respuesta?.grado || '',
    comuna: respuesta?.comuna || '',
    diametro: respuesta?.diametro || '',
    nombreCapa: respuesta?.nombre_capa || '',
    itemTestigo: respuesta?.item_testigo || '',
    tipoTestigo: respuesta?.tipo_testigo || '',
    fechaMuestreo: respuesta?.fecha_muestreo || '',
    muestreadoPor: respuesta?.muestreado_por || '',
    numeroTarjeta: respuesta?.numero_tarjeta || '',
    tipoPavimento: respuesta?.tipo_pavimento || '',
    marshallMezcla: respuesta?.marshall_mezcla || '',
    codigoTestigera: respuesta?.codigo_testigera || '',
    procedenciaMezcla: respuesta?.procedencia_mezcla || '',
    compactacionExigido: respuesta?.compactacion_exigido || '',
    tiempoUsoTestigera: respuesta?.tiempo_uso_testigera || ''
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .info-section {
          margin-bottom: 8px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-line {
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-line:last-child {
          margin-bottom: 0;
        }
        .info-label {
          font-weight: bold;
          color: #111111;
          display: inline;
        }
        .info-row {
          display: flex;
          gap: 12px;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .info-field {
          flex: 1;
          color: #1A1A1A;
        }
        .info-field-small {
          flex: 0.6;
        }
        .testigos-table {
          width: 100%;
          border-collapse: collapse;
          margin: 8px 0;
          font-size: 8pt;
          line-height: 1.2;
        }
        .testigos-table th,
        .testigos-table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 3.5px 3px;
          vertical-align: top;
          text-align: center;
          color: #1A1A1A;
          word-wrap: break-word;
          overflow-wrap: break-word;
        }
        .testigos-table th {
          background-color: ${OT_PDF_SURFACE_BG};
          color: #111111;
          font-weight: bold;
        }
        .testigo-row {
          page-break-inside: avoid;
        }
        .numero-col {
          width: 5%;
        }
        .ubicacion-col {
          width: 16%;
        }
        .fecha-col {
          width: 12%;
        }
        .faja-col {
          width: 11%;
        }
        .frente-col {
          width: 16%;
        }
        .entre-col {
          width: 14%;
        }
        .espesor-col {
          width: 11%;
        }
        .obs-col {
          width: 15%;
        }
        .additional-info {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
          margin: 10px 0;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-grid {
          display: grid;
          grid-template-columns: auto 1fr;
          gap: 3px 8px;
          align-items: stretch;
        }
        .grid-label {
          font-weight: bold;
          color: #111111;
          text-align: right;
        }
        .grid-value {
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          padding-bottom: 2px;
          min-height: 14px;
          color: #1A1A1A;
        }
        .informacion-section {
          margin: 10px 0;
          font-size: 9pt;
          line-height: 1.25;
        }
        .informacion-title {
          font-weight: bold;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
          margin-bottom: 4px;
        }
        .tiempo-codigo-row {
          display: flex;
          gap: 24px;
          margin-bottom: 8px;
        }
        .empty-box {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          height: 70px;
          margin: 8px 0;
        }
        .legal-note {
          font-size: 7pt;
          line-height: 1.25;
          margin-top: 8px;
          color: #555555;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-12-58',
        titles: ['ORDEN DE TRABAJO', 'TESTIGOS'],
        referenceHtml: 'Según Normas NCh 1171/1-2012 (Hormigón)<br>ASTM D3549/D3549M-17 (Asfalto)'
      })}

      <!-- Client and Work Info -->
      <div class="info-section">
        <div class="info-line">
          <span class="info-label">Cliente:</span> ${cliente?.rut || ''} - ${cliente?.nombreCliente || 'Sin cliente'}
        </div>
        <div class="info-line">
          <span class="info-label">Obra:</span> ${obra?.numeroObra || ''} - ${obra?.nombreObra || 'Sin obra'} - Región ${obra?.region || 'Sin región'}
        </div>
      </div>

      <!-- Detailed Info -->
      <div class="info-section">
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Comuna (Sector):</span> ${testigoInfo.comuna || obra?.comuna || ''}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Laboratorista:</span> ${ot.user?.name || 'Sin asignar'}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field info-field-small">
            <span class="info-label">Fecha de Muestreo:</span> ${testigoInfo.fechaMuestreo}
          </div>
          <div class="info-field info-field-small">
            <span class="info-label">Muestreado por:</span> ${testigoInfo.muestreadoPor}
          </div>
          <div class="info-field info-field-small">
            <span class="info-label">N° Tarjeta:</span> ${testigoInfo.numeroTarjeta}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field info-field-small">
            <span class="info-label">Tipo de Pavimento:</span> ${testigoInfo.tipoPavimento}
          </div>
          <div class="info-field info-field-small">
            <span class="info-label">Tipo Testigo:</span> ${testigoInfo.tipoTestigo}
          </div>
          <div class="info-field info-field-small">
            <span class="info-label">Diámetro:</span> ${testigoInfo.diametro}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field info-field-small">
            <span class="info-label">Item Testigo:</span> ${testigoInfo.itemTestigo}
          </div>
          <div class="info-field info-field-small">
            <span class="info-label">Grado Hormigón:</span> ${testigoInfo.grado}
          </div>
        </div>
      </div>

      <!-- Testigos Table -->
      <table class="testigos-table">
        <thead>
          <tr>
            <th class="numero-col">N°</th>
            <th class="ubicacion-col">Ubicación</th>
            <th class="fecha-col">Fecha Confección</th>
            <th class="faja-col">Faja o Lado</th>
            <th class="frente-col">Frente a Casa y/o Kilómetro</th>
            <th class="entre-col">Entre Calles</th>
            <th class="espesor-col">Espesor de extracción (cm)</th>
            <th class="obs-col">Observaciones</th>
          </tr>
        </thead>
        <tbody>
          ${controles && controles.length > 0 ? controles.map((control: any) => {
    // Construir campo "Entre Calles"
    let entreText = 'No Aplica'
    if (control.entre_na !== 'true' && control.entre_na !== true) {
      if (control.entre_1 && control.entre_2) {
        entreText = `${control.entre_1} - ${control.entre_2}`
      } else if (control.entre_1) {
        entreText = control.entre_1
      } else if (control.entre_2) {
        entreText = control.entre_2
      }
    }

    const fajaLadoRaw = String(control.faja_lado ?? '').trim()
    const fajaText = fajaLadoRaw || (control.faja_na === true || control.faja_na === 'true' ? 'No Aplica' : '')
    return `
              <tr class="testigo-row">
                <td class="numero-col">${control.numero || ''}</td>
                <td class="ubicacion-col">${control.ubicacion || ''}</td>
                <td class="fecha-col">${control.fecha_confeccion || ''}</td>
                <td class="faja-col">${fajaText}</td>
                <td class="frente-col">${control.frente_a || 'No Aplica'}</td>
                <td class="entre-col">${entreText}</td>
                <td class="espesor-col">${control.espesor || ''}</td>
                <td class="obs-col">${control.observaciones || ''}</td>
              </tr>
            `
  }).join('') : `
            <tr>
              <td colspan="8" style="text-align: center; padding: 20px;">Sin testigos registrados</td>
            </tr>
          `}
        </tbody>
      </table>

      <!-- Additional Information -->
      <div class="additional-info">
        <div class="info-grid">
          <div class="grid-label">Marshall Mezcla:</div>
          <div class="grid-value">${testigoInfo.marshallMezcla || 'No Aplica'}</div>
          <div class="grid-label">Procedencia Mezcla:</div>
          <div class="grid-value">${testigoInfo.procedenciaMezcla || 'No Aplica'}</div>
          <div class="grid-label">Compactación Exigido:</div>
          <div class="grid-value">${testigoInfo.compactacionExigido || 'No Aplica'}</div>
          <div class="grid-label">Nombre de la Capa:</div>
          <div class="grid-value">${testigoInfo.nombreCapa || 'No Aplica'}</div>
        </div>
      </div>

      <!-- Información -->
      <div class="informacion-section">
        <div class="informacion-title">Información</div>
        <div class="tiempo-codigo-row">
          <div>
            <span class="info-label">Tiempo de uso de la Testigera:</span> ${testigoInfo.tiempoUsoTestigera} minutos
          </div>
          <div>
            <span class="info-label">Código de la Testigera:</span> ${testigoInfo.codigoTestigera}
          </div>
        </div>
      </div>

      <!-- Empty Box -->
      <div class="empty-box"></div>

      <!-- Legal Note -->
      <div class="legal-note">
        <em>En el evento que por motivos ajenos al Laboratorio Pampa Austral, no sea factible efectuar la muestra y controles solicitados, el costo asociado de la movilización deberá ser cancelado por el cliente.</em>
      </div>
    </body>
    </html>
  `
}

// Función para renderizar el HTML del PDF para Toma de Muestra de Extracción (R-12-31)
function renderExtraccionAsfálticaHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura real
  const respuesta = jsonData.RESPUESTA || jsonData
  const controles = respuesta?.controles || []

  // Información específica de extracción asfáltica
  const extraccionInfo = {
    item: respuesta?.item || '',
    metodo: respuesta?.metodo || '',
    bitumen: respuesta?.bitumen === 'true' || respuesta?.bitumen === true,
    cubicidad: respuesta?.cubicidad === 'true' || respuesta?.cubicidad === true,
    granulometria: respuesta?.granulometria === 'true' || respuesta?.granulometria === true,
    fechaMuestreo: respuesta?.fecha_muestreo || '',
    muestreadoPor: respuesta?.muestreado_por || '',
    fechaConfeccion: respuesta?.fecha_confeccion || '',
    procedenciaAsfalto: respuesta?.procedencia_asfalto || ''
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .references {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          background-color: ${OT_PDF_SUBTLE_BG};
          padding: 5px 8px;
          margin-bottom: 8px;
          font-size: 7pt;
          line-height: 1.25;
          color: #444444;
        }
        .ref-title {
          font-weight: bold;
          color: #111111;
          margin-bottom: 2px;
        }
        .info-section {
          margin-bottom: 8px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-line {
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-label {
          font-weight: bold;
          color: #111111;
          display: inline;
        }
        .info-row {
          display: flex;
          gap: 12px;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .info-field {
          flex: 1;
          color: #1A1A1A;
        }
        .info-field-small {
          flex: 0.6;
        }
        .ensayos-section {
          display: flex;
          gap: 18px;
          margin: 6px 0;
          font-size: 9pt;
          line-height: 1.25;
          color: #1A1A1A;
        }
        .ensayo-item {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .checkbox {
          width: 12px;
          height: 12px;
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          display: inline-block;
          text-align: center;
          line-height: 10px;
          font-size: 7pt;
        }
        .checked {
          background-color: ${OT_PDF_ACCENT_COLOR};
          border-color: ${OT_PDF_ACCENT_COLOR};
          color: #FFFFFF;
        }
        .muestras-title {
          font-weight: bold;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
          margin: 8px 0 4px 0;
        }
        .muestras-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 10px;
          font-size: 8pt;
          line-height: 1.2;
        }
        .muestras-table th,
        .muestras-table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 3px 2px;
          vertical-align: top;
          text-align: center;
          color: #1A1A1A;
          word-wrap: break-word;
          overflow-wrap: break-word;
        }
        .muestras-table th {
          background-color: ${OT_PDF_SURFACE_BG};
          color: #111111;
          font-weight: bold;
        }
        .muestra-row {
          page-break-inside: avoid;
        }
        .num-col { width: 4%; }
        .tarjeta-col { width: 7%; }
        .tipo-ligante-col { width: 10%; }
        .muestra-cliente-col { width: 9%; }
        .agregado-col { width: 9%; }
        .km-inicial-col { width: 7%; }
        .km-final-col { width: 7%; }
        .punto-km-col { width: 8%; }
        .faja-col { width: 10%; }
        .proposito-col { width: 10%; }
        .cantidad-col { width: 9%; }
        .obs-col { width: 10%; }
        .observaciones-finales {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          padding: 6px 8px;
          margin-top: 8px;
          min-height: 52px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .obs-title {
          font-weight: bold;
          color: #111111;
          margin-bottom: 3px;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-12-31',
        titles: ['ORDEN DE TRABAJO', 'EXTRACCIÓN ASFÁLTICA']
      })}

      <!-- References -->
      <div class="references">
        <div class="ref-title">Referencias:</div>
        <div>Método de Muestreo de Mezclas 8.302.27, Diciembre 2003, MC-V8</div>
        <div>Contenido de Bitumen en mezclas. Ensayo de Extracción Según 8.302.36 (MC-V6-2010)</div>
        <div>Método para análisis Granulométrico de agregados proveniente de Extracción Según 8.302.28, Dic 2003, MC-V8</div>
      </div>

      <!-- Client and Basic Info -->
      <div class="info-section">
        <div class="info-line">
          <span class="info-label">Cliente:</span> ${cliente?.rut || ''} - ${cliente?.nombreCliente || 'Sin cliente'}
        </div>
        <div class="info-line">
          <span class="info-label">Obra:</span> ${obra?.numeroObra || ''} - ${obra?.nombreObra || 'Sin obra'} - Comuna de ${obra?.comuna || 'Sin comuna'}
        </div>
        <div class="info-line">
          <span class="info-label">Laboratorista:</span> ${ot.user?.name || 'Sin asignar'}
        </div>
      </div>

      <!-- Detailed Info -->
      <div class="info-section">
        <div class="info-row">
          <div class="info-field info-field-small">
            <span class="info-label">Item:</span> ${extraccionInfo.item}
          </div>
          <div class="info-field info-field-small">
            <span class="info-label">Fecha de Muestreo:</span> ${extraccionInfo.fechaMuestreo}
          </div>
          <div class="info-field">
            <span class="info-label">Muestreado por:</span> ${extraccionInfo.muestreadoPor}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Procedencia del Asfalto:</span> ${extraccionInfo.procedenciaAsfalto}
          </div>
          <div class="info-field info-field-small">
            <span class="info-label">Fecha de Confección:</span> ${extraccionInfo.fechaConfeccion}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Método de Ensayo:</span> ${extraccionInfo.metodo}
          </div>
        </div>
      </div>

      <!-- Ensayos -->
      <div class="info-section">
        <div class="info-label">Ensayos:</div>
        <div class="ensayos-section">
          <div class="ensayo-item">
            <span class="checkbox ${extraccionInfo.granulometria ? 'checked' : ''}">
              ${extraccionInfo.granulometria ? 'X' : ''}
            </span>
            <span>Granulometría</span>
          </div>
          <div class="ensayo-item">
            <span class="checkbox ${extraccionInfo.bitumen ? 'checked' : ''}">
              ${extraccionInfo.bitumen ? 'X' : ''}
            </span>
            <span>% de Bitumen en la mezcla</span>
          </div>
          <div class="ensayo-item">
            <span class="checkbox ${extraccionInfo.cubicidad ? 'checked' : ''}">
              ${extraccionInfo.cubicidad ? 'X' : ''}
            </span>
            <span>Cubicidad de partículas</span>
          </div>
        </div>
      </div>

      <!-- Muestras Title -->
      <div class="muestras-title">Muestras:</div>

      <!-- Muestras Table -->
      <table class="muestras-table">
        <thead>
          <tr>
            <th class="num-col">#</th>
            <th class="tarjeta-col">N° de Tarjeta</th>
            <th class="tipo-ligante-col">Tipo de Ligante Asfáltico</th>
            <th class="muestra-cliente-col">N° Muestra Cliente:</th>
            <th class="agregado-col">Agregado Usado:</th>
            <th class="km-inicial-col">Km. Inicial:</th>
            <th class="km-final-col">Km. Final:</th>
            <th class="punto-km-col">Punto Kilométrico:</th>
            <th class="faja-col">Faja o lugar de muestreo:</th>
            <th class="proposito-col">Propósito toma de muestra:</th>
            <th class="cantidad-col">Cantidad Representada:</th>
            <th class="obs-col">Sin Observaciones</th>
          </tr>
        </thead>
        <tbody>
          ${controles && controles.length > 0 ? controles.map((control: any) => `
            <tr class="muestra-row">
              <td class="num-col">${control.numero || ''}</td>
              <td class="tarjeta-col">${control.n_tarjeta || ''}</td>
              <td class="tipo-ligante-col">${control.tipo_ligante || ''}</td>
              <td class="muestra-cliente-col">${control.n_muestra_cliente || ''}</td>
              <td class="agregado-col">${control.agregado_usado || ''}</td>
              <td class="km-inicial-col">${control.km_inicial || ''}</td>
              <td class="km-final-col">${control.km_final || ''}</td>
              <td class="punto-km-col">${control.punto_kilometrico || ''}</td>
              <td class="faja-col">${control.faja_o_lugar || ''}</td>
              <td class="proposito-col">${control.proposito_muestra || ''}</td>
              <td class="cantidad-col">${control.cantidad_representada || ''}</td>
              <td class="obs-col">${control.observaciones || 'Sin Observaciones'}</td>
            </tr>
          `).join('') : `
            <tr>
              <td colspan="12" style="text-align: center; padding: 20px;">Sin muestras registradas</td>
            </tr>
          `}
        </tbody>
      </table>

      <!-- Observaciones Finales -->
      <div class="observaciones-finales">
        <div class="obs-title">Sin Observaciones</div>
      </div>
    </body>
    </html>
  `
}

// Función para renderizar el HTML del PDF para Orden de Trabajo General (R-12-34)
function renderOrdenTrabajoGeneralHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura real
  const respuesta = jsonData.RESPUESTA || jsonData
  const ensayos = respuesta?.ensayos || []
  const observaciones = respuesta?.observaciones || ''
  const muestreadoPor = respuesta?.muestreado_por || ''

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .info-section {
          margin-bottom: 8px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-line {
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-label {
          font-weight: bold;
          color: #111111;
          display: inline;
        }
        .info-row {
          display: flex;
          gap: 14px;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
        }
        .info-field {
          flex: 1;
          color: #1A1A1A;
        }
        .muestras-title {
          font-weight: bold;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
          margin: 8px 0 4px 0;
        }
        .muestras-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 10px;
          font-size: 8pt;
          line-height: 1.25;
        }
        .muestras-table th,
        .muestras-table td {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          padding: 4px 6px;
          vertical-align: top;
          color: #1A1A1A;
        }
        .muestras-table th {
          background-color: ${OT_PDF_SURFACE_BG};
          color: #111111;
          font-weight: bold;
          text-align: center;
        }
        .muestra-row {
          page-break-inside: avoid;
        }
        .numero-col {
          width: 34px;
          text-align: center;
        }
        .servicio-col {
          width: 60%;
        }
        .observaciones-col {
          width: 40%;
        }
        .observaciones-finales {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          padding: 6px 8px;
          margin-top: 10px;
          min-height: 70px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .obs-title {
          font-weight: bold;
          color: #111111;
          margin-bottom: 4px;
        }
        .obs-content {
          white-space: pre-line;
          font-size: 9pt;
          line-height: 1.25;
          color: #1A1A1A;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-12-34',
        titles: ['ORDEN DE TRABAJO', 'GENERAL']
      })}

      <!-- Client and Work Info -->
      <div class="info-section">
        <div class="info-line">
          <span class="info-label">Cliente:</span> ${cliente?.rut || ''} - ${cliente?.nombreCliente || 'Sin cliente'}
        </div>
        <div class="info-line">
          <span class="info-label">Obra:</span> ${obra?.numeroObra || ''} - ${obra?.nombreObra || 'Sin obra'} - Comuna de ${obra?.comuna || 'Sin comuna'} - Región ${obra?.region || 'Sin región'}
        </div>
      </div>

      <!-- Date and Laboratorist Info -->
      <div class="info-section">
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Fecha de Muestreo:</span> ${parseDateFromBackend(ot.createdAt).toLocaleDateString('es-CL')}
          </div>
        </div>
        <div class="info-row">
          <div class="info-field">
            <span class="info-label">Laboratorista:</span> ${ot.user?.name || 'Sin asignar'}
          </div>
          <div class="info-field">
            <span class="info-label">Muestreado por:</span> ${muestreadoPor}
          </div>
        </div>
      </div>

      <!-- Muestras Title -->
      <div class="muestras-title">Muestras</div>

      <!-- Muestras Table -->
      <table class="muestras-table">
        <thead>
          <tr>
            <th class="numero-col">#</th>
            <th class="servicio-col">Servicio</th>
            <th class="observaciones-col">Observaciones</th>
          </tr>
        </thead>
        <tbody>
          ${ensayos && ensayos.length > 0 ? ensayos.map((ensayo: any) => {
    // Construir descripción del servicio con norma
    const servicioCompleto = ensayo.norma
      ? `${ensayo.descripcion} ${ensayo.norma}`
      : ensayo.descripcion || 'Servicio no definido'

    return `
              <tr class="muestra-row">
                <td class="numero-col">${ensayo.numero || ''}</td>
                <td class="servicio-col">${servicioCompleto}</td>
                <td class="observaciones-col">${ensayo.obs_muestra || 'Sin observaciones'}</td>
              </tr>
            `
  }).join('') : `
            <tr>
              <td colspan="3" style="text-align: center; padding: 20px;">Sin ensayos registrados</td>
            </tr>
          `}
        </tbody>
      </table>

      <!-- Observaciones Finales -->
      <div class="observaciones-finales">
        <div class="obs-title">Observaciones:</div>
        <div class="obs-content">${observaciones || 'Sin observaciones'}</div>
      </div>
    </body>
    </html>
  `
}

// Función para renderizar HTML genérico para otros tipos de OT
function renderGenericOTHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-bottom: 10px; font-size: 9pt; line-height: 1.25; }
        .info-item { padding: 5px 8px; border: 1px solid ${OT_PDF_BORDER_COLOR}; border-radius: 2px; color: #1A1A1A; }
        .label { font-weight: bold; color: #111111; margin-bottom: 2px; }
        .json-data { margin-top: 10px; padding: 8px 10px; background-color: ${OT_PDF_SUBTLE_BG}; border: 1px solid ${OT_PDF_BORDER_COLOR}; border-radius: 2px; font-size: 9pt; line-height: 1.25; }
        .json-content { white-space: pre-wrap; font-family: monospace; font-size: 8pt; line-height: 1.25; color: #1A1A1A; }
      </style>
    </head>
    <body>
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'R-XX-XX',
        titles: ['ORDEN DE TRABAJO', getOTDisplayName(ot.tipoOT?.codigo, ot.tipoOT?.descripcion).toUpperCase()]
      })}

      <div class="info-grid">
        <div class="info-item">
          <div class="label">OT N°:</div>
          <div>${getOTNumber(ot)}</div>
        </div>
        <div class="info-item">
          <div class="label">Fecha:</div>
          <div>${new Date(ot.createdAt).toLocaleDateString('es-CL')}</div>
        </div>
        <div class="info-item">
          <div class="label">Cliente:</div>
          <div>${cliente?.nombreCliente || 'Sin cliente'}</div>
        </div>
        <div class="info-item">
          <div class="label">Obra:</div>
          <div>${obra?.nombreObra || 'Sin obra'}</div>
        </div>
        <div class="info-item">
          <div class="label">Laboratorista:</div>
          <div>${ot.user?.name || 'Sin asignar'}</div>
        </div>
        <div class="info-item">
          <div class="label">Estado:</div>
          <div>${ot.estado}</div>
        </div>
      </div>

      <div class="json-data">
        <h3>Datos de la Orden de Trabajo:</h3>
        <div class="json-content">${JSON.stringify(jsonData, null, 2)}</div>
      </div>
    </body>
    </html>
  `
}

// Función para renderizar el HTML del PDF para Cancelación de Visita (X-1)
function renderCancelacionVisitaHTML(ot: any, logoBase64: string) {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}

  // Extraer datos del JSON según la estructura proporcionada
  const respuesta = jsonData.RESPUESTA || {}
  const motivo = respuesta.motivo_cancelacion || 'Sin especificar'
  const observaciones = respuesta.observaciones || 'Sin observaciones'

  // Formatear fecha
  const fechaVisita = ot.agenda?.fechaAgenda ?
    new Date(ot.agenda.fechaAgenda).toLocaleDateString('es-CL', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }) : ''

  // Obtener información de la OT
  const otNumero = jsonData.FKLBDOCVER || ot.tipoOT?.codigo || ''
  const version = '1'
  const autor = ot.user?.name || 'N/A'
  const fechaActual = new Date().toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .client-info {
          margin-bottom: 4px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .client-row {
          display: flex;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .client-row strong {
          display: inline-block;
          width: 110px;
          color: #111111;
          flex-shrink: 0;
        }
        .work-info {
          display: flex;
          gap: 14px;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          margin-bottom: 4px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .work-left,
        .work-right {
          flex: 1;
        }
        .work-row {
          display: flex;
          color: #1A1A1A;
        }
        .work-row strong {
          display: inline-block;
          width: 110px;
          color: #111111;
          flex-shrink: 0;
        }
        .motivo-section {
          margin-top: 2px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .motivo-row {
          display: flex;
          padding: 2.5px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          align-items: flex-start;
          color: #1A1A1A;
        }
        .motivo-row strong {
          display: inline-block;
          width: 150px;
          color: #111111;
          flex-shrink: 0;
        }
        .observaciones-section {
          margin-top: 10px;
          font-size: 9pt;
          line-height: 1.25;
          color: #111111;
        }
        .observaciones-content {
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          border-radius: 2px;
          padding: 6px 8px;
          min-height: 60px;
          margin-top: 4px;
          font-size: 9pt;
          line-height: 1.25;
          color: #1A1A1A;
        }
      </style>
    </head>
    <body>
      ${renderOTHeaderHTML({
        logoBase64,
        otNumber: String(getOTNumber(ot)),
        codigo: ot.tipoOT?.codigo || 'X-1 001',
        titles: ['ORDEN DE TRABAJO', 'SUSPENDIDO EN TERRENO'],
        subtitle: 'Por Laboratorista en Terreno'
      })}
      
      <div class="client-info">
        <div class="client-row">
          <strong>Cliente:</strong>
          <span>${cliente?.rut || 'N/A'} - ${cliente?.razonSocial || 'Cliente no especificado'}</span>
        </div>
        <div class="client-row">
          <strong>Obra:</strong>
          <span>${obra?.codigo || 'N/A'} - ${obra?.nombre || 'Obra no especificada'} - ${obra?.direccion || ''}</span>
        </div>
      </div>
      
      <div class="work-info">
        <div class="work-left">
          <div class="work-row">
            <strong>Laboratorista:</strong>
            <span>${autor}</span>
          </div>
        </div>
        <div class="work-right">
          <div class="work-row">
            <strong>Fecha:</strong>
            <span>${fechaVisita}</span>
          </div>
        </div>
      </div>
      
      <div class="motivo-section">
        <div class="motivo-row">
          <strong>Motivo de la cancelación:</strong>
          <span>${motivo}</span>
        </div>
      </div>
      
      <div class="observaciones-section">
        <div><strong>Observaciones:</strong></div>
        <div class="observaciones-content">
          ${observaciones}
        </div>
      </div>
    </body>
    </html>
  `
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const id = params.id

    // Buscar la OT con toda la información relacionada
    const ot = await prisma.ordenTrabajo.findUnique({
      where: { id },
      include: {
        tipoOT: true,
        user: true,
        agenda: {
          include: {
            cliente: true,
            obra: true
          }
        }
      }
    })

    if (!ot) {
      return new NextResponse('Orden de Trabajo no encontrada', { status: 404 })
    }

    // Cargar logo como base64
    const logoPath = `${process.cwd()}/public/images/logos/PAMPA_MG_2025_017-2.png`
    const logoBase64 = fs.existsSync(logoPath)
      ? 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64')
      : ''

    const url = new URL(request.url)
    const isClientVersion = (url.searchParams.get('version') || '').trim().toLowerCase() === 'cliente'
    let html = ''

    // Generar HTML según el tipo de OT
    switch (ot.tipoOT?.codigo) {
      case 'R-12-03': // Control de Compactación
        html = renderControlCompactacionHTML(ot, logoBase64, isClientVersion)
        break
      case 'R-12-99': // Retiro de Probetas
        html = renderRetiroProbetasHTML(ot, logoBase64)
        break
      case 'R-12-39': // Muestreo de Hormigón Fresco
        html = renderMuestreoHormigonFrescoHTML(ot, logoBase64)
        break
      case 'R-12-27': // Muestreo de Materiales
        html = renderMuestreoMaterialesHTML(ot, logoBase64)
        break
      case 'R-12-58': // Muestreo de Testigos
        html = renderMuestreoTestigosHTML(ot, logoBase64)
        break
      case 'R-12-31': // Toma de Muestra de Extracción
        html = renderExtraccionAsfálticaHTML(ot, logoBase64)
        break
      case 'R-12-34': // Orden de Trabajo General
        html = renderOrdenTrabajoGeneralHTML(ot, logoBase64)
        break
      case 'X-1': // Suspendido en Terreno
      case 'X-1 001':
        html = renderCancelacionVisitaHTML(ot, logoBase64)
        break
      default:
        html = renderGenericOTHTML(ot, logoBase64)
        break
    }

    // Si la URL tiene ?preview=1, devolver HTML en lugar de PDF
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
      format: OT_PDF_PAGE_FORMAT,
      margin: OT_PDF_PAGE_MARGINS,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: renderOTFooterTemplate(),
      printBackground: true,
      preferCSSPageSize: true
    })

    await browser.close()

    // Generar nombre del archivo
    const tipoCode = ot.tipoOT?.codigo || 'OT'
    const fileName =
      isClientVersion && tipoCode === 'R-12-03'
        ? `${tipoCode}_${getOTNumber(ot)}_cliente.pdf`
        : `${tipoCode}_${getOTNumber(ot)}.pdf`

    return new NextResponse(Buffer.from(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`
      }
    })

  } catch (error) {
    console.error('Error al generar PDF de OT:', error)
    return new NextResponse('Error interno del servidor', { status: 500 })
  }
}
