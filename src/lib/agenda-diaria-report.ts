import { SECTORES_COMERCIALES } from '@/constants/sectoresComerciales'

export const MAX_AGENDA_REPORT_DAYS = 7

export interface AgendaDiariaServicio {
  codigo: string
  nombre: string
  cantidad: number
  norma?: string | null
  observacion?: string | null
}

export interface AgendaDiariaVisitInput {
  id: number
  fechaInicio: Date | string
  fechaFin?: Date | string | null
  estado: string
  obraId: number | null
  numeroObra?: string | null
  nombreObra?: string | null
  clienteNombre?: string | null
  comuna?: string | null
  direccion?: string | null
  sectorComercial?: string | null
  referencia?: string | null
  georreferencia?: string | null
  solicitanteNombre?: string | null
  solicitanteTelefono?: string | null
  servicios: AgendaDiariaServicio[]
}

export interface SoilResultInput {
  obraId: number
  procedencia?: string | null
  item?: string | null
  fecha: Date | string | null
  comunaSector?: string | null
  rcm: string
  proctor?: number | null
  humedad?: number | null
  densidadMin?: number | null
  densidadMax?: number | null
}

export interface SoilResultFormatted {
  procedencia: string
  item: string
  fechaDisplay: string
  fechaSort: number
  comunaSector: string
  rcm: string
  proctor: number | null
  humedad: number | null
  densidadMin: number | null
  densidadMax: number | null
}

export interface AgendaDiariaVisitFormatted {
  id: number
  numeroCorrelativo: number
  dateKey: string
  horaDisplay: string
  sinHorario: boolean
  sortTimestamp: number
  estadoDisplay: string
  obraId: number | null
  numeroObra: string
  nombreObra: string
  clienteNombre: string
  comuna: string
  direccion: string
  sectorComercial: string
  referencia: string
  georreferencia: string
  solicitanteNombre: string
  solicitanteTelefono: string
  servicios: AgendaDiariaServicio[]
}

export interface AgendaDiariaObraBlock {
  obraId: number | null
  numeroObra: string
  nombreObra: string
  visitas: AgendaDiariaVisitFormatted[]
  soilResults: SoilResultFormatted[]
  soilTotalCount: number
  soilPeriodLabel: string
}

export interface AgendaDiariaDayGroup {
  dateKey: string
  dateLabel: string
  totalVisitas: number
  blocks: AgendaDiariaObraBlock[]
}

export interface AgendaDiariaReportData {
  laboratoristaNombre: string
  fechaInicio: string
  fechaFin: string
  isRange: boolean
  totalVisitas: number
  days: AgendaDiariaDayGroup[]
}

const MAX_SOIL_ROWS_PER_OBRA = 100
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/

export const escapeHtml = (value: unknown): string => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export const normalizeSectorComercialLabel = (raw?: string | null): string => {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed) return 'No informado'
  const found = SECTORES_COMERCIALES.find(
    item => item.value === trimmed || item.label.toLowerCase() === trimmed.toLowerCase()
  )
  return found ? found.label : trimmed
}

export const validateDateRange = (
  fechaInicioRaw: string,
  fechaFinRaw?: string | null
): { ok: true; fechaInicio: string; fechaFin: string; dayCount: number } | { ok: false; error: string } => {
  const fechaInicio = String(fechaInicioRaw ?? '').trim().slice(0, 10)
  const fechaFin = String(fechaFinRaw || fechaInicio).trim().slice(0, 10)
  if (!DATE_KEY_REGEX.test(fechaInicio) || !DATE_KEY_REGEX.test(fechaFin)) {
    return { ok: false, error: 'Debe seleccionar una fecha válida en formato YYYY-MM-DD.' }
  }
  const startUtc = new Date(`${fechaInicio}T00:00:00.000Z`)
  const endUtc = new Date(`${fechaFin}T00:00:00.000Z`)
  if (
    Number.isNaN(startUtc.getTime()) ||
    Number.isNaN(endUtc.getTime()) ||
    startUtc.toISOString().slice(0, 10) !== fechaInicio ||
    endUtc.toISOString().slice(0, 10) !== fechaFin
  ) {
    return { ok: false, error: 'Las fechas seleccionadas no son válidas.' }
  }
  const diffDays = Math.round((endUtc.getTime() - startUtc.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDays < 0) {
    return { ok: false, error: 'La fecha de término debe ser igual o posterior a la fecha de inicio.' }
  }
  const dayCount = diffDays + 1
  if (dayCount > MAX_AGENDA_REPORT_DAYS) {
    return { ok: false, error: `El intervalo máximo permitido es de ${MAX_AGENDA_REPORT_DAYS} días corridos.` }
  }
  return { ok: true, fechaInicio, fechaFin, dayCount }
}

export const formatDateKeyDDMMYYYY = (dateKey: string): string => {
  if (!DATE_KEY_REGEX.test(dateKey)) return dateKey
  const [year, month, day] = dateKey.split('-')
  return `${day}-${month}-${year}`
}

export const formatDateKeyLongEs = (dateKey: string): string => {
  if (!DATE_KEY_REGEX.test(dateKey)) return dateKey
  const [year, month, day] = dateKey.split('-').map(Number)
  const utcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return utcDate.toLocaleDateString('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })
}

export const formatSoilNumber = (value?: number | null): string => {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return '—'
  const rounded = Math.round(value * 100) / 100
  return String(rounded).replace('.', ',')
}

const extractUtcDateParts = (value: Date | string): { dateKey: string; hours: number; minutes: number; ts: number } => {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    return { dateKey: '9999-99-99', hours: 0, minutes: 0, ts: Number.MAX_SAFE_INTEGER }
  }
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return {
    dateKey: `${year}-${month}-${day}`,
    hours: date.getUTCHours(),
    minutes: date.getUTCMinutes(),
    ts: date.getTime()
  }
}

const formatSoilDate = (value: Date | string | null | undefined): { display: string; sort: number } => {
  if (!value) return { display: '—', sort: 0 }
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return { display: '—', sort: 0 }
  const dateKey = date.toISOString().slice(0, 10)
  return { display: formatDateKeyDDMMYYYY(dateKey), sort: date.getTime() }
}

const prepareSoilResultsByObra = (
  soilResults: SoilResultInput[]
): Map<number, { rows: SoilResultFormatted[]; totalCount: number; periodLabel: string }> => {
  const byObra = new Map<number, SoilResultFormatted[]>()
  for (const row of soilResults) {
    const { display, sort } = formatSoilDate(row.fecha)
    const formatted: SoilResultFormatted = {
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
    const existing = byObra.get(row.obraId)
    if (existing) {
      existing.push(formatted)
    } else {
      byObra.set(row.obraId, [formatted])
    }
  }
  const result = new Map<number, { rows: SoilResultFormatted[]; totalCount: number; periodLabel: string }>()
  byObra.forEach((rows, obraId) => {
    rows.sort((a, b) => {
      if (b.fechaSort !== a.fechaSort) return b.fechaSort - a.fechaSort
      return b.rcm.localeCompare(a.rcm, 'es', { numeric: true })
    })
    const totalCount = rows.length
    const limited = rows.slice(0, MAX_SOIL_ROWS_PER_OBRA)
    const validDated = limited.filter(r => r.fechaSort > 0)
    let periodLabel = ''
    if (validDated.length > 0) {
      const newest = validDated[0].fechaDisplay
      const oldest = validDated[validDated.length - 1].fechaDisplay
      periodLabel = oldest === newest ? `Fecha: ${newest}` : `Período: ${oldest} al ${newest}`
    }
    result.set(obraId, { rows: limited, totalCount, periodLabel })
  })
  return result
}

export const buildAgendaDiariaReport = (params: {
  laboratoristaNombre: string
  fechaInicio: string
  fechaFin: string
  visits: AgendaDiariaVisitInput[]
  soilResults: SoilResultInput[]
}): AgendaDiariaReportData => {
  const { laboratoristaNombre, fechaInicio, fechaFin, visits, soilResults } = params
  const soilMap = prepareSoilResultsByObra(soilResults)
  // Filtrar estrictamente visitas en estado AGENDADA y dentro del rango solicitado
  const agendadas = visits.filter(v => String(v.estado || '').toUpperCase() === 'AGENDADA')
  const visitsByDay = new Map<string, AgendaDiariaVisitFormatted[]>()

  for (const visit of agendadas) {
    const { dateKey, hours, minutes, ts } = extractUtcDateParts(visit.fechaInicio)
    if (dateKey < fechaInicio || dateKey > fechaFin) continue
    const sinHorario = hours === 0 && minutes === 0
    const horaDisplay = sinHorario
      ? 'Sin horario'
      : `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    const formatted: AgendaDiariaVisitFormatted = {
      id: visit.id,
      numeroCorrelativo: 0,
      dateKey,
      horaDisplay,
      sinHorario,
      sortTimestamp: ts,
      estadoDisplay: 'Agendada',
      obraId: visit.obraId,
      numeroObra: String(visit.numeroObra ?? '').trim(),
      nombreObra: String(visit.nombreObra ?? '').trim() || 'Sin obra asignada',
      clienteNombre: String(visit.clienteNombre ?? '').trim() || 'Sin cliente',
      comuna: String(visit.comuna ?? '').trim() || 'Sin comuna',
      direccion: String(visit.direccion ?? '').trim() || 'Sin dirección',
      sectorComercial: normalizeSectorComercialLabel(visit.sectorComercial),
      referencia: String(visit.referencia ?? '').trim(),
      georreferencia: String(visit.georreferencia ?? '').trim(),
      solicitanteNombre: String(visit.solicitanteNombre ?? '').trim() || 'Sin solicitante',
      solicitanteTelefono: String(visit.solicitanteTelefono ?? '').trim(),
      servicios: Array.isArray(visit.servicios) ? visit.servicios : []
    }
    const dayList = visitsByDay.get(dateKey)
    if (dayList) {
      dayList.push(formatted)
    } else {
      visitsByDay.set(dateKey, [formatted])
    }
  }

  const compareVisits = (a: AgendaDiariaVisitFormatted, b: AgendaDiariaVisitFormatted): number => {
    if (a.sinHorario !== b.sinHorario) return a.sinHorario ? 1 : -1
    if (a.sortTimestamp !== b.sortTimestamp) return a.sortTimestamp - b.sortTimestamp
    return a.id - b.id
  }

  const sortedDateKeys = Array.from(visitsByDay.keys()).sort((a, b) => a.localeCompare(b))
  const days: AgendaDiariaDayGroup[] = sortedDateKeys.map(dateKey => {
    const dayVisits = visitsByDay.get(dateKey) || []
    // Agrupar visitas de la misma obra en el mismo día para dejarlas juntas y mostrar la tabla de suelo una sola vez
    const blockMap = new Map<string, AgendaDiariaVisitFormatted[]>()
    for (const visit of dayVisits) {
      const key = visit.obraId !== null ? `obra-${visit.obraId}` : `visit-${visit.id}`
      const existing = blockMap.get(key)
      if (existing) {
        existing.push(visit)
      } else {
        blockMap.set(key, [visit])
      }
    }

    const rawBlocks = Array.from(blockMap.values()).map(groupVisits => {
      const sortedGroup = [...groupVisits].sort(compareVisits)
      const allSinHorario = sortedGroup.every(v => v.sinHorario)
      const anchor = sortedGroup[0]
      return {
        allSinHorario,
        anchorTimestamp: anchor.sortTimestamp,
        anchorId: anchor.id,
        visitas: sortedGroup
      }
    })

    rawBlocks.sort((a, b) => {
      if (a.allSinHorario !== b.allSinHorario) return a.allSinHorario ? 1 : -1
      if (a.anchorTimestamp !== b.anchorTimestamp) return a.anchorTimestamp - b.anchorTimestamp
      return a.anchorId - b.anchorId
    })

    let correlativo = 1
    const blocks: AgendaDiariaObraBlock[] = rawBlocks.map(block => {
      const visitas = block.visitas.map(visit => ({
        ...visit,
        numeroCorrelativo: correlativo++
      }))
      const first = visitas[0]
      const soilInfo = first.obraId !== null ? soilMap.get(first.obraId) : undefined
      return {
        obraId: first.obraId,
        numeroObra: first.numeroObra,
        nombreObra: first.nombreObra,
        visitas,
        soilResults: soilInfo?.rows || [],
        soilTotalCount: soilInfo?.totalCount || 0,
        soilPeriodLabel: soilInfo?.periodLabel || ''
      }
    })

    return {
      dateKey,
      dateLabel: formatDateKeyLongEs(dateKey),
      totalVisitas: dayVisits.length,
      blocks
    }
  })

  const totalVisitas = days.reduce((sum, day) => sum + day.totalVisitas, 0)
  return {
    laboratoristaNombre: laboratoristaNombre.trim() || 'Laboratorista',
    fechaInicio,
    fechaFin,
    isRange: fechaInicio !== fechaFin,
    totalVisitas,
    days
  }
}

const renderReferenciaLine = (referencia: string, georreferencia: string): string => {
  if (!referencia && !georreferencia) return ''
  if (referencia && georreferencia) {
    return `<div class="loc-meta"><span class="loc-meta-label">Referencia:</span> ${escapeHtml(referencia)} (${escapeHtml(georreferencia)})</div>`
  }
  if (referencia) {
    return `<div class="loc-meta"><span class="loc-meta-label">Referencia:</span> ${escapeHtml(referencia)}</div>`
  }
  return `<div class="loc-meta"><span class="loc-meta-label">Georreferencia:</span> ${escapeHtml(georreferencia)}</div>`
}

const isNormaAlreadyInNombre = (nombre: string, norma?: string | null): boolean => {
  const cleanNorma = String(norma ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  if (!cleanNorma) return true
  const cleanNombre = String(nombre ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  return cleanNombre.includes(cleanNorma)
}

const renderServiciosList = (servicios: AgendaDiariaServicio[]): string => {
  if (!servicios || servicios.length === 0) {
    return `<div class="muted-empty">Sin servicios programados</div>`
  }
  return servicios
    .map(servicio => {
      const normaHtml =
        servicio.norma && !isNormaAlreadyInNombre(servicio.nombre, servicio.norma)
          ? `<div class="srv-norma">${escapeHtml(servicio.norma)}</div>`
          : ''
      const obsHtml = servicio.observacion ? `<div class="srv-obs">Obs: ${escapeHtml(servicio.observacion)}</div>` : ''
      return `
        <div class="srv-item">
          <div class="srv-qty">${escapeHtml(servicio.cantidad)} &times;</div>
          <div class="srv-body">
            <div class="srv-name">${escapeHtml(servicio.nombre)}</div>
            ${normaHtml}
            ${obsHtml}
          </div>
        </div>
      `
    })
    .join('')
}

const renderVisitSection = (visit: AgendaDiariaVisitFormatted, isAdditionalInSameObra: boolean): string => {
  const obraTitle = visit.numeroObra
    ? `N° ${escapeHtml(visit.numeroObra)} &middot; ${escapeHtml(visit.nombreObra)}`
    : escapeHtml(visit.nombreObra)
  const visitaLabel = `Visita ${String(visit.numeroCorrelativo).padStart(2, '0')}`
  const phoneHtml = visit.solicitanteTelefono
    ? `<div class="sol-phone">${escapeHtml(visit.solicitanteTelefono)}</div>`
    : `<div class="sol-phone-empty">Teléfono: —</div>`
  const refHtml = renderReferenciaLine(visit.referencia, visit.georreferencia)

  return `
    <div class="visit-block${isAdditionalInSameObra ? ' visit-block-chained' : ''}">
      <div class="visit-header">
        <div class="visit-time-col">
          <div class="visit-time${visit.sinHorario ? ' visit-time-unscheduled' : ''}">${escapeHtml(visit.horaDisplay)}</div>
          <div class="visit-correlativo">${visitaLabel}</div>
        </div>
        <div class="visit-obra-col">
          <div class="visit-obra-title">${obraTitle}</div>
          <div class="visit-cliente">${escapeHtml(visit.clienteNombre)}</div>
        </div>
        <div class="visit-status-col">
          <span class="status-badge">${escapeHtml(visit.estadoDisplay)}</span>
        </div>
      </div>
      <div class="visit-grid">
        <div class="visit-col visit-col-loc">
          <div class="col-label">UBICACIÓN</div>
          <div class="loc-comuna">${escapeHtml(visit.comuna)}</div>
          <div class="loc-dir">${escapeHtml(visit.direccion)}</div>
          <div class="loc-meta"><span class="loc-meta-label">Sector:</span> ${escapeHtml(visit.sectorComercial)}</div>
          ${refHtml}
        </div>
        <div class="visit-col visit-col-sol">
          <div class="col-label">SOLICITANTE</div>
          <div class="sol-name">${escapeHtml(visit.solicitanteNombre)}</div>
          ${phoneHtml}
        </div>
        <div class="visit-col visit-col-srv">
          <div class="col-label">SERVICIOS &middot; CANTIDAD</div>
          ${renderServiciosList(visit.servicios)}
        </div>
      </div>
    </div>
  `
}

const renderSoilSection = (block: AgendaDiariaObraBlock): string => {
  const obraRefTitle = block.numeroObra
    ? `Resultados de suelo de referencia &middot; Obra ${escapeHtml(block.numeroObra)}`
    : 'Resultados de suelo de referencia'
  const countLabel =
    block.soilTotalCount > block.soilResults.length
      ? `Mostrando ${block.soilResults.length} más recientes de ${block.soilTotalCount} registros`
      : `${block.soilTotalCount} ${block.soilTotalCount === 1 ? 'registro' : 'registros'}`
  const periodHtml = block.soilPeriodLabel ? `<div class="soil-period">${escapeHtml(block.soilPeriodLabel)}</div>` : ''

  if (block.soilResults.length === 0) {
    return `
      <div class="soil-section soil-section-empty">
        <div class="soil-header">
          <div>
            <div class="soil-title">${obraRefTitle}</div>
          </div>
          <div class="soil-count">0 registros</div>
        </div>
        <div class="soil-empty">No se registran resultados de suelo para esta obra.</div>
      </div>
    `
  }

  const rowsHtml = block.soilResults
    .map(
      row => `
        <tr>
          <td>${escapeHtml(row.procedencia)}</td>
          <td>${escapeHtml(row.item)}</td>
          <td class="col-center nowrap">${escapeHtml(row.fechaDisplay)}</td>
          <td>${escapeHtml(row.comunaSector)}</td>
          <td class="col-center nowrap rcm-code">${escapeHtml(row.rcm)}</td>
          <td class="col-num nowrap">${formatSoilNumber(row.proctor)}</td>
          <td class="col-num nowrap">${formatSoilNumber(row.humedad)}</td>
          <td class="col-num nowrap">${formatSoilNumber(row.densidadMin)}</td>
          <td class="col-num nowrap">${formatSoilNumber(row.densidadMax)}</td>
        </tr>
      `
    )
    .join('')

  return `
    <div class="soil-section">
      <table class="soil-table">
        <thead>
          <tr class="soil-meta-row">
            <th colspan="7" class="soil-meta-cell soil-meta-left">
              <div class="soil-title">${obraRefTitle}</div>
              ${periodHtml}
            </th>
            <th colspan="2" class="soil-meta-cell soil-meta-right">
              <div class="soil-count">${escapeHtml(countLabel)}</div>
            </th>
          </tr>
          <tr class="soil-cols-row">
            <th style="width: 14%;">Procedencia</th>
            <th style="width: 17%;">Ítem</th>
            <th style="width: 11%;" class="col-center">Fecha ensayo</th>
            <th style="width: 18%;">Comuna / sector</th>
            <th style="width: 10%;" class="col-center">RCM</th>
            <th style="width: 7.5%;" class="col-num">PROC</th>
            <th style="width: 7.5%;" class="col-num">HUME</th>
            <th style="width: 7.5%;" class="col-num">D-MIN</th>
            <th style="width: 7.5%;" class="col-num">D-MAX</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr class="soil-foot-row">
            <td colspan="9"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  `
}

export const renderAgendaDiariaHTML = (report: AgendaDiariaReportData, logoBase64: string): string => {
  const reportTitle = report.isRange ? 'AGENDA DEL LABORATORISTA' : 'RUTA DIARIA'
  const fechaLabel = report.isRange
    ? `<span class="meta-label">Período:</span> ${formatDateKeyDDMMYYYY(report.fechaInicio)} al ${formatDateKeyDDMMYYYY(report.fechaFin)}`
    : `<span class="meta-label">Fecha:</span> ${formatDateKeyDDMMYYYY(report.fechaInicio)}`

  const daysHtml =
    report.days.length === 0
      ? `
        <div class="empty-report">
          No existen visitas en estado <strong>Agendada</strong> para <strong>${escapeHtml(report.laboratoristaNombre)}</strong>
          en el período seleccionado (${formatDateKeyDDMMYYYY(report.fechaInicio)}${report.isRange ? ` al ${formatDateKeyDDMMYYYY(report.fechaFin)}` : ''}).
        </div>
      `
      : report.days
          .map(day => {
            const visitasText = `${day.totalVisitas} ${day.totalVisitas === 1 ? 'visita' : 'visitas'}`
            const blocksHtml = day.blocks
              .map(block => {
                const sameObraBanner =
                  block.visitas.length > 1
                    ? `<div class="same-obra-note">Misma obra en esta jornada &middot; ${block.visitas.length} visitas agrupadas</div>`
                    : ''
                const visitsHtml = block.visitas.map((v, idx) => renderVisitSection(v, idx > 0)).join('')
                const soilHtml = renderSoilSection(block)
                const keepCardTogether = block.soilResults.length === 0 && block.visitas.length === 1
                return `
                  <div class="obra-card${keepCardTogether ? ' obra-card-keep-together' : ''}">
                    ${sameObraBanner}
                    ${visitsHtml}
                    ${soilHtml}
                  </div>
                `
              })
              .join('')
            return `
              <div class="day-section">
                <div class="day-banner">
                  <div class="day-banner-left">${escapeHtml(day.dateLabel)}</div>
                  <div class="day-banner-right">${escapeHtml(report.laboratoristaNombre)} &middot; ${visitasText}</div>
                </div>
                ${blocksHtml}
              </div>
            `
          })
          .join('')

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>${reportTitle} - ${escapeHtml(report.laboratoristaNombre)}</title>
    <style>
      @page {
        size: A4 portrait;
        margin: 8mm 8mm 18mm 8mm;
      }
      * {
        box-sizing: border-box;
      }
      body {
        font-family: 'Segoe UI', 'Inter', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
        margin: 0;
        padding: 0;
        color: #1f2937;
        font-size: 9.5px;
        line-height: 1.35;
        background: #ffffff;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .top-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-bottom: 8px;
        border-bottom: 2px solid #FF0096;
      }
      .brand-left {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .brand-logo {
        height: 30px;
        width: auto;
        display: block;
      }
      .brand-name {
        font-size: 13px;
        font-weight: 700;
        color: #1e293b;
        letter-spacing: -0.01em;
      }
      .brand-right {
        text-align: right;
        font-size: 8.5px;
        color: #64748b;
        line-height: 1.35;
      }
      .brand-right-strong {
        font-weight: 600;
        color: #334155;
      }
      .report-hero {
        text-align: center;
        padding: 10px 0 11px 0;
      }
      .report-title {
        font-size: 17px;
        font-weight: 800;
        color: #0000B4;
        letter-spacing: 0.04em;
        margin: 0 0 4px 0;
      }
      .report-meta {
        font-size: 9.5px;
        color: #334155;
        display: flex;
        justify-content: center;
        gap: 18px;
        flex-wrap: wrap;
      }
      .meta-label {
        font-weight: 700;
        color: #0f172a;
      }
      .day-section {
        margin-bottom: 12px;
      }
      .day-banner {
        background: #0000B4;
        color: #ffffff;
        padding: 5px 11px;
        border-radius: 4px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
        break-after: avoid;
        page-break-after: avoid;
      }
      .day-banner-left {
        font-size: 10.5px;
        font-weight: 700;
      }
      .day-banner-right {
        font-size: 9px;
        font-weight: 500;
        opacity: 0.95;
      }
      .obra-card {
        border: 1px solid #d5dce8;
        border-radius: 5px;
        margin-bottom: 10px;
        background: #ffffff;
        box-decoration-break: clone;
        -webkit-box-decoration-break: clone;
      }
      .obra-card-keep-together {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .same-obra-note {
        background: #fdf2f8;
        color: #9d174d;
        border-bottom: 1px solid #fbcfe8;
        font-size: 8px;
        font-weight: 600;
        padding: 3px 10px;
        border-radius: 4px 4px 0 0;
        break-after: avoid;
        page-break-after: avoid;
      }
      .visit-block {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .visit-block-chained {
        border-top: 1.5px dashed #cbd5e1;
      }
      .visit-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 7px 10px;
        background: #f6f8fc;
        border-bottom: 1px solid #e2e8f0;
      }
      .visit-time-col {
        min-width: 72px;
        flex-shrink: 0;
      }
      .visit-time {
        font-size: 12px;
        font-weight: 800;
        color: #0000B4;
        line-height: 1.15;
      }
      .visit-time-unscheduled {
        font-size: 10px;
      }
      .visit-correlativo {
        font-size: 8px;
        color: #64748b;
        margin-top: 2px;
      }
      .visit-obra-col {
        flex: 1;
        min-width: 0;
      }
      .visit-obra-title {
        font-size: 10.5px;
        font-weight: 700;
        color: #0f172a;
        line-height: 1.25;
      }
      .visit-cliente {
        font-size: 8.8px;
        color: #64748b;
        margin-top: 2px;
      }
      .visit-status-col {
        flex-shrink: 0;
      }
      .status-badge {
        display: inline-block;
        padding: 2px 8px;
        font-size: 8.5px;
        font-weight: 600;
        color: #15803d;
        background: #f0fdf4;
        border: 1px solid #bbf7d0;
        border-radius: 4px;
      }
      .visit-grid {
        display: flex;
        align-items: stretch;
        border-bottom: 1px solid #e2e8f0;
      }
      .visit-col {
        padding: 7px 10px;
      }
      .visit-col-loc {
        width: 34%;
        border-right: 1px solid #e2e8f0;
      }
      .visit-col-sol {
        width: 24%;
        border-right: 1px solid #e2e8f0;
      }
      .visit-col-srv {
        width: 42%;
      }
      .col-label {
        font-size: 7.5px;
        font-weight: 700;
        color: #64748b;
        letter-spacing: 0.05em;
        margin-bottom: 4px;
      }
      .loc-comuna {
        font-size: 9.8px;
        font-weight: 700;
        color: #0f172a;
        margin-bottom: 2px;
      }
      .loc-dir {
        font-size: 9px;
        color: #334155;
        margin-bottom: 3px;
      }
      .loc-meta {
        font-size: 8.3px;
        color: #475569;
        margin-top: 1px;
      }
      .loc-meta-label {
        font-weight: 600;
        color: #334155;
      }
      .sol-name {
        font-size: 9.8px;
        font-weight: 700;
        color: #0f172a;
        margin-bottom: 3px;
      }
      .sol-phone {
        font-size: 9px;
        font-weight: 600;
        color: #0000B4;
      }
      .sol-phone-empty {
        font-size: 8.5px;
        color: #64748b;
      }
      .srv-item {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        margin-bottom: 4px;
      }
      .srv-item:last-child {
        margin-bottom: 0;
      }
      .srv-qty {
        font-size: 9.2px;
        font-weight: 800;
        color: #0000B4;
        min-width: 22px;
        white-space: nowrap;
      }
      .srv-body {
        flex: 1;
        min-width: 0;
      }
      .srv-name {
        font-size: 9px;
        font-weight: 600;
        color: #0f172a;
        line-height: 1.25;
      }
      .srv-norma {
        font-size: 7.8px;
        color: #64748b;
        margin-top: 1px;
      }
      .srv-obs {
        font-size: 7.8px;
        color: #475569;
        font-style: italic;
        margin-top: 1px;
      }
      .muted-empty {
        font-size: 8.5px;
        color: #94a3b8;
        font-style: italic;
      }
      .soil-section {
        padding: 7px 10px 9px 10px;
      }
      .soil-section-empty {
        break-inside: avoid;
        page-break-inside: avoid;
        break-before: avoid;
        page-break-before: avoid;
      }
      .soil-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 4px;
      }
      .soil-title {
        font-size: 9.2px;
        font-weight: 700;
        color: #0000B4;
      }
      .soil-period {
        font-size: 7.8px;
        font-weight: 400;
        color: #64748b;
        margin-top: 1px;
      }
      .soil-count {
        font-size: 8px;
        font-weight: 400;
        color: #64748b;
        white-space: nowrap;
      }
      .soil-empty {
        font-size: 8.5px;
        color: #64748b;
        font-style: italic;
        padding: 4px 0 2px 0;
      }
      .soil-table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        font-size: 7.6px;
        table-layout: fixed;
        break-inside: auto;
        page-break-inside: auto;
      }
      .soil-table thead {
        display: table-header-group;
      }
      .soil-table tbody {
        display: table-row-group;
      }
      .soil-table tfoot {
        display: table-footer-group;
      }
      .soil-table tr {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .soil-table tr.soil-meta-row th.soil-meta-cell {
        background: #ffffff;
        padding: 6px 2px 5px 2px;
        border: none;
        vertical-align: top;
      }
      .soil-table tr.soil-meta-row th.soil-meta-left {
        text-align: left;
      }
      .soil-table tr.soil-meta-row th.soil-meta-right {
        text-align: right;
      }
      .soil-table tr.soil-cols-row th {
        background: #eef2ff;
        color: #0000B4;
        font-weight: 700;
        text-align: left;
        padding: 4px 4.5px;
        border-top: 1.5px solid #c7d2fe;
        border-bottom: 1.5px solid #c7d2fe;
        font-size: 7.4px;
      }
      .soil-table tr.soil-cols-row th:first-child {
        border-left: 1px solid #d5dce8;
      }
      .soil-table tr.soil-cols-row th:last-child {
        border-right: 1px solid #d5dce8;
      }
      .soil-table tbody td {
        padding: 3.5px 4.5px;
        border-bottom: 1px solid #e5e7eb;
        color: #1f2937;
        vertical-align: top;
        word-wrap: break-word;
        overflow-wrap: break-word;
      }
      .soil-table tbody td:first-child {
        border-left: 1px solid #d5dce8;
      }
      .soil-table tbody td:last-child {
        border-right: 1px solid #d5dce8;
      }
      .soil-table tfoot tr.soil-foot-row td {
        padding: 0;
        height: 1px;
        line-height: 0;
        font-size: 0;
        border: none;
        border-top: 1px solid #c7d2fe;
      }
      .soil-table tbody tr:nth-child(even) td {
        background: #fafbff;
      }
      .soil-table tr.soil-cols-row th.col-center,
      .soil-table td.col-center {
        text-align: center;
      }
      .soil-table tr.soil-cols-row th.col-num,
      .soil-table td.col-num {
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      .rcm-code {
        font-weight: 600;
        color: #1e293b;
      }
      .nowrap {
        white-space: nowrap;
      }
      .empty-report {
        text-align: center;
        padding: 36px 20px;
        border: 1px dashed #cbd5e1;
        border-radius: 6px;
        color: #475569;
        font-size: 10.5px;
        background: #f8fafc;
      }
    </style>
  </head>
  <body>
    <div class="top-header">
      <div class="brand-left">
        ${logoBase64 ? `<img src="${logoBase64}" class="brand-logo" alt="Pampa Austral" />` : ''}
        <span class="brand-name">Laboratorio Oficial Pampa Austral</span>
      </div>
      <div class="brand-right">
        <div class="brand-right-strong">Agenda &middot; Uso operacional</div>
        <div>Vista de reporte</div>
      </div>
    </div>
    <div class="report-hero">
      <h1 class="report-title">${reportTitle}</h1>
      <div class="report-meta">
        <div>${fechaLabel}</div>
        <div><span class="meta-label">Laboratorista:</span> ${escapeHtml(report.laboratoristaNombre)}</div>
        <div><span class="meta-label">Visitas:</span> ${report.totalVisitas}</div>
      </div>
    </div>
    ${daysHtml}
  </body>
</html>`
}

export const renderAgendaDiariaFooterTemplate = (report: AgendaDiariaReportData): string => {
  const leftTitle = report.isRange ? 'Agenda del Laboratorista' : 'Ruta Diaria'
  const leftDate = report.isRange
    ? `${formatDateKeyDDMMYYYY(report.fechaInicio)} al ${formatDateKeyDDMMYYYY(report.fechaFin)}`
    : formatDateKeyDDMMYYYY(report.fechaInicio)

  return `
    <div style="width:100%;padding:0 8mm;box-sizing:border-box;font-family:'Segoe UI',Arial,sans-serif;font-size:7px;color:#64748b;border-top:1px solid #FF0096;padding-top:4px;display:flex;justify-content:space-between;align-items:center;gap:6px;">
      <div style="width:130px;text-align:left;color:#64748b;line-height:1.25;"><div>${escapeHtml(leftTitle)}</div><div style="white-space:nowrap;">${escapeHtml(leftDate)}</div></div>
      <div style="flex:1;text-align:center;line-height:1.25;">
        <div>
          <span style="color:#0000B4;font-weight:700;font-size:8.5px;">Descubrir</span>
          <span style="color:#FF0096;font-weight:700;font-size:8.5px;"> &bull; </span>
          <span style="color:#0000B4;font-weight:700;font-size:8.5px;">Proyectar</span>
          <span style="color:#FF0096;font-weight:700;font-size:8.5px;"> &bull; </span>
          <span style="color:#0000B4;font-weight:700;font-size:8.5px;">Concretar</span>
        </div>
        <div>Calle Santa Blanca N° 51, Chillán - Chile | 42-223 82 90 / 42-224 02 55 | <span style="color:#0000B4;font-weight:600;">contacto@pampaustral.cl</span></div>
      </div>
      <div style="width:85px;text-align:right;color:#64748b;white-space:nowrap;">Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>
    </div>
  `
}
