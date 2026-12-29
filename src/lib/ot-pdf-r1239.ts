import {
  OT_PDF_ACCENT_COLOR,
  OT_PDF_BASE_CSS,
  OT_PDF_BORDER_COLOR,
  OT_PDF_DIVIDER_COLOR,
  OT_PDF_HEADER_CSS,
  OT_PDF_SUBTLE_BG,
  OT_PDF_SURFACE_BG,
  formatUbicacionObra,
  isTruthyPdfFlag,
  renderOTHeaderHTML
} from '@/lib/ot-pdf-header'
import { resolveLabFormularioOptionText } from '@/lib/lab-formularios'

const formatOptionalValue = (value: unknown, naFlag?: unknown, naFallback = ''): string => {
  if (isTruthyPdfFlag(naFlag)) return naFallback
  if (value === null || value === undefined) return naFallback
  const trimmed = String(value).trim()
  return trimmed || naFallback
}

const formatDecimal = (value: string): string => value.replace('.', ',')

const formatOptionalWithUnit = (value: unknown, naFlag: unknown, unit: string, naFallback = ''): string => {
  if (isTruthyPdfFlag(naFlag)) return naFallback
  if (value === null || value === undefined) return naFallback
  const trimmed = String(value).trim()
  if (!trimmed) return naFallback
  return `${formatDecimal(trimmed)} ${unit}`
}

const resolveNumeroTarjeta = (respuesta: Record<string, any>, ot: any): string => {
  const rawTarjeta = respuesta?.num_tarjeta
  if (rawTarjeta !== null && rawTarjeta !== undefined && String(rawTarjeta).trim() !== '') {
    return String(rawTarjeta).trim()
  }
  if (Array.isArray(respuesta?.nTarjetaArray) && respuesta.nTarjetaArray.length > 0) {
    const joined = respuesta.nTarjetaArray
      .map((v: unknown) => String(v ?? '').trim())
      .filter(Boolean)
      .join(', ')
    if (joined) return joined
  }
  if (Array.isArray(ot?.numeroTarjeta) && ot.numeroTarjeta.length > 0) {
    const joined = ot.numeroTarjeta
      .map((v: unknown) => String(v ?? '').trim())
      .filter(Boolean)
      .join(', ')
    if (joined) return joined
  }
  return ''
}

export function renderMuestreoHormigonFrescoHTML(ot: any, logoBase64: string, otNumber: string): string {
  const jsonData = ot.jsonOT || {}
  const { cliente, obra } = ot.agenda || {}
  const respuesta = jsonData.RESPUESTA || jsonData
  const ubicacionObra = formatUbicacionObra(obra?.comuna, obra?.region)
  const muestreoInfo = {
    item: formatOptionalValue(respuesta?.item),
    clima: formatOptionalValue(respuesta?.clima),
    regla: formatOptionalValue(respuesta?.regla),
    tAmbiente: formatOptionalWithUnit(respuesta?.t_ambiente, respuesta?.t_ambiente_na, '°C', 'No informado'),
    tHormigon: formatOptionalWithUnit(respuesta?.t_hormigon, respuesta?.t_hormigon_na, '°C', 'No informado'),
    termometro: formatOptionalValue(respuesta?.termometro),
    vibradores: formatOptionalValue(respuesta?.vibradores),
    conoAbrams: formatOptionalValue(respuesta?.cono_abrams),
    numTarjeta: resolveNumeroTarjeta(respuesta, ot),
    correlativoMuestraObra: formatOptionalValue(
      respuesta?.n_correlativo_muestra_obra,
      respuesta?.n_correlativo_muestra_obra_na,
      'No informado'
    ),
    elementoHormigonado: formatOptionalValue(
      respuesta?.elemento_hormigonado ?? ot?.hormigonFresco?.elementoHormigonado,
      respuesta?.elemento_hormigonado_na
    ),
    ubicacionHormigonado: formatOptionalValue(
      respuesta?.ubicacion_hormigonado ?? ot?.hormigonFresco?.ubicacionHormigonado,
      respuesta?.ubicacion_hormigonado_na,
      'No informado'
    ),
    numeroGuia: formatOptionalValue(respuesta?.numero_guia, respuesta?.numero_guia_na, 'No informado'),
    tipoMuestra: formatOptionalValue(respuesta?.tipo_muestra),
    tipoProbeta: resolveLabFormularioOptionText('R-12-39010', 'Tipo de Probeta', respuesta?.tipo_probeta),
    codigoMoldes: formatOptionalValue(respuesta?.codigo_moldes, respuesta?.codigo_moldes_na, 'No informado'),
    fechaIngreso: formatOptionalValue(respuesta?.fecha_ingreso),
    horaMuestreo: formatOptionalValue(respuesta?.hora_muestreo),
    numeroCamion: formatOptionalValue(respuesta?.numero_camion, respuesta?.numero_camion_na, 'No informado'),
    observaciones: formatOptionalValue(respuesta?.observaciones),
    tipoHormigon: formatOptionalValue(respuesta?.tipo_hormigon),
    fechaMuestreo: formatOptionalValue(respuesta?.fecha_muestreo),
    muestreadoPor: formatOptionalValue(respuesta?.muestreado_por),
    patenteCamion: formatOptionalValue(respuesta?.patente_camion, respuesta?.patente_camion_na, 'No informado'),
    tInicioCurado: formatOptionalWithUnit(respuesta?.t_inicio_curado, respuesta?.t_inicio_curado_na, '°C'),
    tipoColocacion: formatOptionalValue(respuesta?.tipo_colocacion),
    tipoTransporte: formatOptionalValue(respuesta?.tipo_transporte),
    lugarExtraccion: formatOptionalValue(respuesta?.lugar_extraccion, respuesta?.lugar_extraccion_na, 'No informado'),
    volumenHormigon: formatOptionalWithUnit(
      respuesta?.volumen_hormigon,
      respuesta?.volumen_hormigon_na,
      'm³',
      'No informado'
    ),
    cantidadProbetas: formatOptionalValue(respuesta?.cantidad_probetas),
    conoAsentamiento: formatOptionalWithUnit(
      respuesta?.cono_asentamiento,
      respuesta?.cono_asentamiento_na,
      'cm',
      'No informado'
    ),
    ensayoSolicitado: resolveLabFormularioOptionText('R-12-39010', 'Ensayo Solicitado', respuesta?.ensayo_solicitado),
    horaLlegadaObra: formatOptionalValue(respuesta?.hora_llegada_obra, respuesta?.hora_llegada_obra_na, 'No informado'),
    horaSalidaPlanta: formatOptionalValue(
      respuesta?.hora_salida_planta,
      respuesta?.hora_salida_planta_na,
      'No informado'
    ),
    horaInicioDescarga: formatOptionalValue(
      respuesta?.hora_inicio_descarga,
      respuesta?.hora_inicio_descarga_na,
      'No informado'
    ),
    horaTerminoDescarga: formatOptionalValue(
      respuesta?.hora_termino_descarga,
      respuesta?.hora_termino_descarga_na,
      'No informado'
    ),
    compactacionProbeta: formatOptionalValue(respuesta?.compactacion_probeta),
    caracteristicasMezcla: formatOptionalValue(respuesta?.caracteristicas_mezcla),
    curadoInicial: Array.isArray(respuesta?.curado_inicial)
      ? respuesta.curado_inicial.filter(Boolean).join(', ')
      : formatOptionalValue(respuesta?.curado_inicial),
    procedenciaHormigon: formatOptionalValue(respuesta?.procedencia_hormigon),
    probetas: Array.isArray(respuesta?.probetas) ? respuesta.probetas : []
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        ${OT_PDF_BASE_CSS}
        ${OT_PDF_HEADER_CSS}
        .client-section {
          margin-bottom: 6px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-row-full {
          display: flex;
          align-items: flex-start;
          padding: 3px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .info-label-fixed {
          width: 132px;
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
        .section-subtitle {
          background-color: ${OT_PDF_SURFACE_BG};
          padding: 4px 8px;
          margin: 8px 0 3px 0;
          font-size: 9pt;
          font-weight: bold;
          line-height: 1.25;
          color: #111111;
        }
        .info-section {
          margin-bottom: 4px;
          font-size: 9pt;
          line-height: 1.25;
        }
        .info-label {
          font-weight: bold;
          color: #111111;
          display: inline;
        }
        .tarjeta-value {
          color: ${OT_PDF_ACCENT_COLOR};
          font-weight: bold;
        }
        .info-row-1col {
          display: grid;
          grid-template-columns: 1fr;
        }
        .info-row-2col {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          column-gap: 16px;
        }
        .info-row-3col {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          column-gap: 16px;
        }
        .info-row-4col {
          display: grid;
          grid-template-columns: 1.08fr 0.92fr 1.04fr 0.96fr;
          column-gap: 10px;
        }
        .info-field {
          min-width: 0;
          padding: 3px 0;
          border-bottom: 1px solid ${OT_PDF_DIVIDER_COLOR};
          color: #1A1A1A;
        }
        .equipment-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          border: 1px solid ${OT_PDF_BORDER_COLOR};
          margin: 4px 0 6px 0;
          font-size: 9pt;
          line-height: 1.25;
          background-color: #FFFFFF;
        }
        .equipment-cell {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
          padding: 5px 8px;
          border-right: 1px solid ${OT_PDF_BORDER_COLOR};
          color: #1A1A1A;
          min-width: 0;
        }
        .equipment-cell:last-child {
          border-right: none;
        }
        .equipment-label {
          font-weight: bold;
          color: #111111;
          white-space: nowrap;
        }
        .equipment-value {
          color: #1A1A1A;
          text-align: right;
          white-space: nowrap;
        }
        .probetas-section {
          display: flex;
          margin: 8px 0 0 0;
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
        otNumber,
        codigo: ot.tipoOT?.codigo || 'R-12-39',
        titles: ['ORDEN DE TRABAJO', 'MUESTREO DE HORMIGÓN FRESCO'],
        referenceHtml:
          '<strong>REFERENCIAS:</strong> Extracción de muestra del hormigón<br>fresco (NCh 171:2008) Requisitos generales de calidad (NCh<br>170:2016); Confección y curado en Obra (NCh 1017:2009)<br>Determinación de la docilidad (NCh 1019:Of 2009)'
      })}

      <!-- Client and Work Info -->
      <div class="client-section">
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
      </div>

      <!-- Sección 1: Antecedentes del muestreo -->
      <div class="section-subtitle">Antecedentes del muestreo</div>
      <div class="info-section">
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Laboratorista:</span> ${ot.user?.name || 'Sin asignar'}
          </div>
          <div class="info-field">
            <span class="info-label">Muestreado por:</span> ${muestreoInfo.muestreadoPor}
          </div>
        </div>
        <div class="info-row-1col">
          <div class="info-field">
            <span class="info-label">Ítem:</span> ${muestreoInfo.item}
          </div>
        </div>
        <div class="info-row-4col">
          <div class="info-field">
            <span class="info-label">Fecha muestreo:</span> ${muestreoInfo.fechaMuestreo}
          </div>
          <div class="info-field">
            <span class="info-label">Hora muestreo:</span> ${muestreoInfo.horaMuestreo}
          </div>
          <div class="info-field">
            <span class="info-label">T° inicio curado:</span> ${muestreoInfo.tInicioCurado}
          </div>
          <div class="info-field">
            <span class="info-label">Fecha ingreso:</span> ${muestreoInfo.fechaIngreso}
          </div>
        </div>
        <div class="info-row-1col">
          <div class="info-field">
            <span class="info-label">Lugar de extracción:</span> ${muestreoInfo.lugarExtraccion}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">N° correlativo muestra para obra:</span> ${muestreoInfo.correlativoMuestraObra}
          </div>
          <div class="info-field">
            <span class="info-label">N° de tarjeta:</span> <span class="tarjeta-value">${muestreoInfo.numTarjeta}</span>
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Elemento hormigonado:</span> ${muestreoInfo.elementoHormigonado}
          </div>
          <div class="info-field">
            <span class="info-label">Ubicación elemento hormigonado:</span> ${muestreoInfo.ubicacionHormigonado}
          </div>
        </div>
      </div>

      <!-- Sección 2: Equipos utilizados -->
      <div class="section-subtitle">Equipos utilizados</div>
      <div class="equipment-grid">
        <div class="equipment-cell">
          <span class="equipment-label">Termómetro:</span>
          <span class="equipment-value">${muestreoInfo.termometro}</span>
        </div>
        <div class="equipment-cell">
          <span class="equipment-label">Cono Abrams:</span>
          <span class="equipment-value">${muestreoInfo.conoAbrams}</span>
        </div>
        <div class="equipment-cell">
          <span class="equipment-label">Vibrador:</span>
          <span class="equipment-value">${muestreoInfo.vibradores}</span>
        </div>
        <div class="equipment-cell">
          <span class="equipment-label">Regla:</span>
          <span class="equipment-value">${muestreoInfo.regla}</span>
        </div>
      </div>

      <!-- Sección 3: Datos del hormigón y confección de probetas -->
      <div class="section-subtitle">Datos del hormigón y confección de probetas</div>
      <div class="info-section">
        <div class="info-row-3col">
          <div class="info-field">
            <span class="info-label">Clima:</span> ${muestreoInfo.clima}
          </div>
          <div class="info-field">
            <span class="info-label">T° ambiente:</span> ${muestreoInfo.tAmbiente}
          </div>
          <div class="info-field">
            <span class="info-label">T° hormigón:</span> ${muestreoInfo.tHormigon}
          </div>
        </div>
        <div class="info-row-3col">
          <div class="info-field">
            <span class="info-label">Número de guía:</span> ${muestreoInfo.numeroGuia}
          </div>
          <div class="info-field">
            <span class="info-label">Número de camión:</span> ${muestreoInfo.numeroCamion}
          </div>
          <div class="info-field">
            <span class="info-label">Patente camión:</span> ${muestreoInfo.patenteCamion}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Tipo de probeta:</span> ${muestreoInfo.tipoProbeta}
          </div>
          <div class="info-field">
            <span class="info-label">Cantidad de probetas:</span> ${muestreoInfo.cantidadProbetas}
          </div>
        </div>
        <div class="info-row-1col">
          <div class="info-field">
            <span class="info-label">Tipo de hormigón:</span> ${muestreoInfo.tipoHormigon}
          </div>
        </div>
        <div class="info-row-1col">
          <div class="info-field">
            <span class="info-label">Ensayo solicitado:</span> ${muestreoInfo.ensayoSolicitado}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Hora salida planta:</span> ${muestreoInfo.horaSalidaPlanta}
          </div>
          <div class="info-field">
            <span class="info-label">Hora llegada obra:</span> ${muestreoInfo.horaLlegadaObra}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Hora inicio descarga:</span> ${muestreoInfo.horaInicioDescarga}
          </div>
          <div class="info-field">
            <span class="info-label">Hora término descarga:</span> ${muestreoInfo.horaTerminoDescarga}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Tipo de transporte:</span> ${muestreoInfo.tipoTransporte}
          </div>
          <div class="info-field">
            <span class="info-label">Procedencia del hormigón:</span> ${muestreoInfo.procedenciaHormigon}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Volumen hormigón:</span> ${muestreoInfo.volumenHormigon}
          </div>
          <div class="info-field">
            <span class="info-label">Cono asentamiento:</span> ${muestreoInfo.conoAsentamiento}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Tipo de muestra:</span> ${muestreoInfo.tipoMuestra}
          </div>
          <div class="info-field">
            <span class="info-label">Características de la mezcla:</span> ${muestreoInfo.caracteristicasMezcla}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Compactación de la probeta:</span> ${muestreoInfo.compactacionProbeta}
          </div>
          <div class="info-field">
            <span class="info-label">Tipo de colocación:</span> ${muestreoInfo.tipoColocacion}
          </div>
        </div>
        <div class="info-row-2col">
          <div class="info-field">
            <span class="info-label">Curado inicial:</span> ${muestreoInfo.curadoInicial}
          </div>
          <div class="info-field">
            <span class="info-label">Código de los moldes:</span> ${muestreoInfo.codigoMoldes}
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
            ${
              muestreoInfo.probetas && muestreoInfo.probetas.length > 0
                ? muestreoInfo.probetas
                    .map(
                      (probeta: any) => `
              <tr>
                <td>${probeta.cantidad || ''}</td>
                <td>${probeta.dias || ''}</td>
              </tr>
            `
                    )
                    .join('')
                : `
              <tr>
                <td>1</td>
                <td>7</td>
              </tr>
              <tr>
                <td>2</td>
                <td>28</td>
              </tr>
            `
            }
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
