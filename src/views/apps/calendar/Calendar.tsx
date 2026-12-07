import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'

import { alpha } from '@mui/material/styles'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import Snackbar from '@mui/material/Snackbar'
import Alert from '@mui/material/Alert'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogActions from '@mui/material/DialogActions'
import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Typography from '@mui/material/Typography'

import FullCalendar from '@fullcalendar/react'
import type { EventInput, CalendarOptions, DayHeaderContentArg, EventContentArg, FormatterInput } from '@fullcalendar/core'
import listPlugin from '@fullcalendar/list'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import esLocale from '@fullcalendar/core/locales/es'
import axios from 'axios'
import { useSnackbar } from 'notistack'
import * as XLSX from 'xlsx'
import { saveAs } from 'file-saver'

// Component Imports
import EventPreview from './preview/EventPreview'
import EditEventSidebar from './edit/EditEventSidebar'
import DuplicateEventSidebar from './duplicate/DuplicateEventSidebar'
import AddEventSidebar from './AddEventSidebar'
import AsignarLaboratoristaModal from './modals/AsignarLaboratoristaModal'
import ReprogramarEventoModal from './modals/ReprogramarEventoModal'
import AgendaSummaryCards from './AgendaSummaryCards'
import type { AgendaKpiFilter, AgendaSummaryStats, AgendaLabResumen } from './AgendaSummaryCards'
import AgendaListView from './AgendaListView'
import type { AgendaListGroupBy } from './AgendaListView'
import { formatDateForBackend, parseDateFromBackend } from '@/utils/dateUtils'
import CambiarEstadoModal from './modals/CambiarEstadoModal'
import { validateDateRange } from '@/lib/agenda-diaria-report'
import type { CalendarProps } from '@/types/apps/calendarTypes'
import { SIN_ASIGNAR_LABORATORISTA_ID } from '@/types/apps/calendarTypes'
import { canEditAgendaVisita, getAgendaNoEditableMessage } from '@/utils/agendaStatusUtils'
import { getInitials } from '@/utils/getInitials'
import { SECTORES_COMERCIALES } from '@/constants/sectoresComerciales'

// Imports para permisos - NUEVO
import { usePermissions } from '@/hooks/usePermissions'
import { permisos } from '@/permisos/permisos'

type CalenderProps = CalendarProps & {
  handleAddEventSidebarToggle: () => void
  addEventSidebarOpen: boolean
}

type StatusType = 'CREADA' | 'ELIMINADA' | 'AGENDADA' | 'SUSPENDIDA' | 'SUSPENDIDA_TERRENO' | 'COMPLETADA' | 'EN_REVISION' | 'ANULADA' | 'RECIBIDA_OK' | 'CODIFICADA'
type StatusFiltersType = Record<StatusType, boolean> & { TODOS: boolean }

// Tipos para los filtros visibles
type VisibleStatusType = 'CREADA' | 'AGENDADA' | 'COMPLETADA' | 'SUSPENDIDA' | 'SUSPENDIDA_TERRENO' | 'ELIMINADA'
type VisibleStatusFiltersType = Record<VisibleStatusType, boolean> & { TODOS: boolean }
type CalendarColorBy = 'laboratorista' | 'sectorComercial' | 'estado'

const UNASSIGNED_LAB_COLOR = '#757575'
const SECTOR_COLOR_MAP: Record<string, string> = {
  'Chillán y Alrededores': '#1976d2',
  'Concepción Metropolitano': '#00897b',
  'Arauco y Alrededores': '#7e57c2',
  'Los Ángeles y Alrededores': '#b7791f',
  Norte: '#c2185b',
  Centro: '#0288d1',
  Sur: '#2e7d32',
  Otro: '#607d8b'
}
const normalizeSectorComercial = (raw: unknown): string => {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const match = SECTORES_COMERCIALES.find(s => s.value === trimmed || s.label.toLowerCase() === trimmed.toLowerCase())
  return match ? match.label : trimmed
}
const LAB_COLOR_PALETTE = [
  '#1976d2',
  '#00897b',
  '#7e57c2',
  '#b7791f',
  '#c2185b',
  '#0288d1',
  '#2e7d32',
  '#d84315',
  '#5e35b1',
  '#00838f',
  '#ad1457',
  '#558b2f'
]
const STATUS_FILTER_COLORS: Record<StatusType, string> = {
  CREADA: '#9C27B0',
  ELIMINADA: '#757575',
  AGENDADA: '#4CAF50',
  SUSPENDIDA: '#ED6C02',
  SUSPENDIDA_TERRENO: '#F44336',
  COMPLETADA: '#2196F3',
  EN_REVISION: '#FF9800',
  ANULADA: '#795548',
  RECIBIDA_OK: '#8BC34A',
  CODIFICADA: '#607D8B'
}
const STATUS_SHORT_CODES: Record<StatusType, string> = {
  CREADA: 'C',
  ELIMINADA: 'E',
  AGENDADA: 'A',
  SUSPENDIDA: 'S',
  SUSPENDIDA_TERRENO: 'ST',
  COMPLETADA: '✓',
  EN_REVISION: 'R',
  ANULADA: 'X',
  RECIBIDA_OK: 'OK',
  CODIFICADA: 'CD'
}
const VISIBLE_STATUS_LEGEND: Array<{ key: VisibleStatusType; label: string; color: string }> = [
  { key: 'CREADA', label: 'Creada', color: STATUS_FILTER_COLORS.CREADA },
  { key: 'AGENDADA', label: 'Agendada', color: STATUS_FILTER_COLORS.AGENDADA },
  { key: 'COMPLETADA', label: 'Completada', color: STATUS_FILTER_COLORS.COMPLETADA },
  { key: 'SUSPENDIDA', label: 'Suspendida', color: STATUS_FILTER_COLORS.SUSPENDIDA },
  { key: 'SUSPENDIDA_TERRENO', label: 'Suspendida Terreno', color: STATUS_FILTER_COLORS.SUSPENDIDA_TERRENO },
  { key: 'ELIMINADA', label: 'Eliminada', color: STATUS_FILTER_COLORS.ELIMINADA }
]

interface HeaderInfo {
  el: HTMLElement
}

interface SelectedEvent {
  id: string
  title: string
  start: string
  end: string
  laboratoristas?: string[]
}

const Calendar = (props: CalenderProps) => {
  const calendarRef = useRef<FullCalendar>(null)
  const calendarContainerRef = useRef<HTMLDivElement | null>(null)
  const overflowTooltipRef = useRef<HTMLDivElement | null>(null)
  const listTooltipRef = useRef<HTMLDivElement | null>(null)
  const [calendarSubheaderContainer, setCalendarSubheaderContainer] = useState<HTMLDivElement | null>(null)
  const [eventMenuAnchorEl, setEventMenuAnchorEl] = useState<null | HTMLElement>(null)
  const [bulkEditMenuAnchorEl, setBulkEditMenuAnchorEl] = useState<null | HTMLElement>(null)
  const [slotMenuState, setSlotMenuState] = useState<{
    mouseX: number
    mouseY: number
    start: Date
    end: Date
    allDay: boolean
  } | null>(null)
  const [prefilledAddSlot, setPrefilledAddSlot] = useState<{ start: Date; end: Date } | null>(null)
  const [events, setEvents] = useState<EventInput[]>([])
  const [selectedEvents, setSelectedEvents] = useState<SelectedEvent[]>([])
  const [selectAll, setSelectAll] = useState(false)
  const [selectedEventForView, setSelectedEventForView] = useState<null | any>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [editEventSidebarOpen, setEditEventSidebarOpen] = useState(false)
  const [duplicateEventSidebarOpen, setDuplicateEventSidebarOpen] = useState(false)
  const [asignarLaboratoristaOpen, setAsignarLaboratoristaOpen] = useState(false)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [reprogramarModalOpen, setReprogramarModalOpen] = useState(false)
  const [openSnackbar, setOpenSnackbar] = useState(false)
  const [snackbarMessage, setSnackbarMessage] = useState('')
  const [snackbarSeverity, setSnackbarSeverity] = useState<'success' | 'error'>('success')
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [cambiarEstadoModalOpen, setCambiarEstadoModalOpen] = useState(false)
  const [selectedEventEstado, setSelectedEventEstado] = useState<string>('AGENDADA')
  const [selectedEventData, setSelectedEventData] = useState<any>(null)

  const [selectedEventDates, setSelectedEventDates] = useState<{ start: Date | null; end: Date | null }>({
    start: null,
    end: null
  })

    // Hook de permisos
  const { hasPermission, session } = usePermissions()
  
  // Verificar si el usuario solo tiene permisos de lectura
  const soloLectura =
    hasPermission(permisos.agenda.ver) &&
    !hasPermission(permisos.agenda.crear) &&
    !hasPermission(permisos.agenda.editar) &&
    !hasPermission(permisos.agenda.eliminar)

// Debug - AGREGAR ESTO
console.log('🔍 Permisos agenda:', {
  ver: hasPermission(permisos.agenda.ver),
  crear: hasPermission(permisos.agenda.crear),
  editar: hasPermission(permisos.agenda.editar),
  eliminar: hasPermission(permisos.agenda.eliminar),
  soloLectura: soloLectura
})

  const [reportsMenuAnchorEl, setReportsMenuAnchorEl] = useState<null | HTMLElement>(null)
  const [generatingAgendaDiaria, setGeneratingAgendaDiaria] = useState(false)

  const [statusFilters, setStatusFilters] = useState<StatusFiltersType>({
    TODOS: false,
    CREADA: true,
    ELIMINADA: false,
    AGENDADA: true,
    SUSPENDIDA: false,
    SUSPENDIDA_TERRENO: false,
    COMPLETADA: false,
    EN_REVISION: false,
    ANULADA: false,
    RECIBIDA_OK: false,
    CODIFICADA: false
  })

  // Filtros visibles para las pastillas
  const [visibleStatusFilters, setVisibleStatusFilters] = useState<VisibleStatusFiltersType>({
    TODOS: false,
    CREADA: true,
    AGENDADA: true,
    COMPLETADA: false,
    SUSPENDIDA: false,
    SUSPENDIDA_TERRENO: false,
    ELIMINADA: false
  })
  const [activeKpiFilter, setActiveKpiFilter] = useState<AgendaKpiFilter>(null)

  const [calendarKey, setCalendarKey] = useState<number>(0)
  const [currentView, setCurrentView] = useState<string>('listMonth')
  const [listGroupBy, setListGroupBy] = useState<AgendaListGroupBy>('fechaHora')
  const [colorBy, setColorBy] = useState<CalendarColorBy>('laboratorista')
  const labColorMapRef = useRef<Map<string, string>>(new Map())
  const shuffledLabPaletteRef = useRef<string[] | null>(null)
  const [calendarInitialDate, setCalendarInitialDate] = useState<Date>(() => {
    return props.selectedDate || (props.selectedDateRange?.start || new Date())
  })
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(() => {
    return props.selectedDate || (props.selectedDateRange?.start || new Date())
  })
  const [visibleDateRange, setVisibleDateRange] = useState<{ start: Date; end: Date } | null>(null)
  const prevViewTypeRef = useRef<string>('listMonth')
  const skipNextGotoDateRef = useRef<boolean>(false)
  const selectedDateRangeRef = useRef(props.selectedDateRange)
  selectedDateRangeRef.current = props.selectedDateRange
  const currentCalendarDateRef = useRef(currentCalendarDate)
  currentCalendarDateRef.current = currentCalendarDate
  const onDateRangeChangeRef = useRef(props.onDateRangeChange)
  onDateRangeChangeRef.current = props.onDateRangeChange
  const onDateChangeRef = useRef(props.onDateChange)
  onDateChangeRef.current = props.onDateChange

  const { enqueueSnackbar } = useSnackbar()

  const hideOverflowTooltip = useCallback(() => {
    const tooltip = overflowTooltipRef.current
    if (tooltip) {
      tooltip.style.opacity = '0'
      tooltip.style.visibility = 'hidden'
    }
    const listTooltip = listTooltipRef.current
    if (listTooltip) {
      listTooltip.style.opacity = '0'
      listTooltip.style.visibility = 'hidden'
    }
  }, [])

  const attachListTooltip = useCallback(
    (el: HTMLElement, title: string, items: string[]) => {
      if (!items.length) return
      el.style.setProperty('pointer-events', 'auto', 'important')

      el.addEventListener('mouseenter', () => {
        let tooltip = listTooltipRef.current
        if (!tooltip) {
          tooltip = document.createElement('div')
          tooltip.style.cssText = `
            position: fixed;
            background: rgba(33, 33, 33, 0.95);
            color: #fff;
            padding: 10px 14px;
            border-radius: 6px;
            font-size: 0.75rem;
            z-index: 10000;
            opacity: 0;
            visibility: hidden;
            transition: opacity 0.15s ease;
            pointer-events: none;
            max-width: min(380px, calc(100vw - 24px));
            white-space: normal;
            line-height: 1.45;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
            word-wrap: break-word;
          `
          document.body.appendChild(tooltip)
          listTooltipRef.current = tooltip
        }

        tooltip.innerHTML = ''
        const titleEl = document.createElement('div')
        titleEl.style.cssText = 'font-weight: 600; margin-bottom: 6px; color: #fff;'
        titleEl.textContent = title
        tooltip.appendChild(titleEl)

        const listEl = document.createElement('ul')
        listEl.style.cssText = 'margin: 0; padding-left: 16px; list-style-type: disc;'
        items.forEach(itemText => {
          const li = document.createElement('li')
          li.style.cssText = 'margin-bottom: 2px;'
          li.textContent = itemText
          listEl.appendChild(li)
        })
        tooltip.appendChild(listEl)

        tooltip.style.visibility = 'visible'
        tooltip.style.opacity = '0'

        const rect = el.getBoundingClientRect()
        const tooltipWidth = tooltip.offsetWidth || 260
        const tooltipHeight = tooltip.offsetHeight || 80
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - tooltipWidth - 12))
        let top = rect.top - tooltipHeight - 8
        if (top < 8) {
          top = rect.bottom + 8
        }

        tooltip.style.left = `${left}px`
        tooltip.style.top = `${top}px`
        tooltip.style.opacity = '1'
      })

      el.addEventListener('mouseleave', hideOverflowTooltip)
    },
    [hideOverflowTooltip]
  )

  const attachOverflowTooltip = useCallback(
    (el: HTMLElement, text: string) => {
      if (!text) return
      el.style.setProperty('pointer-events', 'auto', 'important')

      el.addEventListener('mouseenter', () => {
        if (el.scrollWidth <= el.clientWidth + 1) return

        let tooltip = overflowTooltipRef.current
        if (!tooltip) {
          tooltip = document.createElement('div')
          tooltip.style.cssText = `
            position: fixed;
            background: rgba(33, 33, 33, 0.94);
            color: #fff;
            padding: 6px 10px;
            border-radius: 6px;
            font-size: 0.75rem;
            font-weight: 400;
            line-height: 1.4;
            z-index: 10000;
            opacity: 0;
            visibility: hidden;
            transition: opacity 0.15s ease;
            pointer-events: none;
            max-width: min(420px, calc(100vw - 24px));
            white-space: normal;
            word-break: break-word;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
          `
          document.body.appendChild(tooltip)
          overflowTooltipRef.current = tooltip
        }

        tooltip.textContent = text
        tooltip.style.visibility = 'visible'
        tooltip.style.opacity = '0'

        const rect = el.getBoundingClientRect()
        const tooltipWidth = tooltip.offsetWidth
        const tooltipHeight = tooltip.offsetHeight
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - tooltipWidth - 12))
        let top = rect.top - tooltipHeight - 8
        if (top < 8) {
          top = rect.bottom + 8
        }

        tooltip.style.left = `${left}px`
        tooltip.style.top = `${top}px`
        tooltip.style.opacity = '1'
      })

      el.addEventListener('mouseleave', hideOverflowTooltip)
    },
    [hideOverflowTooltip]
  )

  useEffect(() => {
    window.addEventListener('scroll', hideOverflowTooltip, true)
    window.addEventListener('mousedown', hideOverflowTooltip)

    return () => {
      window.removeEventListener('scroll', hideOverflowTooltip, true)
      window.removeEventListener('mousedown', hideOverflowTooltip)
      if (overflowTooltipRef.current) {
        overflowTooltipRef.current.remove()
        overflowTooltipRef.current = null
      }
      if (listTooltipRef.current) {
        listTooltipRef.current.remove()
        listTooltipRef.current = null
      }
    }
  }, [hideOverflowTooltip])


  // Helper function to format date to YYYY-MM-DD in local timezone
  const formatDateToString = (date: Date): string => {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }
  const formatCalendarDayHeaderDate = (date: Date): string => {
    const weekday = date.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')
    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    return `${weekday}, ${day}-${month}`
  }
  const formatVisitasCount = (count: number): string => `${count} ${count === 1 ? 'visita' : 'visitas'}`

  // Helper function to format time for events
  const formatEventTime = (date?: Date | null): string => {
    if (!date || isNaN(date.getTime())) return ''
    return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
  }

  // Helper function to get laboratorista display name
  const getLaboratoristaDisplayName = (asignado: any): string => {
    return asignado?.user?.name || asignado?.user?.nombre || asignado?.nombre || asignado?.name || 'Laboratorista'
  }

  // Helper function to format status for display (replace underscores with spaces)
  const formatStatusForDisplay = (status: string): string => {
    if (!status) return 'AGENDADA'
    return status.replace(/_/g, ' ')
  }

  const formatStatusBadgeLabel = (status?: string): string => {
    const labels: Record<string, string> = {
      CREADA: 'Creada',
      AGENDADA: 'Agendada',
      COMPLETADA: 'Completada',
      SUSPENDIDA: 'Suspendida',
      SUSPENDIDA_TERRENO: 'Suspendida Terreno',
      ELIMINADA: 'Eliminada',
      EN_REVISION: 'En Revisión',
      ANULADA: 'Anulada',
      RECIBIDA_OK: 'Recibida OK',
      CODIFICADA: 'Codificada'
    }
    const key = status || 'AGENDADA'
    return labels[key] || formatStatusForDisplay(key)
  }

  // Solo CREADA y AGENDADA permiten asignar laboratorista (y reprogramar)
  const isEstadoPermiteAsignacion = (status?: string): boolean => {
    const normalized = status || 'AGENDADA'
    return normalized === 'CREADA' || normalized === 'AGENDADA'
  }

  const isEventoSinHorario = (event: EventInput): boolean => {
    if (!event.start) return true
    const start = event.start instanceof Date ? event.start : new Date(event.start as string)
    if (isNaN(start.getTime())) return true
    return start.getHours() === 0 && start.getMinutes() === 0
  }

  const isVisitaAgendada = (event: EventInput): boolean => {
    return (event.extendedProps?.estado || 'AGENDADA') === 'AGENDADA'
  }

  const isVisitaPorAsignar = (event: EventInput): boolean => {
    const estado = event.extendedProps?.estado || 'AGENDADA'
    const asignados = event.extendedProps?.asignados || []
    return isEstadoPermiteAsignacion(estado) && asignados.length === 0
  }

  const isVisitaSinHorario = (event: EventInput): boolean => {
    const estado = event.extendedProps?.estado || 'AGENDADA'
    return isEstadoPermiteAsignacion(estado) && isEventoSinHorario(event)
  }

  const isVisitaSuspendida = (event: EventInput): boolean => {
    const estado = event.extendedProps?.estado || 'AGENDADA'
    return estado === 'SUSPENDIDA' || estado === 'SUSPENDIDA_TERRENO'
  }

  const getRandomLabColor = useCallback((key: string): string => {
    if (!key) return UNASSIGNED_LAB_COLOR
    const existing = labColorMapRef.current.get(key)
    if (existing) return existing
    if (!shuffledLabPaletteRef.current) {
      const paletteCopy = [...LAB_COLOR_PALETTE]
      for (let i = paletteCopy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[paletteCopy[i], paletteCopy[j]] = [paletteCopy[j], paletteCopy[i]]
      }
      shuffledLabPaletteRef.current = paletteCopy
    }
    const usedCount = labColorMapRef.current.size
    const palette = shuffledLabPaletteRef.current
    const assignedColor =
      usedCount < palette.length
        ? palette[usedCount]
        : `hsl(${Math.floor(Math.random() * 360)}, 62%, 44%)`
    labColorMapRef.current.set(key, assignedColor)
    return assignedColor
  }, [])

  const getPrimaryLabInfo = useCallback(
    (asignados: any[]) => {
      if (!asignados || asignados.length === 0) {
        return {
          hasAsignados: false,
          key: '',
          name: 'Sin asignar',
          initials: 'Sin asignar',
          displayText: 'Sin asignar',
          tooltip: 'Sin asignar',
          color: UNASSIGNED_LAB_COLOR
        }
      }
      const primerAsignado = asignados[0]
      const name = getLaboratoristaDisplayName(primerAsignado)
      const key = String(primerAsignado?.user?.id || primerAsignado?.userId || primerAsignado?.id || name)
      const initials = getInitials(name) || name
      const extra = asignados.length > 1 ? ` +${asignados.length - 1}` : ''
      return {
        hasAsignados: true,
        key,
        name: `${name}${extra}`,
        initials: `${initials}${extra}`,
        displayText: `${name}${extra}`,
        tooltip: asignados.map(getLaboratoristaDisplayName).join(', '),
        color: getRandomLabColor(key)
      }
    },
    [getRandomLabColor]
  )

  // Helper function to update date or date range after reprogramming
  const updateDateAfterReprogramming = (fechaInicio: Date, fechaFin: Date): Date => {
    if (props.selectedDateRange && props.onDateRangeChange) {
      // Si estamos en modo de rango de fechas, actualizar el rango para incluir la nueva fecha
      const currentStart = props.selectedDateRange.start
      const currentEnd = props.selectedDateRange.end

      // Expandir el rango para incluir las nuevas fechas
      const newStartDate = currentStart ?
        new Date(Math.min(fechaInicio.getTime(), currentStart.getTime())) :
        fechaInicio
      const newEndDate = currentEnd ?
        new Date(Math.max(fechaFin.getTime(), currentEnd.getTime())) :
        fechaFin

      console.log('Actualizando rango de fechas:', newStartDate, 'a', newEndDate)
      props.onDateRangeChange(newStartDate, newEndDate)

      // En modo de rango, navegar a la fecha de inicio del evento reprogramado
      return fechaInicio
    } else if (props.onDateChange) {
      // Si estamos en modo de fecha individual, actualizar la fecha
      console.log('Actualizando fecha individual:', fechaInicio)
      props.onDateChange(fechaInicio)

      // En modo individual, navegar a la nueva fecha
      return fechaInicio
    }

    return fechaInicio
  }

  const handleViewEvent = (eventId: string) => {
    const eventToView = events.find(event => String(event.id) === String(eventId))

    if (eventToView) {
      const formattedEvent = {
        id: eventToView.id,
        title: eventToView.title,
        start: eventToView.start,
        end: eventToView.end,
        backgroundColor: statusColors[eventToView.extendedProps?.estado as StatusType] || statusColors.AGENDADA,
        extendedProps: {
          estado: eventToView.extendedProps?.estado || 'AGENDADA',
          tipoVisita: eventToView.extendedProps?.tipoVisita,
          esRecurrente: eventToView.extendedProps?.esRecurrente || false,
          cliente: eventToView.extendedProps?.cliente?.nombreCliente || eventToView.title,
          obra: eventToView.extendedProps?.obra,
          solicitud: eventToView.extendedProps?.solicitud,
          sectorComercial: eventToView.extendedProps?.sectorComercial,
          region: eventToView.extendedProps?.region,
          comuna: eventToView.extendedProps?.comuna,
          sector: eventToView.extendedProps?.sector,
          direccion: eventToView.extendedProps?.direccion,
          referencia: eventToView.extendedProps?.referencia,
          georreferencia: eventToView.extendedProps?.georreferencia,
          servicios: eventToView.extendedProps?.servicios || [],
          asignados: eventToView.extendedProps?.asignados || [],
          equipos: eventToView.extendedProps?.equipos || [],
          observaciones: eventToView.extendedProps?.observaciones,
          contactos: eventToView.extendedProps?.contactos || []
        }
      }

      setSelectedEventForView(formattedEvent)
      setPreviewOpen(true)
    }
  }

  const handleClosePreview = () => {
    setPreviewOpen(false)
    setSelectedEventForView(null)
  }

  const handleEditEventSidebarToggle = async (wasSaved: boolean = false) => {
    setEditEventSidebarOpen(!editEventSidebarOpen)

    // Solo actualizar si el sidebar se está cerrando Y se guardó el evento
    if (editEventSidebarOpen && wasSaved) {
      // Recargar eventos y forzar re-renderización completa
      await fetchEvents()

      // Esperar un momento para asegurar que el estado se haya actualizado
      await new Promise(resolve => setTimeout(resolve, 100))

      // Forzar re-renderización completa del calendario
      setCalendarKey(prev => prev + 1)

      // Esperar a que el calendario se re-renderice y luego restaurar la vista si es necesario
      setTimeout(() => {
        if (calendarRef.current && currentView !== 'listMonth') {
          const calendarApi = calendarRef.current.getApi()
          if (calendarApi.view.type !== currentView) {
            calendarApi.changeView(currentView)
          }
        }
      }, 200)
    }
  }

  const handleDuplicateEventSidebarToggle = async () => {
    setDuplicateEventSidebarOpen(!duplicateEventSidebarOpen)

    if (duplicateEventSidebarOpen) {
      // Recargar eventos y forzar re-renderización completa
      await fetchEvents()

      // Esperar un momento para asegurar que el estado se haya actualizado
      await new Promise(resolve => setTimeout(resolve, 100))

      // Forzar re-renderización completa del calendario
      setCalendarKey(prev => prev + 1)

      // Esperar a que el calendario se re-renderice y luego restaurar la vista si es necesario
      setTimeout(() => {
        if (calendarRef.current && currentView !== 'listMonth') {
          const calendarApi = calendarRef.current.getApi()
          if (calendarApi.view.type !== currentView) {
            calendarApi.changeView(currentView)
          }
        }
      }, 200)
    }
  }

  const handleAddEventSidebarToggleInternal = () => {
    setPrefilledAddSlot(null)
    props.handleAddEventSidebarToggle()
  }
  const handleSlotMenuClose = () => {
    setSlotMenuState(null)
  }
  const handleCreateVisitaFromSlot = () => {
    if (!slotMenuState) return
    setPrefilledAddSlot({ start: slotMenuState.start, end: slotMenuState.end })
    setSlotMenuState(null)
    if (!props.addEventSidebarOpen) {
      props.handleAddEventSidebarToggle()
    }
  }
  const openAddEventForDay = (date: Date) => {
    if (soloLectura) return
    const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
    const dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
    setSlotMenuState(null)
    setPrefilledAddSlot({ start: dayStart, end: dayEnd })
    if (!props.addEventSidebarOpen) {
      props.handleAddEventSidebarToggle()
    }
  }
  const openAddEventForDayRef = useRef(openAddEventForDay)
  openAddEventForDayRef.current = openAddEventForDay

  const handleEventMenuClose = () => {
    setEventMenuAnchorEl(null)
  }

  // Función para abrir el menú de opciones desde las vistas de semana/día
  const openEventMenu = useCallback((eventId: string, anchorEl?: HTMLElement | null) => {
    setSelectedEventId(eventId)
    const targetEvent = events.find(event => String(event.id) === String(eventId))
    setSelectedEventEstado(targetEvent?.extendedProps?.estado || 'AGENDADA')

    // Buscar el botón que fue clickeado
    const menuButton =
      anchorEl || (document.querySelector(`[data-event-id="${eventId}"] .event-menu-button`) as HTMLElement | null)
    if (menuButton) {
      setEventMenuAnchorEl(menuButton)
    } else {
      // Fallback: crear un elemento temporal posicionado en el centro si no se encuentra el botón
      const tempElement = document.createElement('div')
      tempElement.style.position = 'fixed'
      tempElement.style.left = '50%'
      tempElement.style.top = '50%'
      tempElement.style.transform = 'translate(-50%, -50%)'
      tempElement.style.width = '1px'
      tempElement.style.height = '1px'
      document.body.appendChild(tempElement)

      setEventMenuAnchorEl(tempElement)

      // Limpiar el elemento temporal después de que se abra el menú
      setTimeout(() => {
        if (document.body.contains(tempElement)) {
          document.body.removeChild(tempElement)
        }
      }, 100)
    }
  }, [events])

  const handleDuplicarEvento = async () => {
    if (!selectedEventId) return

    // Para duplicación, solo necesitamos pasar el ID del evento
    // El DuplicateEventSidebar se encargará de cargar los datos desde el backend
    setSelectedEventForView({ id: selectedEventId })
    setDuplicateEventSidebarOpen(true)
  }

  const handleEliminarEvento = async () => {
    if (!selectedEventId) return

    try {
      const response = await fetch(`/api/agenda/${selectedEventId}/eliminar`, {
        method: 'DELETE'
      })

      if (!response.ok) throw new Error('Error al eliminar el evento')

      // Recargar eventos y forzar re-renderización completa
      await fetchEvents()
      setCalendarKey(prev => prev + 1)

      setSnackbarMessage('¡Evento eliminado exitosamente!')
      setSnackbarSeverity('success')
      setOpenSnackbar(true)
      setDeleteDialogOpen(false)
    } catch (error) {
      console.error('Error:', error)
      setSnackbarMessage('Error al eliminar el evento')
      setSnackbarSeverity('error')
      setOpenSnackbar(true)
    }
  }

  const handleCambiarEstado = async (nuevoEstado: string, observacionEliminada?: string, motivoSuspension?: string, observacionSuspendida?: string, observacionAgendada?: string, observacionAnuladaGeneral?: string) => {
    if (!selectedEventId) return

    try {
      const requestBody: {
        estado: string;
        observacionEliminada?: string;
        motivoSuspension?: string;
        observacionSuspendida?: string;
        observacionAgendada?: string;
        observacionAnuladaGeneral?: string;
      } = { estado: nuevoEstado }

      if (nuevoEstado === 'ELIMINADA' && observacionEliminada) {
        requestBody.observacionEliminada = observacionEliminada
      }

      if (nuevoEstado === 'SUSPENDIDA') {
        if (motivoSuspension) {
          requestBody.motivoSuspension = motivoSuspension
        }
        if (motivoSuspension === 'OTRO' && observacionSuspendida) {
          requestBody.observacionSuspendida = observacionSuspendida
        }
        if (observacionAnuladaGeneral) {
          requestBody.observacionAnuladaGeneral = observacionAnuladaGeneral
        }
      }

      if (nuevoEstado === 'AGENDADA' && observacionAgendada) {
        requestBody.observacionAgendada = observacionAgendada
      }

      const response = await fetch(`/api/agenda/${selectedEventId}/cambiar-estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Error al cambiar el estado del evento')
      }

      // Esperar a que fetchEvents complete 
      await fetchEvents()

      // Preservar la vista actual y forzar la actualización visual del calendario
      const preservedView = currentView
      setCalendarKey(prev => prev + 1)

      // Pequeña pausa adicional para asegurar que la vista se actualice
      await new Promise(resolve => setTimeout(resolve, 300))

      // Restaurar la vista si no es listMonth
      if (calendarRef.current && preservedView !== 'listMonth') {
        const calendarApi = calendarRef.current.getApi()
        if (calendarApi.view.type !== preservedView) {
          calendarApi.changeView(preservedView)
        }
      }

      setSnackbarMessage('¡Estado actualizado exitosamente!')
      setSnackbarSeverity('success')
      setOpenSnackbar(true)
    } catch (error) {
      console.error('Error:', error)
      setSnackbarMessage(error instanceof Error ? error.message : 'Error al cambiar el estado del evento')
      setSnackbarSeverity('error')
      setOpenSnackbar(true)
      throw error
    }
  }

  const handleMenuAction = async (action: string) => {
    switch (action) {
      case 'editar': {
        const eventToEdit = events.find(event => String(event.id) === String(selectedEventId))
        if (eventToEdit) {
          const estadoEdit = eventToEdit.extendedProps?.estado || 'AGENDADA'
          if (!canEditAgendaVisita(estadoEdit)) {
            setSnackbarMessage(getAgendaNoEditableMessage(estadoEdit))
            setSnackbarSeverity('error')
            setOpenSnackbar(true)
            handleEventMenuClose()
            return
          }
          setSelectedEventForView(eventToEdit)
          setEditEventSidebarOpen(true)
        }
        break
      }
      case 'asignarLaboratorista': {
        const eventToAssign = events.find(event => String(event.id) === String(selectedEventId))
        const estadoAssign = eventToAssign?.extendedProps?.estado || 'AGENDADA'
        if (!isEstadoPermiteAsignacion(estadoAssign)) {
          setSnackbarMessage(
            `No se puede asignar laboratorista a un evento con estado ${formatStatusForDisplay(estadoAssign)}. Solo está habilitado para eventos en estado Creada o Agendada`
          )
          setSnackbarSeverity('error')
          setOpenSnackbar(true)
          handleEventMenuClose()
          return
        }
        // Esta acción abre el modal de asignar laboratorista
        setAsignarLaboratoristaOpen(true)
        break
      }
      case 'reprogramar':
        const eventToReprogramar = events.find(event => String(event.id) === String(selectedEventId))

        if (eventToReprogramar) {
          // Verificar si el evento se puede reprogramar (solo CREADA o AGENDADA)
          const estado = eventToReprogramar.extendedProps?.estado || 'AGENDADA'
          if (estado !== 'CREADA' && estado !== 'AGENDADA') {
            setSnackbarMessage(`No se puede reprogramar un evento con estado ${estado}. Solo se pueden reprogramar eventos con estado CREADA o AGENDADA`)
            setSnackbarSeverity('error')
            setOpenSnackbar(true)
            return
          }

          setSelectedEventDates({
            start: new Date(eventToReprogramar.start as string),
            end: new Date(eventToReprogramar.end as string)
          })
          setReprogramarModalOpen(true)
        }

        break
      case 'cambiarEstado':
        const eventToChangeStatus = events.find(event => String(event.id) === String(selectedEventId))

        if (eventToChangeStatus) {
          setSelectedEventEstado(eventToChangeStatus.extendedProps?.estado || 'AGENDADA')
          setSelectedEventData(eventToChangeStatus)
          setCambiarEstadoModalOpen(true)
        }

        break
      case 'duplicar':
        await handleDuplicarEvento()
        break
      case 'eliminar':
        setDeleteDialogOpen(true)
        break
    }

    handleEventMenuClose()
  }

  const handleFilterStatus = (filters: StatusFiltersType) => {
    setStatusFilters(filters)
  }

  const handleVisibleFilterStatus = (filters: VisibleStatusFiltersType) => {
    setActiveKpiFilter(null)
    setVisibleStatusFilters(filters)

    // Mapear los filtros visibles a los filtros completos
    const newStatusFilters: StatusFiltersType = {
      TODOS: filters.TODOS,
      CREADA: filters.CREADA,
      ELIMINADA: filters.ELIMINADA,
      AGENDADA: filters.AGENDADA,
      SUSPENDIDA: filters.SUSPENDIDA,
      SUSPENDIDA_TERRENO: filters.SUSPENDIDA_TERRENO,
      COMPLETADA: filters.COMPLETADA,
      EN_REVISION: false, // Estados no visibles se mantienen en false
      ANULADA: false,
      RECIBIDA_OK: false,
      CODIFICADA: false
    }

    setStatusFilters(newStatusFilters)

    // Usar la fecha actual del calendario en lugar de la fecha inicial
    const targetDate = calendarRef.current ?
      calendarRef.current.getApi().getDate() :
      (props.selectedDate || (props.selectedDateRange?.start || new Date()))

    setCalendarInitialDate(targetDate)
    setCurrentCalendarDate(targetDate)

    // Forzar actualización del calendario cuando cambien los filtros de estado
    setTimeout(() => {
      setCalendarKey(prev => prev + 1)
    }, 50)
  }

  const handleToggleKpiFilter = (filter: Exclude<AgendaKpiFilter, null>) => {
    const preservedView = currentView
    const targetDate = calendarRef.current
      ? calendarRef.current.getApi().getDate()
      : (props.selectedDate || props.selectedDateRange?.start || new Date())
    setActiveKpiFilter(prev => (prev === filter ? null : filter))
    setCalendarInitialDate(targetDate)
    setCurrentCalendarDate(targetDate)
    setTimeout(() => {
      setCalendarKey(prev => prev + 1)
      setTimeout(() => {
        if (calendarRef.current && preservedView !== 'listMonth') {
          const calendarApi = calendarRef.current.getApi()
          if (calendarApi.view.type !== preservedView) {
            calendarApi.changeView(preservedView)
          }
        }
      }, 100)
    }, 50)
  }

  // Aplicar filtros base (fecha y sidebar) antes de los filtros de estado/KPI
  const baseFilteredEvents = useMemo<EventInput[]>(() => {
    let filtered = [...events]

    // Filtrar por fecha solo si tenemos un rango específico o si estamos en vista de día/lista
    if (props.selectedDateRange && props.selectedDateRange.start && props.selectedDateRange.end) {
      const rangeStart = new Date(props.selectedDateRange.start)
      rangeStart.setHours(0, 0, 0, 0)

      const rangeEnd = new Date(props.selectedDateRange.end)
      rangeEnd.setHours(23, 59, 59, 999)

      filtered = filtered.filter(event => {
        const eventStart = event.start instanceof Date ? event.start : new Date(event.start as string)
        return eventStart >= rangeStart && eventStart <= rangeEnd
      })
    } else if (props.selectedDate && (currentView === 'timeGridDay' || currentView === 'listMonth')) {
      // Solo filtrar por día específico en vista diaria o de lista
      const selectedDateStart = new Date(props.selectedDate)
      selectedDateStart.setHours(0, 0, 0, 0)

      const selectedDateEnd = new Date(props.selectedDate)
      selectedDateEnd.setHours(23, 59, 59, 999)

      filtered = filtered.filter(event => {
        const eventStart = event.start instanceof Date ? event.start : new Date(event.start as string)
        return eventStart >= selectedDateStart && eventStart <= selectedDateEnd
      })
    }
    // En vista semanal o mensual, no aplicamos filtro de fecha aquí porque 
    // el backend ya devuelve el rango correcto

    // Filtrar por clientes
    if (props.filters.clientes.length > 0) {
      const clienteIds = props.filters.clientes.map(c => c.clienteId)
      filtered = filtered.filter(event => {
        const eventClienteId = event.extendedProps?.clienteId
        return eventClienteId && clienteIds.includes(eventClienteId)
      })
    }

    // Filtrar por tipo de evento
    if (props.filters.tiposEvento.length > 0) {
      const tipoSeleccionado = props.filters.tiposEvento[0]
      filtered = filtered.filter(event => {
        const eventTipo = event.extendedProps?.esRecurrente ? 'Recurrente' : 'Evento'
        return eventTipo === tipoSeleccionado
      })
    }

    // Filtrar por obras
    if (props.filters.obras.length > 0) {
      const obraIds = props.filters.obras.map(obra => obra.obraId)
      filtered = filtered.filter(event => {
        const eventObraId = event.extendedProps?.obraId
        return eventObraId && obraIds.includes(eventObraId)
      })
    }

    // Filtrar por laboratoristas (incluye opción "Sin Asignar")
    if (props.filters.laboratoristas.length > 0) {
      const incluirSinAsignar = props.filters.laboratoristas.some(lab => lab.id === SIN_ASIGNAR_LABORATORISTA_ID)
      const laboratoristaIds = props.filters.laboratoristas
        .filter(lab => lab.id !== SIN_ASIGNAR_LABORATORISTA_ID)
        .map(lab => lab.id)
      filtered = filtered.filter(event => {
        const eventAsignados = event.extendedProps?.asignados || []
        if (incluirSinAsignar && eventAsignados.length === 0) return true
        return eventAsignados.some((asignado: any) => {
          // Los asignados vienen con estructura { user: { id: string } }
          const asignadoId = asignado.user?.id || asignado.id || asignado
          // Convertir ambos a string para comparación consistente
          return laboratoristaIds.includes(String(asignadoId))
        })
      })
    }

    // Filtrar por sectores comerciales
    if (props.filters.sectoresComerciales.length > 0) {
      filtered = filtered.filter(event => {
        const eventSector = event.extendedProps?.sectorComercial
        return eventSector && props.filters.sectoresComerciales.includes(eventSector)
      })
    }

    // Filtrar por regiones
    if (props.filters.regiones.length > 0) {
      filtered = filtered.filter(event => {
        const eventRegion = event.extendedProps?.region
        return eventRegion && props.filters.regiones.includes(eventRegion)
      })
    }

    // Filtrar por comunas
    if (props.filters.comunas.length > 0) {
      filtered = filtered.filter(event => {
        const eventComuna = event.extendedProps?.comuna
        return eventComuna && props.filters.comunas.includes(eventComuna)
      })
    }

    // Filtrar por servicios de terreno (al menos uno de los seleccionados)
    if (props.filters.serviciosTerreno?.length > 0) {
      const skus = new Set(props.filters.serviciosTerreno.map(s => String(s.sku).trim()))
      filtered = filtered.filter(event => {
        const eventServicios = event.extendedProps?.servicios || []
        return eventServicios.some((s: any) => s?.codigo && skus.has(String(s.codigo).trim()))
      })
    }

    return filtered
  }, [props.selectedDate, props.selectedDateRange, currentView, props.filters, events])

  const summaryStats = useMemo<AgendaSummaryStats>(() => {
    let visitasAgendadas = 0
    let visitasPorAsignar = 0
    let sinHorario = 0
    let suspendidas = 0
    const labMap = new Map<string, AgendaLabResumen>()
    const diasConAgendadas = new Set<string>()

    baseFilteredEvents.forEach(event => {
      const estado = event.extendedProps?.estado || 'AGENDADA'
      const asignados = event.extendedProps?.asignados || []
      if (isVisitaAgendada(event)) {
        visitasAgendadas++
        if (event.start) {
          const startDate = event.start instanceof Date ? event.start : new Date(event.start as string)
          if (!isNaN(startDate.getTime())) {
            diasConAgendadas.add(formatDateToString(startDate))
          }
        }
      }
      if (isVisitaPorAsignar(event)) {
        visitasPorAsignar++
      }
      if (isVisitaSinHorario(event)) {
        sinHorario++
      }
      if (isVisitaSuspendida(event)) {
        suspendidas++
      }
      if (estado !== 'ELIMINADA' && estado !== 'SUSPENDIDA' && estado !== 'SUSPENDIDA_TERRENO' && estado !== 'ANULADA') {
        asignados.forEach((asignado: any) => {
          const id = String(asignado.user?.id || asignado.userId || asignado.id || asignado)
          const name = asignado.user?.name || asignado.user?.nombre || asignado.nombre || asignado.name || 'Laboratorista'
          const existing = labMap.get(id)
          if (existing) {
            existing.count += 1
          } else {
            labMap.set(id, { id, name, count: 1 })
          }
        })
      }
    })

    const laboratoristasDetalle = Array.from(labMap.values()).sort((a, b) => b.count - a.count)
    const labAsignados = laboratoristasDetalle.length
    let diasPeriodo = 1
    if (props.selectedDateRange?.start && props.selectedDateRange?.end) {
      const start = new Date(props.selectedDateRange.start)
      const end = new Date(props.selectedDateRange.end)
      start.setHours(0, 0, 0, 0)
      end.setHours(0, 0, 0, 0)
      const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
      diasPeriodo = Math.max(1, diffDays)
    } else if (props.selectedDate && currentView === 'timeGridDay') {
      diasPeriodo = 1
    } else {
      diasPeriodo = Math.max(1, diasConAgendadas.size)
    }
    const visitasPorLabPorDia = labAsignados > 0 ? visitasAgendadas / labAsignados / diasPeriodo : 0

    return {
      visitasAgendadas,
      visitasPorAsignar,
      sinHorario,
      suspendidas,
      labAsignados,
      visitasPorLabPorDia,
      laboratoristasDetalle
    }
  }, [baseFilteredEvents, props.selectedDateRange, props.selectedDate, currentView])

  // Aplicar filtros de KPI o de estado sobre baseFilteredEvents
  const filteredEvents = useMemo<EventInput[]>(() => {
    if (activeKpiFilter !== null) {
      return baseFilteredEvents.filter(event => {
        switch (activeKpiFilter) {
          case 'AGENDADAS':
            return isVisitaAgendada(event)
          case 'POR_ASIGNAR':
            return isVisitaPorAsignar(event)
          case 'SIN_HORARIO':
            return isVisitaSinHorario(event)
          case 'SUSPENDIDAS':
            return isVisitaSuspendida(event)
          default:
            return true
        }
      })
    }

    if (statusFilters.TODOS) {
      return baseFilteredEvents
    }

    const { TODOS, ...otherFilters } = statusFilters
    const algunFiltroActivo = Object.values(otherFilters).some(value => value)

    return baseFilteredEvents.filter(event => {
      const eventStatus = event.extendedProps?.estado || 'AGENDADA'
      if (!algunFiltroActivo) {
        return eventStatus !== 'ELIMINADA'
      }
      return statusFilters[eventStatus as StatusType]
    })
  }, [baseFilteredEvents, statusFilters, activeKpiFilter])

  const calendarEvents = useMemo<EventInput[]>(() => {
    if (currentView === 'listMonth') return []
    return filteredEvents.map(event => {
      const sinHorario = isEventoSinHorario(event)
      if (!sinHorario) {
        return {
          ...event,
          allDay: false,
          extendedProps: {
            ...event.extendedProps,
            sinHorario: false,
            colorBy
          }
        }
      }
      const startDate = event.start instanceof Date ? event.start : new Date(event.start as string)
      const dateStr = !isNaN(startDate.getTime()) ? formatDateToString(startDate) : (event.start as string)
      return {
        ...event,
        start: dateStr,
        end: undefined,
        allDay: true,
        extendedProps: {
          ...event.extendedProps,
          sinHorario: true,
          originalStart: event.start,
          originalEnd: event.end,
          colorBy
        }
      }
    })
  }, [currentView, filteredEvents, colorBy])

  const visibleCalendarEvents = useMemo<EventInput[]>(() => {
    if (!visibleDateRange) return filteredEvents
    const startKey = formatDateToString(visibleDateRange.start)
    const endKey = formatDateToString(visibleDateRange.end)
    return filteredEvents.filter(event => {
      if (!event.start) return false
      const startDate = event.start instanceof Date ? event.start : new Date(event.start as string)
      if (isNaN(startDate.getTime())) return false
      const dateKey = formatDateToString(startDate)
      return dateKey >= startKey && dateKey < endKey
    })
  }, [filteredEvents, visibleDateRange])

  const calendarLabLegend = useMemo(() => {
    const sourceEvents = visibleCalendarEvents.length > 0 ? visibleCalendarEvents : filteredEvents
    const labsMap = new Map<string, { key: string; name: string; color: string }>()
    let hasUnassigned = false
    sourceEvents.forEach(event => {
      const asignados: any[] = event.extendedProps?.asignados || []
      if (asignados.length === 0) {
        hasUnassigned = true
        return
      }
      const primerAsignado = asignados[0]
      const name = getLaboratoristaDisplayName(primerAsignado)
      const key = String(primerAsignado?.user?.id || primerAsignado?.userId || primerAsignado?.id || name)
      if (!labsMap.has(key)) {
        labsMap.set(key, { key, name, color: getRandomLabColor(key) })
      }
    })
    return {
      labs: Array.from(labsMap.values()).sort((a, b) => a.name.localeCompare(b.name, 'es')),
      hasUnassigned
    }
  }, [visibleCalendarEvents, filteredEvents, getRandomLabColor])

  const getSectorColor = useCallback(
    (sectorLabel: string): string => {
      if (!sectorLabel) return UNASSIGNED_LAB_COLOR
      return SECTOR_COLOR_MAP[sectorLabel] || getRandomLabColor(`sector:${sectorLabel}`)
    },
    [getRandomLabColor]
  )

  const calendarSectorLegend = useMemo(() => {
    const sourceEvents = visibleCalendarEvents.length > 0 ? visibleCalendarEvents : filteredEvents
    const sectorOrder = new Map<string, number>(SECTORES_COMERCIALES.map((s, idx) => [s.label, idx]))
    const sectorsMap = new Map<string, { label: string; color: string }>()
    let hasSinSector = false
    sourceEvents.forEach(event => {
      const label = normalizeSectorComercial(event.extendedProps?.sectorComercial)
      if (!label) {
        hasSinSector = true
        return
      }
      if (!sectorsMap.has(label)) {
        sectorsMap.set(label, { label, color: getSectorColor(label) })
      }
    })
    const sectors = Array.from(sectorsMap.values()).sort((a, b) => {
      const idxA = sectorOrder.get(a.label)
      const idxB = sectorOrder.get(b.label)
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB
      if (idxA !== undefined) return -1
      if (idxB !== undefined) return 1
      return a.label.localeCompare(b.label, 'es')
    })
    return { sectors, hasSinSector }
  }, [visibleCalendarEvents, filteredEvents, getSectorColor])

  const visitCountsByDate = useMemo<Map<string, number>>(() => {
    const counts = new Map<string, number>()
    filteredEvents.forEach(event => {
      if (!event.start) return
      const startDate = event.start instanceof Date ? event.start : new Date(event.start as string)
      if (isNaN(startDate.getTime())) return
      const dateKey = formatDateToString(startDate)
      counts.set(dateKey, (counts.get(dateKey) || 0) + 1)
    })
    return counts
  }, [filteredEvents])

  const visibleViewVisitsCount = useMemo<number>(() => {
    if (!visibleDateRange) return filteredEvents.length
    const startKey = formatDateToString(visibleDateRange.start)
    const endKey = formatDateToString(visibleDateRange.end)
    let total = 0
    visitCountsByDate.forEach((count, dateKey) => {
      if (dateKey >= startKey && dateKey < endKey) {
        total += count
      }
    })
    return total
  }, [filteredEvents.length, visitCountsByDate, visibleDateRange])

  // Limpiar eventos seleccionados cuando cambian las fechas, filtros o eventos
  useEffect(() => {
    if (props.selectedDate || (props.selectedDateRange && props.selectedDateRange.start && props.selectedDateRange.end)) {
      setSelectedEvents([])
      setSelectAll(false)
    }
  }, [props.selectedDate, props.selectedDateRange, props.filters, events, statusFilters, activeKpiFilter])

  // Eliminar el encabezado de columnas de la vista Lista cuando no hay eventos visibles
  useEffect(() => {
    if (filteredEvents.length === 0 || currentView !== 'listMonth') {
      document.querySelectorAll('.fc-agenda-list-header').forEach(el => el.remove())
    }
  }, [filteredEvents.length, currentView])

  // COMENTADO: Este useEffect causaba conflictos con las actualizaciones manuales
  // Solo forzar actualización del calendario cuando cambien los filtros de estado
  // (no cuando cambien solo los eventos por filtros de fecha/cliente)
  // useEffect(() => {
  //   const preservedView = currentView
  //   setCalendarKey(prev => prev + 1)
  //   // Preservar la vista actual después de recrear el calendario
  //   setTimeout(() => {
  //     if (calendarRef.current && preservedView !== 'listMonth') {
  //       const calendarApi = calendarRef.current.getApi()
  //       if (calendarApi.view.type !== preservedView) {
  //         calendarApi.changeView(preservedView)
  //       }
  //     }
  //   }, 100)
  // }, [statusFilters]) // Solo cuando cambien los filtros de estado

  // Navegar el calendario cuando cambie la fecha seleccionada o el inicio del rango
  useEffect(() => {
    if (skipNextGotoDateRef.current) {
      skipNextGotoDateRef.current = false
      return
    }
    const targetDate = props.selectedDate || props.selectedDateRange?.start
    if (targetDate && calendarRef.current) {
      const calendarApi = calendarRef.current.getApi()
      calendarApi.gotoDate(targetDate)
      // Limpiar eventos seleccionados cuando cambia la fecha
      setSelectedEvents([])
      setSelectAll(false)
    }
  }, [props.selectedDate, props.selectedDateRange?.start])

  // Actualizar la fecha inicial del calendario cuando cambien las fechas seleccionadas
  useEffect(() => {
    const targetDate = props.selectedDate || (props.selectedDateRange?.start || new Date())
    setCalendarInitialDate(targetDate)
    setCurrentCalendarDate(targetDate)
  }, [props.selectedDate, props.selectedDateRange?.start])

  const selectedEventIds = useMemo(() => new Set(selectedEvents.map(e => String(e.id))), [selectedEvents])

  const buildSelectedEvent = useCallback(
    (event: EventInput): SelectedEvent => ({
      id: String(event.id),
      title: String(event.title || ''),
      start: event.start as string,
      end: event.end as string,
      laboratoristas: event.extendedProps?.asignados || []
    }),
    []
  )

  const handleSelectAll = () => {
    const allSelected =
      filteredEvents.length > 0 && filteredEvents.every(event => selectedEventIds.has(String(event.id)))
    if (allSelected) {
      setSelectedEvents([])
    } else {
      setSelectedEvents(filteredEvents.map(buildSelectedEvent))
    }
  }

  const handleSelectEvent = useCallback(
    (eventId: string) => {
      const normalizedId = String(eventId)
      setSelectedEvents(prevSelection => {
        const isSelected = prevSelection.some(e => String(e.id) === normalizedId)
        if (isSelected) {
          return prevSelection.filter(e => String(e.id) !== normalizedId)
        }
        const event = events.find(e => String(e.id) === normalizedId)
        if (!event) return prevSelection
        return [...prevSelection, buildSelectedEvent(event)]
      })
    },
    [events, buildSelectedEvent]
  )

  const handleToggleGroupSelection = useCallback(
    (eventIds: string[], selectAllInGroup: boolean) => {
      const idSet = new Set(eventIds.map(String))
      setSelectedEvents(prevSelection => {
        if (!selectAllInGroup) {
          return prevSelection.filter(e => !idSet.has(String(e.id)))
        }
        const existingIds = new Set(prevSelection.map(e => String(e.id)))
        const toAdd = filteredEvents
          .filter(e => idSet.has(String(e.id)) && !existingIds.has(String(e.id)))
          .map(buildSelectedEvent)
        return [...prevSelection, ...toAdd]
      })
    },
    [filteredEvents, buildSelectedEvent]
  )

  // Hacer la función accesible globalmente para FullCalendar
  // Hacer las funciones accesibles para los checkboxes y botones del calendario
  useEffect(() => {
    (window as any).toggleEventSelection = (eventId: string) => {
      handleSelectEvent(eventId)
    }

    (window as any).openEventMenu = (eventId: string) => {
      openEventMenu(eventId)
    }

    return () => {
      delete (window as any).toggleEventSelection
      delete (window as any).openEventMenu
    }
  }, [handleSelectEvent, openEventMenu])

  // Sincronizar el estado de "Seleccionar todo" según los eventos visibles seleccionados
  useEffect(() => {
    const allSelected =
      filteredEvents.length > 0 && filteredEvents.every(event => selectedEventIds.has(String(event.id)))
    setSelectAll(allSelected)
  }, [filteredEvents, selectedEventIds])

  // Recalcular dimensiones de FullCalendar al salir de Vista Lista
  useEffect(() => {
    if (currentView !== 'listMonth') {
      requestAnimationFrame(() => {
        calendarRef.current?.getApi().updateSize()
      })
    }
  }, [currentView])

  useEffect(() => {
    const root = calendarContainerRef.current
    if (!root) {
      setCalendarSubheaderContainer(null)
      return
    }
    const fcEl = root.querySelector('.fc')
    if (!fcEl) {
      setCalendarSubheaderContainer(null)
      return
    }
    fcEl.querySelectorAll(':scope > .fc-agenda-subheader-slot').forEach(el => el.remove())
    const slot = document.createElement('div')
    slot.className = 'fc-agenda-subheader-slot'
    fcEl.appendChild(slot)
    setCalendarSubheaderContainer(slot)
    return () => {
      if (slot.parentNode) {
        slot.parentNode.removeChild(slot)
      }
      setCalendarSubheaderContainer(null)
    }
  }, [calendarKey])

  const handleEditSelected = (event: React.MouseEvent<HTMLElement>) => {
    if (selectedEvents.length === 0) return
    setBulkEditMenuAnchorEl(event.currentTarget)
  }

  const handleBulkMenuAction = (action: string) => {
    setSelectedEventId(null)

    switch (action) {
      case 'reprogramar':
        setReprogramarModalOpen(true)
        break
      case 'asignarLaboratorista':
        setAsignarLaboratoristaOpen(true)
        break
      case 'cambiarEstado':
        // Para edición masiva, no pasamos datos específicos del evento
        setSelectedEventData(null)
        setCambiarEstadoModalOpen(true)
        break
      case 'eliminar':
        setDeleteDialogOpen(true)
        break
    }

    setBulkEditMenuAnchorEl(null)
  }

  const handleBulkReprogramar = async (fechaInicio: Date, fechaFin: Date, soloCambiarHora: boolean = false) => {
    try {
      console.log('Reprogramando eventos masivamente:', { fechaInicio, fechaFin, soloCambiarHora })

      // Verificar que todos los eventos seleccionados se puedan reprogramar (solo CREADA o AGENDADA)
      const eventosNoReprogramables = selectedEvents.filter(selectedEvent => {
        const evento = events.find(e => String(e.id) === String(selectedEvent.id))
        const estado = evento?.extendedProps?.estado || 'AGENDADA'
        return estado !== 'CREADA' && estado !== 'AGENDADA'
      })

      if (eventosNoReprogramables.length > 0) {
        const estadosNoPermitidos = eventosNoReprogramables.map(selectedEvent => {
          const evento = events.find(e => String(e.id) === String(selectedEvent.id))
          return evento?.extendedProps?.estado || 'AGENDADA'
        }).filter((value, index, self) => self.indexOf(value) === index) // Obtener estados únicos

        setSnackbarMessage(`No se pueden reprogramar eventos con estado ${estadosNoPermitidos.join(', ')}. Solo se pueden reprogramar eventos con estado CREADA o AGENDADA`)
        setSnackbarSeverity('error')
        setOpenSnackbar(true)
        return
      }

      if (soloCambiarHora) {
        // Si solo se cambia la hora, usar fechas originales de cada evento pero con nueva hora
        const eventosActualizados = selectedEvents.map(selectedEvent => {
          const evento = events.find(e => String(e.id) === String(selectedEvent.id))
          if (evento) {
            const fechaOriginalInicio = new Date(evento.start as string)
            const fechaOriginalFin = new Date(evento.end as string)

            // Crear nuevas fechas con la fecha original pero hora nueva
            const nuevaFechaInicio = new Date(fechaOriginalInicio)
            nuevaFechaInicio.setHours(fechaInicio.getHours(), fechaInicio.getMinutes(), 0, 0)

            const nuevaFechaFin = new Date(fechaOriginalFin)
            nuevaFechaFin.setHours(fechaFin.getHours(), fechaFin.getMinutes(), 0, 0)

            return {
              id: parseInt(selectedEvent.id),
              fechaInicio: formatDateForBackend(nuevaFechaInicio),
              fechaFin: formatDateForBackend(nuevaFechaFin)
            }
          }
          return null
        }).filter(Boolean)

        // Hacer múltiples requests individuales para cada evento
        const responses = await Promise.all(
          eventosActualizados.map(evento =>
            fetch(`/api/agenda/${evento?.id}/reprogramar`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                fechaInicio: evento?.fechaInicio,
                fechaFin: evento?.fechaFin
              })
            })
          )
        )

        // Verificar si alguna respuesta falló
        const failedResponses = responses.filter(response => !response.ok)
        if (failedResponses.length > 0) {
          const errorData = await failedResponses[0].json()
          throw new Error(errorData.error || 'Error al cambiar la hora de algunos eventos')
        }
      } else {
        // Comportamiento original: cambiar fecha y hora para todos los eventos
        const response = await fetch(`/api/agenda/7/reprogramar`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            ids: selectedEvents.map(event => parseInt(event.id)),
            fechaInicio: formatDateForBackend(fechaInicio),
            fechaFin: formatDateForBackend(fechaFin)
          })
        })

        if (!response.ok) {
          const errorData = await response.json()
          throw new Error(errorData.error || 'Error al reprogramar los eventos')
        }
      }

      // Cerrar el modal inmediatamente después de la operación exitosa
      setReprogramarModalOpen(false)
      setSelectedEventId(null)
      setSelectedEventDates({ start: null, end: null })

      // Actualizar la fecha o rango seleccionado en el componente padre ANTES de recargar eventos
      const navigationDate = updateDateAfterReprogramming(fechaInicio, fechaFin)

      // Navegar el calendario a la fecha apropiada ANTES de recargar eventos
      if (calendarRef.current) {
        const calendarApi = calendarRef.current.getApi()
        calendarApi.gotoDate(navigationDate)
      }

      // Pequeña pausa para asegurar que la navegación se complete
      await new Promise(resolve => setTimeout(resolve, 200))

      // Recargar los eventos para mostrar los cambios
      await fetchEvents()

      // Forzar la re-renderización del calendario
      setCalendarKey(prev => prev + 1)

      // Pequeña pausa adicional para asegurar que la vista se actualice correctamente
      setTimeout(() => {
        if (calendarRef.current) {
          const calendarApi = calendarRef.current.getApi()
          // Refrescar la vista actual
          calendarApi.refetchEvents()
          // Asegurar que estamos en la fecha correcta
          calendarApi.gotoDate(navigationDate)
        }
      }, 300)

      setSnackbarMessage(soloCambiarHora ? '¡Hora de eventos cambiada exitosamente!' : '¡Eventos reprogramados exitosamente!')
      setSnackbarSeverity('success')
      setOpenSnackbar(true)
      setSelectedEvents([])
      setSelectAll(false)
    } catch (error) {
      console.error('Error:', error)
      setSnackbarMessage('Error al reprogramar los eventos')
      setSnackbarSeverity('error')
      setOpenSnackbar(true)
    }
  }

  const handleReprogramarEvento = async (fechaInicio: Date, fechaFin: Date) => {
    if (!selectedEventId) return

    try {
      console.log('Reprogramando evento individual a fecha:', fechaInicio)

      const response = await fetch(`/api/agenda/${selectedEventId}/reprogramar`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fechaInicio: formatDateForBackend(fechaInicio),
          fechaFin: formatDateForBackend(fechaFin)
        })
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Error al reprogramar el evento')
      }

      // Actualizar la fecha o rango seleccionado en el componente padre ANTES de recargar eventos
      const navigationDate = updateDateAfterReprogramming(fechaInicio, fechaFin)

      // Navegar el calendario a la fecha apropiada ANTES de recargar eventos
      if (calendarRef.current) {
        const calendarApi = calendarRef.current.getApi()
        calendarApi.gotoDate(navigationDate)
      }

      // Pequeña pausa para asegurar que la navegación se complete
      await new Promise(resolve => setTimeout(resolve, 200))

      // Recargar los eventos para mostrar los cambios
      await fetchEvents()

      // Forzar la re-renderización del calendario
      setCalendarKey(prev => prev + 1)

      // Pequeña pausa adicional para asegurar que la vista se actualice correctamente
      setTimeout(() => {
        if (calendarRef.current) {
          const calendarApi = calendarRef.current.getApi()
          // Refrescar la vista actual
          calendarApi.refetchEvents()
          // Asegurar que estamos en la fecha correcta
          calendarApi.gotoDate(navigationDate)
        }
      }, 300)

      setSnackbarMessage('¡Evento reprogramado exitosamente!')
      setSnackbarSeverity('success')
      setOpenSnackbar(true)
    } catch (error) {
      console.error('Error:', error)
      throw error
    }
  }

  const handleCloseSnackbar = () => {
    setOpenSnackbar(false)
  }

  const handleBulkAssignLaboratoristas = async (laboratoristas: string[]) => {
    try {
      const eventosNoAsignables = selectedEvents.filter(selectedEvent => {
        const evento = events.find(e => String(e.id) === String(selectedEvent.id))
        return !isEstadoPermiteAsignacion(evento?.extendedProps?.estado)
      })

      if (eventosNoAsignables.length > 0) {
        enqueueSnackbar(
          'Solo se puede asignar laboratorista a eventos en estado Creada o Agendada',
          { variant: 'error' }
        )
        return
      }

      const responses = await Promise.all(
        selectedEvents.map(event =>
          axios.post(`/api/agenda/${event.id}/asignar-laboratoristas`, {
            laboratoristas
          })
        )
      )

      // Recargar los eventos desde el backend para obtener la estructura completa y actualizada
      await fetchEvents()

      // Esperar un momento para asegurar que el estado se haya actualizado
      await new Promise(resolve => setTimeout(resolve, 100))

      // Forzar re-renderización completa del calendario para que FullCalendar 
      // use los datos actualizados del estado
      setCalendarKey(prev => prev + 1)

      // Esperar a que el calendario se re-renderice y luego restaurar la vista si es necesario
      setTimeout(() => {
        if (calendarRef.current && currentView !== 'listMonth') {
          const calendarApi = calendarRef.current.getApi()
          if (calendarApi.view.type !== currentView) {
            calendarApi.changeView(currentView)
          }
        }
      }, 200)

      setSelectedEvents([])
      setAsignarLaboratoristaOpen(false)

      enqueueSnackbar('Laboratoristas asignados correctamente a los eventos seleccionados', {
        variant: 'success'
      })
    } catch (error) {
      console.error('Error al asignar laboratoristas:', error)
      enqueueSnackbar('Error al asignar laboratoristas a los eventos', {
        variant: 'error'
      })
    }
  }

  const handleAssignLaboratoristas = async (laboratoristas: string[]) => {
    try {
      if (!selectedEventId) {
        enqueueSnackbar('No se ha seleccionado ningún evento', {
          variant: 'error'
        })
        return
      }

      const response = await axios.post(`/api/agenda/${selectedEventId}/asignar-laboratoristas`, {
        laboratoristas
      })

      // Recargar los eventos desde el backend para obtener la estructura completa y actualizada
      await fetchEvents()

      // Esperar un momento para asegurar que el estado se haya actualizado
      await new Promise(resolve => setTimeout(resolve, 100))

      // Forzar re-renderización completa del calendario para que FullCalendar 
      // use los datos actualizados del estado
      setCalendarKey(prev => prev + 1)

      // Esperar a que el calendario se re-renderice y luego restaurar la vista si es necesario
      setTimeout(() => {
        if (calendarRef.current && currentView !== 'listMonth') {
          const calendarApi = calendarRef.current.getApi()
          if (calendarApi.view.type !== currentView) {
            calendarApi.changeView(currentView)
          }
        }
      }, 200)

      setAsignarLaboratoristaOpen(false)
      setSelectedEventId(null)

      enqueueSnackbar('Laboratoristas asignados correctamente al evento', {
        variant: 'success'
      })
    } catch (error) {
      console.error('Error al asignar laboratoristas:', error)
      enqueueSnackbar('Error al asignar laboratoristas al evento', {
        variant: 'error'
      })
    }
  }

  const handleBulkCambiarEstado = async (nuevoEstado: string, observacionEliminada?: string, motivoSuspension?: string, observacionSuspendida?: string, observacionAgendada?: string, observacionAnuladaGeneral?: string) => {
    try {
      const requestBody: {
        estado: string;
        observacionEliminada?: string;
        motivoSuspension?: string;
        observacionSuspendida?: string;
        observacionAgendada?: string;
        observacionAnuladaGeneral?: string;
      } = { estado: nuevoEstado }

      if (nuevoEstado === 'ELIMINADA' && observacionEliminada) {
        requestBody.observacionEliminada = observacionEliminada
      }

      if (nuevoEstado === 'SUSPENDIDA') {
        if (motivoSuspension) {
          requestBody.motivoSuspension = motivoSuspension
        }
        if (motivoSuspension === 'OTRO' && observacionSuspendida) {
          requestBody.observacionSuspendida = observacionSuspendida
        }
        if (observacionAnuladaGeneral) {
          requestBody.observacionAnuladaGeneral = observacionAnuladaGeneral
        }
      }

      if (nuevoEstado === 'AGENDADA' && observacionAgendada) {
        requestBody.observacionAgendada = observacionAgendada
      }

      const responses = await Promise.all(
        selectedEvents.map(event =>
          fetch(`/api/agenda/${event.id}/cambiar-estado`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
          })
        )
      )

      // Verificar si alguna respuesta falló
      const failedResponses = responses.filter(response => !response.ok)
      if (failedResponses.length > 0) {
        const errorData = await failedResponses[0].json()
        throw new Error(errorData.error || 'Error al cambiar el estado de algunos eventos')
      }

      // Esperar a que fetchEvents complete y luego actualizar
      await fetchEvents()

      // Preservar la vista actual y forzar la actualización visual del calendario
      const preservedView = currentView
      setCalendarKey(prev => prev + 1)

      // Pequeña pausa adicional para asegurar que la vista se actualice
      await new Promise(resolve => setTimeout(resolve, 300))

      // Restaurar la vista si no es listMonth
      if (calendarRef.current && preservedView !== 'listMonth') {
        const calendarApi = calendarRef.current.getApi()
        if (calendarApi.view.type !== preservedView) {
          calendarApi.changeView(preservedView)
        }
      }

      setSelectedEvents([])
      setCambiarEstadoModalOpen(false)
      enqueueSnackbar('Estado actualizado correctamente para los eventos seleccionados', {
        variant: 'success'
      })
    } catch (error) {
      console.error('Error:', error)
      enqueueSnackbar(error instanceof Error ? error.message : 'Error al cambiar el estado de los eventos', {
        variant: 'error'
      })
    }
  }

  const handleBulkEliminar = async () => {
    try {
      await Promise.all(
        selectedEvents.map(event =>
          fetch(`/api/agenda/${event.id}/eliminar`, {
            method: 'DELETE'
          })
        )
      )

      // Recargar eventos y forzar re-renderización completa
      await fetchEvents()
      setCalendarKey(prev => prev + 1)

      setSelectedEvents([])
      setDeleteDialogOpen(false)
      enqueueSnackbar('Eventos eliminados correctamente', {
        variant: 'success'
      })
    } catch (error) {
      console.error('Error:', error)
      enqueueSnackbar('Error al eliminar los eventos', {
        variant: 'error'
      })
    }
  }

  const handleReportsMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setReportsMenuAnchorEl(event.currentTarget)
  }

  const handleReportsMenuClose = () => {
    setReportsMenuAnchorEl(null)
  }

  // Función para formatear los datos para Excel
  const formatDataForExcel = () => {
    return filteredEvents.map(event => {
      const eventDate = new Date(event.start as string)
      const fecha = eventDate.toLocaleDateString('es-ES', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      })

      const horaInicio = event.start ? formatEventTime(new Date(event.start as string)) : ''
      const horaFin = event.end ? formatEventTime(new Date(event.end as string)) : ''

      const cliente = event.extendedProps?.cliente?.nombreCliente || 'Sin Cliente'
      const numeroObra = event.extendedProps?.obra?.numeroObra || ''
      const obra = event.extendedProps?.obra?.nombreObra || event.extendedProps?.direccion || 'Sin ubicación'
      const sectorComercial = normalizeSectorComercial(event.extendedProps?.sectorComercial)
      const comuna = event.extendedProps?.comuna || 'Sin comuna'
      const estado = formatStatusForDisplay(event.extendedProps?.estado || 'AGENDADA')

      // Formatear laboratoristas
      const laboratoristas = event.extendedProps?.asignados || []
      const laboratoristasText = laboratoristas.map((asignado: any) => {
        const nombre = asignado.user?.name || asignado.user?.nombre || asignado.nombre || 'Sin nombre'
        return nombre
      }).join('\n')

      // Formatear servicios
      const servicios = event.extendedProps?.servicios || []
      const serviciosText = servicios.map((servicio: any) => {
        if (typeof servicio === 'string') return servicio

        const nombreServicio = servicio.servicio || servicio.nombre || servicio.tipoServicio || servicio.descripcion || 'Servicio'
        const cantidad = servicio.cantidad ? ` (Cant: ${servicio.cantidad})` : ''
        const observaciones = servicio.observaciones ? ` - ${servicio.observaciones}` : ''

        return `${nombreServicio}${cantidad}${observaciones}`
      }).join('\n')

      // Contacto principal
      const contactos = Array.isArray(event.extendedProps?.contactos) ? event.extendedProps.contactos : []
      const contactoPrincipal = contactos.find((c: any) => c.isPrincipal) || contactos[0]
      const contactoNombre = contactoPrincipal?.nombre || ''
      const contactoTelefono = contactoPrincipal?.telefono1 || contactoPrincipal?.telefono2 || ''
      const contactoMail = contactoPrincipal?.email || ''

      // Equipos asignados
      const equipos = Array.isArray(event.extendedProps?.equipos) ? event.extendedProps.equipos : []
      const equiposText = equipos
        .map((item: any) => {
          const nombreEquipo = item.equipo?.nombre || item.nombre || ''
          const codigoEquipo = item.equipo?.codigo || item.codigo || ''
          const cantidadEquipo = item.cantidad && item.cantidad > 1 ? ` (Cant: ${item.cantidad})` : ''
          if (!nombreEquipo && !codigoEquipo) return ''
          return codigoEquipo ? `${nombreEquipo} (${codigoEquipo})${cantidadEquipo}` : `${nombreEquipo}${cantidadEquipo}`
        })
        .filter(Boolean)
        .join('\n')

      return {
        Fecha: fecha,
        'Hora Inicio': horaInicio,
        'Hora Fin': horaFin,
        Laboratoristas: laboratoristasText || 'Sin asignar',
        'Sector Comercial': sectorComercial,
        Comuna: comuna,
        Cliente: cliente,
        'Número de Obra': numeroObra,
        Obra: obra,
        Estado: estado,
        Servicios: serviciosText || 'Sin servicios',
        Nombre: contactoNombre,
        'Teléfono': contactoTelefono,
        Mail: contactoMail,
        Equipos: equiposText
      }
    })
  }

  const agendaDiariaConfig = useMemo(() => {
    const labsSeleccionados = props.filters.laboratoristas.filter(lab => lab.id !== SIN_ASIGNAR_LABORATORISTA_ID)
    if (labsSeleccionados.length === 0) {
      return { enabled: false as const, reason: 'Filtre por un laboratorista para generar el reporte' }
    }
    if (labsSeleccionados.length > 1) {
      return { enabled: false as const, reason: 'Seleccione solo un laboratorista para generar el reporte' }
    }
    let fechaInicio = ''
    let fechaFin = ''
    if (props.selectedDateRange?.start) {
      const start = new Date(props.selectedDateRange.start)
      const end = props.selectedDateRange.end ? new Date(props.selectedDateRange.end) : start
      if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
        const [first, second] = start <= end ? [start, end] : [end, start]
        fechaInicio = formatDateToString(first)
        fechaFin = formatDateToString(second)
      }
    } else if (props.selectedDate) {
      const date = new Date(props.selectedDate)
      if (!isNaN(date.getTime())) {
        fechaInicio = formatDateToString(date)
        fechaFin = fechaInicio
      }
    } else if (currentCalendarDate) {
      const date = new Date(currentCalendarDate)
      if (!isNaN(date.getTime())) {
        fechaInicio = formatDateToString(date)
        fechaFin = fechaInicio
      }
    }
    const rangeValidation = validateDateRange(fechaInicio, fechaFin)
    if (!rangeValidation.ok) {
      return { enabled: false as const, reason: rangeValidation.error }
    }
    return {
      enabled: true as const,
      reason: '',
      laboratorista: labsSeleccionados[0],
      fechaInicio: rangeValidation.fechaInicio,
      fechaFin: rangeValidation.fechaFin
    }
  }, [props.filters.laboratoristas, props.selectedDate, props.selectedDateRange, currentCalendarDate])

  const getExportDateRangeLabel = (): string => {
    const formatDateDDMMYYYY = (date: Date): string => {
      const day = String(date.getDate()).padStart(2, '0')
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const year = date.getFullYear()
      return `${day}-${month}-${year}`
    }
    if (props.selectedDateRange?.start && props.selectedDateRange?.end) {
      const start = new Date(props.selectedDateRange.start)
      const end = new Date(props.selectedDateRange.end)
      if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
        const [first, second] = start <= end ? [start, end] : [end, start]
        const startStr = formatDateDDMMYYYY(first)
        const endStr = formatDateDDMMYYYY(second)
        return startStr === endStr ? startStr : `${startStr}_al_${endStr}`
      }
    }
    if (props.selectedDateRange?.start) {
      const start = new Date(props.selectedDateRange.start)
      if (!isNaN(start.getTime())) {
        return formatDateDDMMYYYY(start)
      }
    }
    if (props.selectedDate) {
      const selected = new Date(props.selectedDate)
      if (!isNaN(selected.getTime())) {
        if (currentView === 'timeGridWeek') {
          const startOfWeek = new Date(selected)
          const day = startOfWeek.getDay()
          const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1)
          startOfWeek.setDate(diff)
          const endOfWeek = new Date(startOfWeek)
          endOfWeek.setDate(startOfWeek.getDate() + 6)
          return `${formatDateDDMMYYYY(startOfWeek)}_al_${formatDateDDMMYYYY(endOfWeek)}`
        }
        if (currentView === 'dayGridMonth') {
          const startOfMonth = new Date(selected.getFullYear(), selected.getMonth(), 1)
          const endOfMonth = new Date(selected.getFullYear(), selected.getMonth() + 1, 0)
          return `${formatDateDDMMYYYY(startOfMonth)}_al_${formatDateDDMMYYYY(endOfMonth)}`
        }
        return formatDateDDMMYYYY(selected)
      }
    }
    if (visibleDateRange?.start && visibleDateRange?.end) {
      const start = new Date(visibleDateRange.start)
      const end = new Date(
        visibleDateRange.end.getFullYear(),
        visibleDateRange.end.getMonth(),
        visibleDateRange.end.getDate() - 1
      )
      const startStr = formatDateDDMMYYYY(start)
      const endStr = formatDateDDMMYYYY(end)
      return startStr === endStr ? startStr : `${startStr}_al_${endStr}`
    }
    const eventDates = filteredEvents
      .map(event => (event.start instanceof Date ? event.start : new Date(event.start as string)))
      .filter(date => !isNaN(date.getTime()))
      .sort((a, b) => a.getTime() - b.getTime())
    if (eventDates.length > 0) {
      const startStr = formatDateDDMMYYYY(eventDates[0])
      const endStr = formatDateDDMMYYYY(eventDates[eventDates.length - 1])
      return startStr === endStr ? startStr : `${startStr}_al_${endStr}`
    }
    return formatDateDDMMYYYY(new Date())
  }

  const handleReportAction = async (action: string) => {
    switch (action) {
      case 'exportarAgenda':
        try {
          // Obtener los datos formateados
          const data = formatDataForExcel()

          if (data.length === 0) {
            enqueueSnackbar('No hay eventos para exportar', {
              variant: 'warning'
            })
            return
          }

          // Crear el workbook y la hoja de trabajo
          const wb = XLSX.utils.book_new()
          const now = new Date()
          const fechaDescarga = now.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' })
          const horaDescarga = now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })
          const usuarioDescarga = session?.user?.name || session?.user?.email || 'Usuario'
          const headers = [
            'Fecha',
            'Hora Inicio',
            'Hora Fin',
            'Laboratoristas',
            'Sector Comercial',
            'Comuna',
            'Cliente',
            'Número de Obra',
            'Obra',
            'Estado',
            'Servicios',
            'Nombre',
            'Teléfono',
            'Mail',
            'Equipos'
          ]
          const rows = data.map(row => headers.map(header => row[header as keyof typeof row] ?? ''))
          const ws = XLSX.utils.aoa_to_sheet([
            ['Descarga', `${fechaDescarga}, ${horaDescarga} - ${usuarioDescarga}`],
            headers,
            ...rows
          ])

          // Ajustar el ancho de las columnas
          const colWidths = [
            { wch: 12 }, // Fecha
            { wch: 11 }, // Hora Inicio
            { wch: 10 }, // Hora Fin
            { wch: 30 }, // Laboratoristas
            { wch: 22 }, // Sector Comercial
            { wch: 16 }, // Comuna
            { wch: 25 }, // Cliente
            { wch: 15 }, // Número de Obra
            { wch: 30 }, // Obra
            { wch: 14 }, // Estado
            { wch: 50 }, // Servicios
            { wch: 24 }, // Nombre
            { wch: 16 }, // Teléfono
            { wch: 28 }, // Mail
            { wch: 35 }  // Equipos
          ]
          ws['!cols'] = colWidths

          // Ajustar la altura de las filas para mostrar correctamente los saltos de línea
          const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
          for (let row = 2; row <= range.e.r; row++) {
            let maxLines = 1
            ;[3, 10, 14].forEach(colIdx => {
              const cellAddress = XLSX.utils.encode_cell({ r: row, c: colIdx })
              if (ws[cellAddress] && ws[cellAddress].v && typeof ws[cellAddress].v === 'string' && ws[cellAddress].v.includes('\n')) {
                ws[cellAddress].s = ws[cellAddress].s || {}
                ws[cellAddress].s.alignment = ws[cellAddress].s.alignment || {}
                ws[cellAddress].s.alignment.wrapText = true
                maxLines = Math.max(maxLines, ws[cellAddress].v.split('\n').length)
              }
            })
            if (maxLines > 1) {
              ws['!rows'] = ws['!rows'] || []
              ws['!rows'][row] = { hpt: 15 * (maxLines + 1) }
            }
          }

          // Agregar la hoja al workbook
          XLSX.utils.book_append_sheet(wb, ws, 'Agenda')

          // Generar el archivo Excel
          const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'binary' })

          // Convertir a Blob y descargar
          const blob = new Blob([s2ab(wbout)], { type: 'application/octet-stream' })
          const dateLabel = getExportDateRangeLabel()
          const fileName = `agenda_${dateLabel}.xlsx`

          saveAs(blob, fileName)

          enqueueSnackbar(`¡Agenda exportada exitosamente! ${data.length} eventos incluidos`, {
            variant: 'success'
          })
        } catch (error) {
          console.error('Error al exportar agenda:', error)
          enqueueSnackbar('Error al exportar la agenda', {
            variant: 'error'
          })
        }
        break
      case 'agendaDiaria':
        if (!agendaDiariaConfig.enabled) {
          enqueueSnackbar(agendaDiariaConfig.reason, { variant: 'warning' })
          break
        }
        if (generatingAgendaDiaria) break
        handleReportsMenuClose()
        setGeneratingAgendaDiaria(true)
        try {
          const response = await fetch('/api/agenda/pdf/diaria', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              laboratoristaId: agendaDiariaConfig.laboratorista.id,
              fechaInicio: agendaDiariaConfig.fechaInicio,
              fechaFin: agendaDiariaConfig.fechaFin
            })
          })
          if (!response.ok) {
            let serverMsg = 'Error al generar el PDF de agenda del laboratorista'
            try {
              const errJson = await response.json()
              if (errJson?.error) serverMsg = errJson.error
            } catch {
              // respuesta no JSON
            }
            throw new Error(serverMsg)
          }
          const blob = await response.blob()
          const disposition = response.headers.get('Content-Disposition') || ''
          const match = disposition.match(/filename="?([^"]+)"?/)
          const nombreLaboratorista = agendaDiariaConfig.laboratorista.name || 'laboratorista'
          const fechaFormateada = getExportDateRangeLabel()
          const url = window.URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = match?.[1] || `agenda_diaria_${nombreLaboratorista}_${fechaFormateada}.pdf`
          document.body.appendChild(a)
          a.click()
          window.URL.revokeObjectURL(url)
          document.body.removeChild(a)
          enqueueSnackbar(`¡Agenda generada exitosamente para ${nombreLaboratorista}!`, {
            variant: 'success'
          })
        } catch (error: any) {
          console.error('Error al generar agenda diaria:', error)
          enqueueSnackbar(error?.message || 'Error al generar la agenda diaria', {
            variant: 'error'
          })
        } finally {
          setGeneratingAgendaDiaria(false)
        }
        return
    }
    handleReportsMenuClose()
  }

  // Función auxiliar para convertir string a ArrayBuffer
  const s2ab = (s: string): ArrayBuffer => {
    const buf = new ArrayBuffer(s.length)
    const view = new Uint8Array(buf)
    for (let i = 0; i < s.length; i++) view[i] = s.charCodeAt(i) & 0xFF
    return buf
  }

  const formatDateRangeTitle = (start: Date, end: Date): string => {
    const first = new Date(start)
    const second = new Date(end)
    if (isNaN(first.getTime()) || isNaN(second.getTime())) return ''
    const [startDate, endDate] = first <= second ? [first, second] : [second, first]
    const sameYear = startDate.getFullYear() === endDate.getFullYear()
    const sameMonth = sameYear && startDate.getMonth() === endDate.getMonth()
    const sameDay = sameMonth && startDate.getDate() === endDate.getDate()
    const longMonth = (d: Date) => d.toLocaleDateString('es-ES', { month: 'long' })
    const shortMonth = (d: Date) => d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
    if (sameDay) {
      return `${startDate.getDate()} de ${longMonth(startDate)} de ${startDate.getFullYear()}`
    }
    if (sameMonth) {
      return `${startDate.getDate()} – ${endDate.getDate()} de ${longMonth(startDate)} de ${startDate.getFullYear()}`
    }
    if (sameYear) {
      return `${startDate.getDate()} ${shortMonth(startDate)} – ${endDate.getDate()} ${shortMonth(endDate)} de ${startDate.getFullYear()}`
    }
    return `${startDate.getDate()} ${shortMonth(startDate)} ${startDate.getFullYear()} – ${endDate.getDate()} ${shortMonth(endDate)} ${endDate.getFullYear()}`
  }

  const selectedRangeTitle = useMemo(() => {
    if (!props.selectedDateRange?.start || !props.selectedDateRange?.end) return null
    return formatDateRangeTitle(props.selectedDateRange.start, props.selectedDateRange.end)
  }, [props.selectedDateRange])

  const listMonthTitleFormat = useMemo<FormatterInput | undefined>(() => {
    if (!selectedRangeTitle) return undefined
    return () => selectedRangeTitle
  }, [selectedRangeTitle])

  const syncRangeFromView = (view: { currentStart: Date; currentEnd: Date }) => {
    const start = new Date(view.currentStart.getFullYear(), view.currentStart.getMonth(), view.currentStart.getDate())
    const end = new Date(view.currentEnd.getFullYear(), view.currentEnd.getMonth(), view.currentEnd.getDate() - 1)
    skipNextGotoDateRef.current = true
    if (onDateRangeChangeRef.current) {
      onDateRangeChangeRef.current(start, end)
    } else if (onDateChangeRef.current) {
      onDateChangeRef.current(start)
    }
  }

  const shiftDateRangeForList = (direction: -1 | 1) => {
    const currentRange = selectedDateRangeRef.current
    const baseStart = currentRange?.start ? new Date(currentRange.start) : new Date(currentCalendarDateRef.current)
    const baseEnd = currentRange?.end ? new Date(currentRange.end) : new Date(baseStart)
    const startNorm = new Date(baseStart.getFullYear(), baseStart.getMonth(), baseStart.getDate())
    const endNorm = new Date(baseEnd.getFullYear(), baseEnd.getMonth(), baseEnd.getDate())
    const isFullMonth =
      startNorm.getDate() === 1 &&
      endNorm.getFullYear() === startNorm.getFullYear() &&
      endNorm.getMonth() === startNorm.getMonth() &&
      endNorm.getDate() === new Date(startNorm.getFullYear(), startNorm.getMonth() + 1, 0).getDate()
    let newStart: Date
    let newEnd: Date
    if (isFullMonth) {
      newStart = new Date(startNorm.getFullYear(), startNorm.getMonth() + direction, 1)
      newEnd = new Date(newStart.getFullYear(), newStart.getMonth() + 1, 0)
    } else {
      const spanDays = Math.max(1, Math.round((endNorm.getTime() - startNorm.getTime()) / (1000 * 60 * 60 * 24)) + 1)
      newStart = new Date(startNorm.getFullYear(), startNorm.getMonth(), startNorm.getDate() + direction * spanDays)
      newEnd = new Date(endNorm.getFullYear(), endNorm.getMonth(), endNorm.getDate() + direction * spanDays)
    }
    if (onDateRangeChangeRef.current) {
      onDateRangeChangeRef.current(newStart, newEnd)
    } else if (onDateChangeRef.current) {
      onDateChangeRef.current(newStart)
    }
    if (calendarRef.current) {
      calendarRef.current.getApi().gotoDate(newStart)
    }
  }

  const handleNavigatePeriod = (direction: -1 | 1) => {
    if (!calendarRef.current) return
    const calendarApi = calendarRef.current.getApi()
    if (calendarApi.view.type === 'listMonth') {
      shiftDateRangeForList(direction)
      return
    }
    if (direction < 0) {
      calendarApi.prev()
    } else {
      calendarApi.next()
    }
    syncRangeFromView(calendarApi.view)
  }

  const handleTodayClick = () => {
    const today = new Date()
    if (onDateRangeChangeRef.current) {
      onDateRangeChangeRef.current(today, today)
    } else if (onDateChangeRef.current) {
      onDateChangeRef.current(today)
    }
    if (calendarRef.current) {
      calendarRef.current.getApi().today()
    }
  }

  const calendarOptions: CalendarOptions = {
    events: calendarEvents,
    plugins: [interactionPlugin, dayGridPlugin, timeGridPlugin, listPlugin],
    initialView: currentView,
    locale: esLocale,
    allDaySlot: true,
    allDayText: 'Sin horario',
    scrollTime: '07:00:00',
    slotDuration: '01:00:00',
    slotLabelInterval: '01:00:00',
    slotLabelFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
    buttonText: {
      today: 'Hoy',
      month: 'Mes',
      week: 'Semana',
      day: 'Día',
      list: 'Lista'
    },
    headerToolbar: {
      start: 'prev,next todayButton',
      center: 'title',
      end: 'listMonth,dayGridMonth,timeGridWeek,timeGridDay'
    },
    datesSet: dateInfo => {
      // Sincronizar vista y fecha actual del calendario cuando el usuario navega o cambia de vista
      const previousView = prevViewTypeRef.current
      const nextView = dateInfo.view.type
      prevViewTypeRef.current = nextView
      setCurrentView(nextView)
      setCurrentCalendarDate(dateInfo.view.calendar.getDate() || dateInfo.view.currentStart)
      setVisibleDateRange({ start: dateInfo.start, end: dateInfo.end })
      if (previousView !== nextView && nextView !== 'listMonth') {
        syncRangeFromView(dateInfo.view)
      }
    },
    views: {
      dayGridMonth: {
        dayMaxEvents: 3
      },
      timeGrid: {
        dayMaxEvents: false
      },
      dayGrid: {
        dayMaxEvents: true
      },
      listMonth: {
        titleFormat: listMonthTitleFormat,
        listDayFormat: { weekday: 'long', day: 'numeric', month: 'long' },
        listDaySideFormat: { year: 'numeric' },
        displayEventTime: false,
        displayEventEnd: false,
        noEventsContent: 'No hay eventos para mostrar',
        eventDidMount: info => {
          const row = info.el.closest('.fc-list-event')

          if (row && row instanceof HTMLElement) {
            // Inyectar encabezado de columnas una sola vez sobre la tabla de lista
            const table = row.closest('.fc-list-table')
            const tableParent = table?.parentElement
            if (table && tableParent && !tableParent.querySelector('.fc-agenda-list-header')) {
              const headerEl = document.createElement('div')
              headerEl.className = 'fc-agenda-list-header'
              headerEl.innerHTML = `
                <div class="fc-agenda-header-grid">
                  <div class="fc-agenda-header-cell fc-agenda-header-date">Fecha / Hora</div>
                  <div class="fc-agenda-header-cell">Obra / Cliente</div>
                  <div class="fc-agenda-header-cell">Laboratorista</div>
                  <div class="fc-agenda-header-cell">Servicios</div>
                  <div class="fc-agenda-header-cell fc-agenda-header-status">Estado</div>
                  <div class="fc-agenda-header-cell fc-agenda-header-actions">Acciones</div>
                </div>
              `
              tableParent.insertBefore(headerEl, table)
            }

            // Deshabilitar apariencia clickeable por defecto de FullCalendar
            row.style.cssText = `
              display: table-row !important;
              width: 100%;
              cursor: default !important;
              background-color: transparent !important;
              height: auto !important;
            `
            row.classList.remove('fc-event-clickable')
            row.classList.remove('fc-list-event-hoverable')

            const cells = row.querySelectorAll('td')
            cells.forEach(cell => {
              if (cell instanceof HTMLElement && cell.classList.contains('fc-list-event-time')) {
                cell.textContent = ''
              }
            })

            const estadoEvento = info.event.extendedProps?.estado || 'AGENDADA'
            const canAssignLaboratorista = isEstadoPermiteAsignacion(estadoEvento)

            // Acción visible 1: Ver
            const viewButton = document.createElement('button')
            viewButton.type = 'button'
            viewButton.innerHTML = `
              <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                <path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
              </svg>
            `
            viewButton.className = 'fc-list-event-preview-button fc-agenda-action-btn'
            viewButton.title = 'Ver detalle'
            viewButton.setAttribute('aria-label', 'Ver detalle')
            viewButton.addEventListener('click', e => {
              e.preventDefault()
              e.stopPropagation()
              handleViewEvent(info.event.id)
            })

            // Acción visible 2: Asignar laboratorista (solo habilitada en CREADA o AGENDADA)
            const personButton = document.createElement('button')
            personButton.type = 'button'
            personButton.innerHTML = `
              <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                <path fill="currentColor" d="M15,14C12.33,14 7,15.33 7,18V20H23V18C23,15.33 17.67,14 15,14M15,12A4,4 0 0,0 19,8A4,4 0 0,0 15,4A4,4 0 0,0 11,8A4,4 0 0,0 15,12M5,13.28L7.45,14.77L6.8,11.96L9,10.08L6.11,9.83L5,7.19L3.89,9.83L1,10.08L3.2,11.96L2.55,14.77L5,13.28Z"/>
              </svg>
            `
            personButton.className = canAssignLaboratorista
              ? 'fc-list-event-person-button fc-agenda-action-btn'
              : 'fc-list-event-person-button fc-agenda-action-btn fc-agenda-action-btn-disabled'
            personButton.disabled = !canAssignLaboratorista
            personButton.setAttribute('aria-disabled', String(!canAssignLaboratorista))
            personButton.title = canAssignLaboratorista
              ? 'Asignar laboratorista'
              : 'Asignar laboratorista solo está habilitado en estado Creada o Agendada'
            personButton.setAttribute('aria-label', 'Asignar laboratorista')
            personButton.addEventListener('click', e => {
              e.preventDefault()
              e.stopPropagation()
              if (!canAssignLaboratorista) return
              setSelectedEventId(info.event.id)
              setAsignarLaboratoristaOpen(true)
            })

            // Acción visible 3: Menú 3 puntos
            const menuButton = document.createElement('button')
            menuButton.type = 'button'
            menuButton.innerHTML = `
              <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                <path fill="currentColor" d="M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z"/>
              </svg>
            `
            menuButton.className = 'fc-list-event-menu-button fc-agenda-action-btn'
            menuButton.title = 'Más opciones'
            menuButton.setAttribute('aria-label', 'Más opciones')
            menuButton.addEventListener('click', e => {
              e.preventDefault()
              e.stopPropagation()
              setSelectedEventId(info.event.id)
              setSelectedEventEstado(estadoEvento)
              setEventMenuAnchorEl(e.currentTarget as HTMLElement)
            })

            const actionsContainer = document.createElement('div')
            actionsContainer.className = 'fc-list-event-actions fc-agenda-actions-col'
            actionsContainer.appendChild(viewButton)
            actionsContainer.appendChild(personButton)
            actionsContainer.appendChild(menuButton)

            // Columna Laboratorista
            const laboratoristaContainer = document.createElement('div')
            laboratoristaContainer.className = 'fc-agenda-lab-col'

            const asignados = info.event.extendedProps?.asignados || []
            if (asignados.length > 0) {
              const primerLaboratorista = asignados[0]
              const nombreLaboratorista =
                primerLaboratorista.user?.name ||
                primerLaboratorista.user?.nombre ||
                primerLaboratorista.nombre ||
                'Laboratorista'
              const labColorKey = String(primerLaboratorista.user?.id || nombreLaboratorista)

              const labDot = document.createElement('span')
              labDot.className = 'fc-agenda-lab-dot'
              labDot.style.backgroundColor = getRandomLabColor(labColorKey)

              const laboratoristaText = document.createElement('span')
              laboratoristaText.className = 'fc-agenda-lab-name'
              laboratoristaText.textContent = nombreLaboratorista
              attachOverflowTooltip(laboratoristaText, nombreLaboratorista)

              laboratoristaContainer.appendChild(labDot)
              laboratoristaContainer.appendChild(laboratoristaText)

              if (asignados.length > 1) {
                const extraLabsBadge = document.createElement('span')
                extraLabsBadge.className = 'fc-agenda-extra-badge'
                extraLabsBadge.textContent = `+${asignados.length - 1}`
                const todosLosLabs = asignados.map(
                  (asignado: any) =>
                    asignado.user?.name || asignado.user?.nombre || asignado.nombre || 'Laboratorista'
                )
                attachListTooltip(extraLabsBadge, 'Laboratoristas asignados:', todosLosLabs)
                laboratoristaContainer.appendChild(extraLabsBadge)
              }
            } else {
              const sinAsignarSpan = document.createElement('span')
              sinAsignarSpan.className = 'fc-agenda-lab-empty'
              sinAsignarSpan.textContent = 'Sin asignar'
              laboratoristaContainer.appendChild(sinAsignarSpan)
            }

            // Checkbox de selección
            const checkboxCell = document.createElement('div')
            checkboxCell.className = 'fc-list-event-checkbox'
            checkboxCell.style.cssText = `
              display: flex;
              align-items: center;
              justify-content: center;
              pointer-events: auto !important;
              z-index: 2;
              flex-shrink: 0;
            `

            const eventId = String(info.event.id)
            const isSelected = selectedEvents.some(event => String(event.id) === eventId)

            const checkboxButton = document.createElement('button')
            checkboxButton.type = 'button'
            checkboxButton.className = 'event-checkbox-button'
            checkboxButton.style.cssText = `
              background: ${isSelected ? '#1976d2' : 'transparent'};
              border: 1.5px solid #1976d2;
              border-radius: 3px;
              cursor: pointer;
              padding: 0;
              pointer-events: auto !important;
              position: relative;
              width: 16px;
              height: 16px;
              display: flex;
              align-items: center;
              justify-content: center;
              min-width: 16px;
              transition: all 0.15s ease;
            `

            if (isSelected) {
              checkboxButton.innerHTML = `
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="white"/>
                </svg>
              `
            }

            checkboxButton.onclick = e => {
              e.stopPropagation()
              e.preventDefault()

              const currentlySelected = checkboxButton.style.backgroundColor === 'rgb(25, 118, 210)'

              if (currentlySelected) {
                checkboxButton.style.backgroundColor = 'transparent'
                checkboxButton.innerHTML = ''
              } else {
                checkboxButton.style.backgroundColor = '#1976d2'
                checkboxButton.innerHTML = `
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="white"/>
                  </svg>
                `
              }

              const toggleFn = (window as any).toggleEventSelection
              if (toggleFn) {
                toggleFn(eventId)
              }

              return false
            }

            checkboxCell.appendChild(checkboxButton)

            const timeCol = row.querySelector('.fc-list-event-time')
            const dotCol = row.querySelector('.fc-list-event-graphic')
            const titleCol = row.querySelector('.fc-list-event-title')

            if (timeCol instanceof HTMLElement) {
              timeCol.style.display = 'none'
            }

            if (dotCol instanceof HTMLElement) {
              dotCol.style.display = 'none'
            }

            if (titleCol instanceof HTMLElement) {
              titleCol.setAttribute('colspan', '3')
              titleCol.classList.add('fc-agenda-event-cell')

              const eventDate = info.event.start
              const dayName = eventDate?.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')
              const dayNumber = eventDate?.getDate()

              const formatTime = (date: Date): string => {
                if (!date || isNaN(date.getTime())) return ''
                return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
              }

              const formatTimeRange = (start: Date, end: Date): string => {
                const startTime = formatTime(start)
                const endTime = formatTime(end)
                if (!startTime || !endTime) return ''
                return `${startTime} - ${endTime}`
              }

              const timeRange =
                info.event.start && info.event.end ? formatTimeRange(info.event.start, info.event.end) : ''

              const cliente = info.event.extendedProps?.cliente?.nombreCliente || 'Sin Cliente'
              const comuna = info.event.extendedProps?.comuna || 'Sin comuna'
              const numeroObra = info.event.extendedProps?.obra?.numeroObra || ''
              const obra =
                info.event.extendedProps?.obra?.nombreObra || info.event.extendedProps?.direccion || 'Sin ubicación'

              const servicios = info.event.extendedProps?.servicios || []

              titleCol.textContent = ''

              const infoContainer = document.createElement('div')
              infoContainer.className = 'fc-agenda-event-main'

              // Col 1: Checkbox + Fecha / Hora
              const dateCheckboxContainer = document.createElement('div')
              dateCheckboxContainer.className = 'fc-agenda-date-col'
              dateCheckboxContainer.appendChild(checkboxCell)

              const dateContainer = document.createElement('div')
              dateContainer.className = 'fc-agenda-date-text'
              dateContainer.innerHTML = `
                <div class="fc-agenda-date-day">${dayName} ${dayNumber}</div>
                <div class="fc-agenda-date-time">${timeRange}</div>
              `
              dateCheckboxContainer.appendChild(dateContainer)

              // Col 2: Obra / Cliente
              const clienteObraContainer = document.createElement('div')
              clienteObraContainer.className = 'fc-agenda-client-col'

              const clienteText = `${numeroObra} - ${comuna} - ${cliente}`
              const clienteDiv = document.createElement('div')
              clienteDiv.className = 'fc-agenda-client-title'
              clienteDiv.textContent = clienteText
              attachOverflowTooltip(clienteDiv, clienteText)
              clienteObraContainer.appendChild(clienteDiv)

              const obraDiv = document.createElement('div')
              obraDiv.className = 'fc-agenda-client-obra'
              obraDiv.textContent = obra
              attachOverflowTooltip(obraDiv, obra)
              clienteObraContainer.appendChild(obraDiv)

              // Col 4: Servicios (máximo 2 líneas para mantener el alto compacto + tooltip con todos los servicios)
              const serviciosContainer = document.createElement('div')
              serviciosContainer.className = 'fc-agenda-services-col'

              if (servicios.length > 0) {
                const todosLosServicios: string[] = servicios.map((servicio: any) =>
                  typeof servicio === 'string'
                    ? servicio
                    : servicio.servicio || servicio.nombre || servicio.tipoServicio || servicio.descripcion || 'Servicio'
                )

                serviciosContainer.style.cursor = 'help'
                attachListTooltip(serviciosContainer, 'Servicios de la visita:', todosLosServicios)

                const firstServiceDiv = document.createElement('div')
                firstServiceDiv.className = 'fc-agenda-service-item'
                firstServiceDiv.textContent = todosLosServicios[0]
                serviciosContainer.appendChild(firstServiceDiv)

                if (todosLosServicios.length === 2) {
                  const secondServiceDiv = document.createElement('div')
                  secondServiceDiv.className = 'fc-agenda-service-item'
                  secondServiceDiv.textContent = todosLosServicios[1]
                  serviciosContainer.appendChild(secondServiceDiv)
                } else if (todosLosServicios.length > 2) {
                  const secondLineRow = document.createElement('div')
                  secondLineRow.className = 'fc-agenda-service-second-row'

                  const secondServiceDiv = document.createElement('div')
                  secondServiceDiv.className = 'fc-agenda-service-item'
                  secondServiceDiv.textContent = todosLosServicios[1]

                  const masServiciosBadge = document.createElement('span')
                  masServiciosBadge.className = 'fc-agenda-extra-badge'
                  masServiciosBadge.textContent = `+${todosLosServicios.length - 2}`

                  secondLineRow.appendChild(secondServiceDiv)
                  secondLineRow.appendChild(masServiciosBadge)
                  serviciosContainer.appendChild(secondLineRow)
                }
              } else {
                const noServiciosDiv = document.createElement('div')
                noServiciosDiv.className = 'fc-agenda-service-empty'
                noServiciosDiv.textContent = 'Sin servicios'
                serviciosContainer.appendChild(noServiciosDiv)
              }

              // Col 5: Estado
              const estadoContainer = document.createElement('div')
              estadoContainer.className = 'fc-agenda-status-col'
              const statusColor = statusColors[estadoEvento as StatusType] || statusColors.AGENDADA
              estadoContainer.innerHTML = `
                <span class="fc-agenda-status-pill" style="
                  background-color: ${alpha(statusColor, 0.12)};
                  color: ${statusColor};
                ">
                  ${formatStatusForDisplay(estadoEvento)}
                </span>
              `

              infoContainer.appendChild(dateCheckboxContainer)
              infoContainer.appendChild(clienteObraContainer)
              infoContainer.appendChild(laboratoristaContainer)
              infoContainer.appendChild(serviciosContainer)
              infoContainer.appendChild(estadoContainer)
              infoContainer.appendChild(actionsContainer)
              titleCol.appendChild(infoContainer)

              titleCol.setAttribute('data-event-id', String(info.event.id))
            }
          }
        }
      }
    },
    direction: 'ltr',
    initialDate: currentCalendarDate,
    navLinks: true,
    eventClick: (info) => {
      // Verificar si el clic fue en un botón de opciones o acciones dentro del evento
      if (info.jsEvent.target && (info.jsEvent.target as HTMLElement).closest('.event-menu-button, .fc-list-event-preview-button, .fc-list-event-edit-button, .fc-list-event-person-button, .fc-list-event-menu-button')) {
        return; // No abrir preview si fue clic en un botón de acción
      }

      // Solo abrir preview si no estamos en vista de lista (ya que en lista tiene sus propios botones)
      if (info.view.type !== 'listMonth') {
        handleViewEvent(info.event.id)
      }
    },
    dateClick(info) {
      if (info.view.type === 'dayGridMonth') {
        const target = info.jsEvent.target as HTMLElement | null
        if (target?.closest('.fc-event, .fc-daygrid-day-number, .fc-more-link, .fc-day-add-btn, button')) return
        const clickedDay = new Date(info.date.getFullYear(), info.date.getMonth(), info.date.getDate())
        info.view.calendar.changeView('timeGridDay', clickedDay)
        return
      }
      if (soloLectura) return
      const allowedViews = ['timeGridWeek', 'timeGridDay']
      if (!allowedViews.includes(info.view.type)) return
      const target = info.jsEvent.target as HTMLElement | null
      if (target?.closest('.fc-event, .fc-daygrid-day-number, .fc-more-link, button')) return
      const start = new Date(info.date)
      start.setMinutes(0, 0, 0)
      const end = new Date(start)
      if (info.allDay) {
        start.setHours(0, 0, 0, 0)
        end.setHours(0, 0, 0, 0)
      } else if (start.getHours() >= 23) {
        end.setHours(23, 59, 0, 0)
      } else {
        end.setHours(start.getHours() + 1, 0, 0, 0)
      }
      setSlotMenuState({
        mouseX: info.jsEvent.clientX + 2,
        mouseY: info.jsEvent.clientY - 6,
        start,
        end,
        allDay: info.allDay
      })
    },
    dayCellDidMount(info) {
      if (info.view.type !== 'dayGridMonth') return
      const topEl = info.el.querySelector('.fc-daygrid-day-top')
      if (!topEl || topEl.querySelector('.fc-day-add-btn')) return
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'fc-day-add-btn'
      btn.setAttribute('aria-label', 'Crear visita')
      btn.title = 'Crear visita'
      btn.innerHTML = '<i class="ri-add-line" aria-hidden="true"></i>'
      btn.addEventListener('pointerdown', e => {
        e.stopPropagation()
      })
      btn.addEventListener('click', e => {
        e.preventDefault()
        e.stopPropagation()
        openAddEventForDayRef.current(info.date)
      })
      topEl.appendChild(btn)
    },
    viewDidMount(info) {
      // Actualizar la vista actual cuando cambia
      setCurrentView(info.view.type)

      // Actualizar la fecha actual del calendario
      setCurrentCalendarDate(info.view.calendar.getDate() || info.view.currentStart)
      setVisibleDateRange({ start: info.view.activeStart, end: info.view.activeEnd })
    },
    dayHeaderContent: (arg: DayHeaderContentArg) => {
      if (arg.view.type === 'timeGridWeek' || arg.view.type === 'timeGridDay') {
        const dateKey = formatDateToString(arg.date)
        const count = visitCountsByDate.get(dateKey) || 0
        return (
          <span className='fc-agenda-day-header' data-testid={`agenda-day-header-${dateKey}`}>
            <span className='fc-agenda-day-header-date'>{formatCalendarDayHeaderDate(arg.date)}</span>
            <span className='fc-agenda-day-header-count' data-testid={`agenda-day-count-${dateKey}`}>
              {formatVisitasCount(count)}
            </span>
          </span>
        )
      }
      return arg.text
    },
    eventContent: (info: EventContentArg) => {
      // Si estamos en la vista de lista, no aplicamos ningún estilo especial
      if (info.view.type === 'listMonth') {
        return { html: '' }
      }

      const eventId = String(info.event.id)
      const estado = (info.event.extendedProps?.estado || 'AGENDADA') as StatusType
      const statusColor = STATUS_FILTER_COLORS[estado] || STATUS_FILTER_COLORS.AGENDADA
      const labInfo = getPrimaryLabInfo(info.event.extendedProps?.asignados || [])
      const sectorLabel = normalizeSectorComercial(info.event.extendedProps?.sectorComercial)
      const sectorColor = getSectorColor(sectorLabel)
      const cardColor =
        colorBy === 'laboratorista' ? labInfo.color : colorBy === 'sectorComercial' ? sectorColor : statusColor
      const isSinHorarioEvent = Boolean(info.event.allDay || info.event.extendedProps?.sinHorario)
      const numeroObra = info.event.extendedProps?.obra?.numeroObra || ''
      const cliente = info.event.extendedProps?.cliente?.nombreCliente || ''
      const titulo = numeroObra && cliente ? `${numeroObra} - ${cliente}` : numeroObra || cliente || 'Sin Cliente'
      const comuna = info.event.extendedProps?.comuna || ''
      const horaInicio = info.event.start ? formatEventTime(info.event.start) : ''
      const horaFin = info.event.end ? formatEventTime(info.event.end) : ''
      const isMonthView = info.view.type === 'dayGridMonth'
      const isTimeGridView = info.view.type === 'timeGridWeek' || info.view.type === 'timeGridDay'

      if (isMonthView || isTimeGridView) {
        const isSinHorarioTimeGrid = isTimeGridView && isSinHorarioEvent
        const showFullLabName = info.view.type === 'timeGridDay' && isSinHorarioEvent
        const labFooterText = showFullLabName ? labInfo.name : labInfo.initials
        const statusShortCode = STATUS_SHORT_CODES[estado] || formatStatusBadgeLabel(estado).charAt(0)
        const cardClassName = [
          'fc-agenda-card',
          isSinHorarioTimeGrid ? 'fc-sin-horario-card fc-agenda-card--sin-horario' : '',
          isMonthView ? 'fc-agenda-card--month' : '',
          isTimeGridView && !isSinHorarioEvent ? 'fc-agenda-card--timed' : ''
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <div
            className={cardClassName}
            data-event-id={eventId}
            data-testid={isSinHorarioTimeGrid ? `agenda-sin-horario-card-${eventId}` : `agenda-event-card-${eventId}`}
            style={{
              backgroundColor: alpha(cardColor, 0.11),
              borderColor: alpha(cardColor, 0.34),
              borderLeftColor: cardColor
            }}
          >
            <div className='fc-agenda-card-body'>
              <div className='fc-sin-horario-header fc-agenda-card-header'>
                <span className='fc-sin-horario-label fc-agenda-card-time'>
                  {isSinHorarioEvent ? (
                    'Sin horario'
                  ) : (
                    <>
                      <span>{horaInicio}</span>
                      {horaFin && <span className='fc-agenda-card-time-end'>{` – ${horaFin}`}</span>}
                    </>
                  )}
                </span>
                <button
                  type='button'
                  className='event-menu-button fc-sin-horario-menu-btn fc-agenda-card-menu-btn'
                  title='Opciones'
                  aria-label='Opciones'
                  onClick={e => {
                    e.stopPropagation()
                    e.preventDefault()
                    openEventMenu(eventId, e.currentTarget)
                  }}
                >
                  <svg viewBox='0 0 24 24' style={{ width: '13px', height: '13px' }}>
                    <path
                      fill='currentColor'
                      d='M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z'
                    />
                  </svg>
                </button>
              </div>
              <div className='fc-sin-horario-title fc-agenda-card-title' title={titulo}>
                {titulo}
              </div>
              {comuna && (
                <div className='fc-sin-horario-comuna fc-agenda-card-comuna' title={comuna}>
                  {comuna}
                </div>
              )}
            </div>
            <div className='fc-sin-horario-footer fc-agenda-card-footer'>
              <div className='fc-sin-horario-lab fc-agenda-card-lab' title={labInfo.tooltip}>
                <span className='fc-sin-horario-lab-dot' style={{ backgroundColor: labInfo.color }} />
                <span className={`fc-sin-horario-lab-name${labInfo.hasAsignados ? '' : ' fc-sin-horario-lab-empty'}`}>
                  {labFooterText}
                </span>
              </div>
              <span
                className='fc-sin-horario-status fc-agenda-card-status'
                style={{ backgroundColor: alpha(statusColor, 0.14), color: statusColor }}
              >
                <span
                  className='fc-sin-horario-status-dot fc-agenda-card-status-dot'
                  style={{ backgroundColor: statusColor }}
                />
                <span className='fc-agenda-card-status-full'>{formatStatusBadgeLabel(estado)}</span>
                <span className='fc-agenda-card-status-short'>{statusShortCode}</span>
              </span>
            </div>
          </div>
        )
      }

      // Para otras vistas
      const timeText = isSinHorarioEvent ? 'Sin horario' : info.timeText ? info.timeText.replace(/\s/g, '') : ''
      const parts = []
      if (timeText) parts.push(timeText)
      if (numeroObra) parts.push(numeroObra)
      if (cliente) parts.push(cliente)
      if (comuna) parts.push(comuna)
      const displayText = parts.join(' - ')

      return {
        html: `
          <div style="
            background-color: ${alpha(cardColor, 0.15)};
            border-radius: 10px;
            padding: 2px 8px;
            margin: 0;
            width: 100%;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
          ">
            <div style="
              color: ${cardColor};
              font-weight: bold;
              font-size: 0.7rem;
              line-height: 1.2;
              overflow: hidden;
              text-overflow: ellipsis;
            ">
              ${displayText}
            </div>
          </div>
        `
      }
    }
  }

  // Definir colores por estado
  const statusColors: Record<StatusType, string> = {
    CREADA: '#9C27B0', // Púrpura
    ELIMINADA: '#424242', // Gris oscuro
    AGENDADA: '#4CAF50', // Verde
    SUSPENDIDA: '#F44336', // Rojo
    SUSPENDIDA_TERRENO: '#D32F2F', // Rojo más oscuro
    COMPLETADA: '#2196F3', // Azul
    EN_REVISION: '#FF9800', // Naranja
    ANULADA: '#795548', // Marrón
    RECIBIDA_OK: '#8BC34A', // Verde claro
    CODIFICADA: '#607D8B' // Azul gris
  }

  const fetchEvents = async () => {
    console.log('fetchEvents llamado con selectedDate:', props.selectedDate, 'selectedDateRange:', props.selectedDateRange, 'currentView:', currentView)

    try {
      // Construir URL con parámetros de fecha si están disponibles
      let url = '/api/agenda'
      const params = new URLSearchParams()

      if (props.selectedDateRange?.start && props.selectedDateRange?.end) {
        // Usar directamente los métodos de fecha local para evitar problemas de zona horaria
        const startDate = new Date(props.selectedDateRange.start)
        const endDate = new Date(props.selectedDateRange.end)

        const startStr = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`
        const endStr = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`

        params.append('fechaInicio', startStr)
        params.append('fechaFin', endStr)
      } else if (props.selectedDate) {
        const selectedDate = new Date(props.selectedDate)

        // Si estamos en vista semanal, calcular el rango de la semana
        if (currentView === 'timeGridWeek') {
          // Calcular el primer día de la semana (lunes)
          const startOfWeek = new Date(selectedDate)
          const day = startOfWeek.getDay()
          const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1) // Lunes como primer día
          startOfWeek.setDate(diff)

          // Calcular el último día de la semana (domingo)
          const endOfWeek = new Date(startOfWeek)
          endOfWeek.setDate(startOfWeek.getDate() + 6)

          const startStr = `${startOfWeek.getFullYear()}-${String(startOfWeek.getMonth() + 1).padStart(2, '0')}-${String(startOfWeek.getDate()).padStart(2, '0')}`
          const endStr = `${endOfWeek.getFullYear()}-${String(endOfWeek.getMonth() + 1).padStart(2, '0')}-${String(endOfWeek.getDate()).padStart(2, '0')}`

          params.append('fechaInicio', startStr)
          params.append('fechaFin', endStr)
        } else if (currentView === 'dayGridMonth') {
          // Si estamos en vista mensual, calcular el rango del mes
          const startOfMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
          const endOfMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0)

          const startStr = `${startOfMonth.getFullYear()}-${String(startOfMonth.getMonth() + 1).padStart(2, '0')}-${String(startOfMonth.getDate()).padStart(2, '0')}`
          const endStr = `${endOfMonth.getFullYear()}-${String(endOfMonth.getMonth() + 1).padStart(2, '0')}-${String(endOfMonth.getDate()).padStart(2, '0')}`

          params.append('fechaInicio', startStr)
          params.append('fechaFin', endStr)
        } else if (currentView === 'listMonth') {
          // Si estamos en vista de lista, calcular el rango de la semana (lunes a domingo)
          const startOfWeek = new Date(selectedDate)
          const day = startOfWeek.getDay()
          const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1) // Lunes como primer día
          startOfWeek.setDate(diff)

          // Calcular el último día de la semana (domingo)
          const endOfWeek = new Date(startOfWeek)
          endOfWeek.setDate(startOfWeek.getDate() + 6)

          const startStr = `${startOfWeek.getFullYear()}-${String(startOfWeek.getMonth() + 1).padStart(2, '0')}-${String(startOfWeek.getDate()).padStart(2, '0')}`
          const endStr = `${endOfWeek.getFullYear()}-${String(endOfWeek.getMonth() + 1).padStart(2, '0')}-${String(endOfWeek.getDate()).padStart(2, '0')}`

          params.append('fechaInicio', startStr)
          params.append('fechaFin', endStr)
        } else {
          // Para otras vistas (día), usar solo la fecha seleccionada
          const selectedDateStr = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`
          params.append('fechaInicio', selectedDateStr)
          params.append('fechaFin', selectedDateStr)
        }
      } else {
        // Si no hay fecha seleccionada
        const today = new Date()

        if (currentView === 'listMonth') {
          // Para vista de lista, cargar la semana actual (lunes a domingo)
          const startOfWeek = new Date(today)
          const day = startOfWeek.getDay()
          const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1) // Lunes como primer día
          startOfWeek.setDate(diff)

          // Calcular el último día de la semana (domingo)
          const endOfWeek = new Date(startOfWeek)
          endOfWeek.setDate(startOfWeek.getDate() + 6)

          const startStr = `${startOfWeek.getFullYear()}-${String(startOfWeek.getMonth() + 1).padStart(2, '0')}-${String(startOfWeek.getDate()).padStart(2, '0')}`
          const endStr = `${endOfWeek.getFullYear()}-${String(endOfWeek.getMonth() + 1).padStart(2, '0')}-${String(endOfWeek.getDate()).padStart(2, '0')}`

          params.append('fechaInicio', startStr)
          params.append('fechaFin', endStr)
        } else {
          // Para otras vistas, cargar eventos del día actual
          const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
          params.append('fechaInicio', todayStr)
          params.append('fechaFin', todayStr)
        }
      }

      // Agregar parámetros de filtro
      if (props.filters.clientes.length > 0) {
        const clienteIds = props.filters.clientes.map(c => c.clienteId)
        params.append('clienteIds', clienteIds.join(','))
      }

      if (props.filters.obras.length > 0) {
        const obraIds = props.filters.obras.map(obra => obra.obraId)
        params.append('obraIds', obraIds.join(','))
      }

      if (props.filters.laboratoristas.length > 0) {
        const laboratoristaIds = props.filters.laboratoristas.map(lab => lab.id)
        params.append('laboratoristaIds', laboratoristaIds.join(','))
      }

      if (props.filters.sectoresComerciales.length > 0) {
        params.append('sectoresComerciales', props.filters.sectoresComerciales.join(','))
      }

      if (props.filters.regiones.length > 0) {
        params.append('regiones', props.filters.regiones.join(','))
      }

      if (props.filters.comunas.length > 0) {
        params.append('comunas', props.filters.comunas.join(','))
      }

      if (props.filters.tiposEvento.length > 0) {
        params.append('tiposEvento', props.filters.tiposEvento.join(','))
      }

      if (props.filters.serviciosTerreno?.length > 0) {
        params.append('serviciosCodigos', props.filters.serviciosTerreno.map(s => s.sku).join(','))
      }

      if (params.toString()) {
        url += `?${params.toString()}`
      }

      const response = await fetch(url, { cache: 'no-store' })

      if (!response.ok) throw new Error('Error al obtener eventos')
      const data = await response.json()



      // Formatear los eventos para FullCalendar
      const formattedEvents = data.map((event: any) => {
        const startDate = parseDateFromBackend(event.fechaInicio)
        const endDate = parseDateFromBackend(event.fechaFin)



        return {
          id: event.id,
          title: `${event.tipoVisita} - ${event.cliente?.nombreCliente || 'Sin Cliente'}`,
          start: startDate,
          end: endDate,
          extendedProps: {
            estado: event.estado,
            cliente: event.cliente,
            clienteId: event.clienteId ?? event.cliente?.clienteId,
            tipoVisita: event.tipoVisita,
            servicios: event.servicios,
            asignados: event.asignados,
            equipos: event.equipos,
            obra: event.obra,
            obraId: event.obraId ?? event.obra?.obraId,
            solicitud: event.solicitud,
            solicitudId: event.solicitud?.id || event.solicitudId,
            direccion: event.direccion,
            referencia: event.referencia,
            georreferencia: event.georreferencia,
            comuna: event.comuna,
            sector: event.sector,
            region: event.region,
            sectorComercial: event.sectorComercial,
            observaciones: event.observaciones,
            contactos: event.contactos,
            esRecurrente: event.esRecurrente
          }
        }
      })


      setEvents(formattedEvents)
    } catch (error) {
      console.error('Error al cargar eventos:', error)
      setEvents([])
    }
  }

  // Manejadores de eventos
  useEffect(() => {
    const handleToggleMultiSelect = () => {
      setSelectedEvents([])
    }

    const handleEditSelected = () => {
      console.log('Editar eventos seleccionados:', selectedEvents)
    }

    document.addEventListener('toggleMultiSelect', handleToggleMultiSelect)
    document.addEventListener('editSelected', handleEditSelected)

    return () => {
      document.removeEventListener('toggleMultiSelect', handleToggleMultiSelect)
      document.removeEventListener('editSelected', handleEditSelected)
    }
  }, [selectedEvents])

  // Agregar el manejador del evento de selección
  useEffect(() => {
    const handleToggleEventSelection = (e: CustomEvent) => {
      const eventId = e.detail

      setSelectedEvents(prev => (prev.includes(eventId) ? prev.filter(id => id !== eventId) : [...prev, eventId]))
    }

    document.addEventListener('toggleEventSelection', handleToggleEventSelection as EventListener)

    return () => {
      document.removeEventListener('toggleEventSelection', handleToggleEventSelection as EventListener)
    }
  }, [])

  // Agregar el manejador del evento de visualización
  useEffect(() => {
    const handleViewEventClick = (e: CustomEvent) => {
      handleViewEvent(e.detail)
    }

    document.addEventListener('viewEvent', handleViewEventClick as EventListener)

    return () => {
      document.removeEventListener('viewEvent', handleViewEventClick as EventListener)
    }
  }, [events])

  // Agregar el manejador de edición de eventos
  useEffect(() => {
    const handleEditEventClick = (e: CustomEvent) => {
      const eventId = e.detail
      const eventToEdit = events.find(event => String(event.id) === String(eventId))
      if (eventToEdit) {
        const estadoEdit = eventToEdit.extendedProps?.estado || 'AGENDADA'
        if (!canEditAgendaVisita(estadoEdit)) {
          setSnackbarMessage(getAgendaNoEditableMessage(estadoEdit))
          setSnackbarSeverity('error')
          setOpenSnackbar(true)
          return
        }
        // Cargar el evento y abrir el formulario de edición
        setSelectedEventForView(eventToEdit)
        setEditEventSidebarOpen(true)
      }
    }

    document.addEventListener('editEvent', handleEditEventClick as EventListener)

    return () => {
      document.removeEventListener('editEvent', handleEditEventClick as EventListener)
    }
  }, [events])

  // Modificar el manejador del evento de persona
  useEffect(() => {
    const handlePersonEventClick = (e: CustomEvent) => {
      const eventId = e.detail
      const targetEvent = events.find(event => String(event.id) === String(eventId))
      if (!isEstadoPermiteAsignacion(targetEvent?.extendedProps?.estado)) {
        return
      }

      setSelectedEventId(eventId)
      setAsignarLaboratoristaOpen(true)
    }

    document.addEventListener('personEvent', handlePersonEventClick as EventListener)

    return () => {
      document.removeEventListener('personEvent', handlePersonEventClick as EventListener)
    }
  }, [events])

  // Agregar useEffect para cargar eventos al inicio y cuando cambien las fechas o filtros
  useEffect(() => {
    fetchEvents()
  }, [props.selectedDate, props.selectedDateRange, props.filters])

  // useRef para trackear el estado anterior del AddEventSidebar
  const prevAddEventSidebarOpen = useRef(props.addEventSidebarOpen)

  // useEffect para refrescar eventos cuando se cierra el AddEventSidebar
  useEffect(() => {
    // Solo ejecutar si el sidebar se está cerrando (era true y ahora es false)
    if (prevAddEventSidebarOpen.current && !props.addEventSidebarOpen) {
      setPrefilledAddSlot(null)
      // Usar un pequeño delay para asegurar que el evento se haya creado
      setTimeout(async () => {
        await fetchEvents()
      }, 100)
    }
    // Actualizar la referencia para el próximo ciclo
    prevAddEventSidebarOpen.current = props.addEventSidebarOpen
  }, [props.addEventSidebarOpen])

  return (
    <>
      <Card sx={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
        <CardContent sx={{ p: { xs: 2, sm: 3, lg: 4 }, '&:last-child': { pb: { xs: 2, sm: 3, lg: 4 } } }}>
          <Box ref={calendarContainerRef} sx={theme => ({
            height: '100%',
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            overflow: 'visible',
            '& .fc': {
              width: '100%',
              maxWidth: '100%',
              display: 'flex',
              flexDirection: 'column'
            },
            '& .fc > .fc-header-toolbar': {
              order: 0
            },
            '& .fc > .fc-agenda-subheader-slot': {
              order: 1
            },
            '& .fc > .fc-view-harness': {
              order: 2
            },
            ...(currentView === 'listMonth'
              ? {
                  '& .fc-view-harness': {
                    display: 'none !important'
                  },
                  '& .fc-header-toolbar': {
                    marginBottom: '12px !important'
                  }
                }
              : {
                  '& .fc-view-harness': {
                    width: '100%',
                    maxWidth: '100%',
                    margin: '0 !important'
                  },
                  '& .fc-header-toolbar': {
                    marginBottom: '12px !important'
                  }
                }),
            '& .fc-timeGridWeek-view .fc-col-header-cell, & .fc-timeGridDay-view .fc-col-header-cell': {
              verticalAlign: 'middle'
            },
            '& .fc-timeGridWeek-view .fc-col-header-cell.fc-day-today, & .fc-timeGridDay-view .fc-col-header-cell.fc-day-today': {
              backgroundColor: `${alpha(theme.palette.primary.main, 0.06)} !important`
            },
            '& .fc-timeGridWeek-view .fc-col-header-cell-cushion, & .fc-timeGridDay-view .fc-col-header-cell-cushion': {
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '8px 4px !important',
              width: '100%'
            },
            '& .fc-agenda-day-header': {
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              lineHeight: 1.25
            },
            '& .fc-agenda-day-header-date': {
              fontSize: '0.85rem',
              fontWeight: 600,
              color: 'var(--mui-palette-text-primary)',
              whiteSpace: 'nowrap'
            },
            '& .fc-day-today .fc-agenda-day-header-date': {
              color: 'var(--mui-palette-primary-main)'
            },
            '& .fc-agenda-day-header-count': {
              fontSize: '0.72rem',
              fontWeight: 400,
              color: 'var(--mui-palette-text-secondary)',
              whiteSpace: 'nowrap'
            },
            // Quitar fondo azul por defecto de los eventos en vistas de día y semana
            '& .fc-timegrid-event, & .fc-v-event': {
              backgroundColor: 'transparent !important',
              border: 'none !important',
              boxShadow: 'none !important',
              padding: '0 !important'
            },
            '& .fc-timegrid-event .fc-event-main, & .fc-v-event .fc-event-main': {
              backgroundColor: 'transparent !important',
              border: 'none !important',
              boxShadow: 'none !important',
              padding: '0 !important',
              height: '100% !important',
              width: '100% !important'
            },
            '& .fc-listMonth-view': {
              width: '100%',
              maxWidth: '100%',
              containerType: 'inline-size',
              containerName: 'agenda-list'
            },
            '& .fc-list-table': {
              width: '100% !important',
              tableLayout: 'fixed !important'
            },
            '& .fc-listMonth-view .fc-scroller': {
              overflowX: 'hidden !important'
            },
            // Encabezado compacto de columnas en vista Lista
            '& .fc-agenda-list-header': {
              position: 'sticky',
              top: 0,
              zIndex: 4,
              width: '100%',
              backgroundColor: 'var(--mui-palette-background-paper)',
              backgroundImage: 'linear-gradient(var(--mui-palette-action-hover), var(--mui-palette-action-hover))',
              borderTop: '1px solid var(--mui-palette-divider)',
              borderBottom: '1px solid var(--mui-palette-divider)',
              boxSizing: 'border-box'
            },
            '& .fc-agenda-header-grid': {
              display: 'grid',
              gridTemplateColumns: '112px minmax(160px, 1.85fr) minmax(115px, 0.9fr) minmax(135px, 1.15fr) 108px 90px',
              columnGap: '10px',
              alignItems: 'center',
              padding: '6px 10px',
              width: '100%',
              boxSizing: 'border-box'
            },
            '& .fc-agenda-header-cell': {
              fontSize: '0.72rem',
              fontWeight: 600,
              color: 'var(--mui-palette-text-secondary)',
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            },
            '& .fc-agenda-header-date': {
              paddingLeft: '24px'
            },
            '& .fc-agenda-header-status': {
              textAlign: 'center'
            },
            '& .fc-agenda-header-actions': {
              textAlign: 'right',
              paddingRight: '6px'
            },
            // Estilos compactos y responsivos para cada fila de evento en vista Lista
            '& .fc-list-event:hover .fc-agenda-event-cell': {
              backgroundColor: 'var(--mui-palette-action-hover)'
            },
            '& .fc-agenda-event-cell': {
              width: '100%',
              maxWidth: '100%',
              position: 'relative',
              padding: '6px 10px !important',
              verticalAlign: 'middle',
              boxSizing: 'border-box',
              transition: 'background-color 0.12s ease'
            },
            '& .fc-agenda-event-main': {
              display: 'grid',
              gridTemplateColumns: '112px minmax(160px, 1.85fr) minmax(115px, 0.9fr) minmax(135px, 1.15fr) 108px 90px',
              gridTemplateAreas: '"date client lab services status actions"',
              alignItems: 'center',
              columnGap: '10px',
              rowGap: '2px',
              width: '100%',
              minWidth: 0
            },
            '& .fc-agenda-date-col': {
              gridArea: 'date',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              minWidth: 0
            },
            '& .fc-agenda-date-text': {
              display: 'flex',
              flexDirection: 'column',
              gap: '1px',
              minWidth: 0
            },
            '& .fc-agenda-date-day': {
              fontSize: '0.75rem',
              lineHeight: 1.2,
              color: 'var(--mui-palette-text-secondary)',
              fontWeight: 500,
              whiteSpace: 'nowrap'
            },
            '& .fc-agenda-date-time': {
              fontSize: '0.78rem',
              lineHeight: 1.25,
              color: 'var(--mui-palette-text-primary)',
              fontWeight: 500,
              whiteSpace: 'nowrap'
            },
            '& .fc-agenda-client-col': {
              gridArea: 'client',
              display: 'flex',
              flexDirection: 'column',
              gap: '1px',
              minWidth: 0,
              overflow: 'hidden'
            },
            '& .fc-agenda-client-title': {
              fontSize: '0.8125rem',
              lineHeight: 1.3,
              color: 'var(--mui-palette-text-primary)',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '100%'
            },
            '& .fc-agenda-client-obra': {
              fontSize: '0.75rem',
              lineHeight: 1.25,
              color: 'var(--mui-palette-text-secondary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '100%'
            },
            '& .fc-agenda-lab-col': {
              gridArea: 'lab',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              minWidth: 0,
              overflow: 'hidden'
            },
            '& .fc-agenda-lab-dot': {
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              flexShrink: 0
            },
            '& .fc-agenda-lab-name': {
              fontSize: '0.78rem',
              lineHeight: 1.3,
              color: 'var(--mui-palette-text-primary)',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              minWidth: 0,
              flex: '0 1 auto'
            },
            '& .fc-agenda-lab-empty': {
              fontSize: '0.75rem',
              lineHeight: 1.3,
              color: 'var(--mui-palette-text-disabled)',
              fontStyle: 'italic',
              whiteSpace: 'nowrap'
            },
            '& .fc-agenda-services-col': {
              gridArea: 'services',
              display: 'flex',
              flexDirection: 'column',
              gap: '1px',
              minWidth: 0,
              overflow: 'hidden',
              alignItems: 'flex-start',
              justifyContent: 'center'
            },
            '& .fc-agenda-service-item': {
              fontSize: '0.75rem',
              lineHeight: 1.25,
              color: 'var(--mui-palette-primary-main)',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              width: '100%',
              minWidth: 0
            },
            '& .fc-agenda-service-second-row': {
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              width: '100%',
              minWidth: 0
            },
            '& .fc-agenda-service-second-row .fc-agenda-service-item': {
              width: 'auto',
              flex: '1 1 auto'
            },
            '& .fc-agenda-service-empty': {
              fontSize: '0.75rem',
              lineHeight: 1.25,
              color: 'var(--mui-palette-text-disabled)',
              fontStyle: 'italic',
              whiteSpace: 'nowrap'
            },
            '& .fc-agenda-extra-badge': {
              fontSize: '0.68rem',
              lineHeight: 1.1,
              fontWeight: 600,
              color: 'var(--mui-palette-text-secondary)',
              backgroundColor: 'var(--mui-palette-action-selected)',
              borderRadius: '10px',
              padding: '1px 5px',
              flexShrink: 0,
              whiteSpace: 'nowrap'
            },
            '& .fc-agenda-status-col': {
              gridArea: 'status',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 0,
              pointerEvents: 'auto'
            },
            '& .fc-agenda-status-pill': {
              display: 'inline-block',
              padding: '3px 9px',
              borderRadius: '12px',
              fontSize: '0.6875rem',
              fontWeight: 600,
              lineHeight: 1.2,
              textAlign: 'center',
              whiteSpace: 'normal',
              maxWidth: '100%'
            },
            '& .fc-agenda-actions-col': {
              gridArea: 'actions',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '2px',
              pointerEvents: 'auto'
            },
            '& .fc-agenda-action-btn': {
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '4px',
              color: 'var(--mui-palette-text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '50%',
              width: '28px',
              height: '28px',
              minWidth: '28px',
              transition: 'background-color 0.15s ease, color 0.15s ease',
              pointerEvents: 'auto !important',
              '&:hover:not(:disabled)': {
                backgroundColor: 'var(--mui-palette-action-hover)',
                color: 'var(--mui-palette-text-primary)'
              }
            },
            '& .fc-agenda-action-btn-disabled, & .fc-agenda-action-btn:disabled': {
              opacity: 0.32,
              cursor: 'not-allowed',
              color: 'var(--mui-palette-text-disabled)',
              '&:hover': {
                backgroundColor: 'transparent'
              }
            },
            // Contenedor mediano (laptops con ambos sidebars abiertos o tablets anchas): mantiene 1 sola fila compacta
            '@container agenda-list (max-width: 839px)': {
              '& .fc-agenda-header-grid': {
                gridTemplateColumns: '108px minmax(120px, 1.6fr) minmax(90px, 0.8fr) minmax(105px, 1.05fr) 92px 82px',
                columnGap: '8px',
                padding: '5px 8px'
              },
              '& .fc-agenda-event-cell': {
                padding: '5px 8px !important'
              },
              '& .fc-agenda-event-main': {
                gridTemplateColumns: '108px minmax(120px, 1.6fr) minmax(90px, 0.8fr) minmax(105px, 1.05fr) 92px 82px',
                columnGap: '8px'
              },
              '& .fc-agenda-status-pill': {
                fontSize: '0.65rem',
                padding: '2px 6px'
              },
              '& .fc-agenda-action-btn': {
                width: '26px',
                height: '26px',
                minWidth: '26px'
              }
            },
            // Reflow compacto en contenedores angostos (tablets, ventanas divididas, móviles)
            '@container agenda-list (max-width: 659px)': {
              '& .fc-agenda-list-header': {
                display: 'none'
              },
              '& .fc-agenda-event-cell': {
                padding: '7px 8px !important'
              },
              '& .fc-agenda-event-main': {
                gridTemplateColumns: 'minmax(128px, 150px) minmax(0, 1fr) auto',
                gridTemplateAreas: '"date status actions" "client client client" "lab services services"',
                alignItems: 'center',
                rowGap: '4px',
                columnGap: '8px'
              },
              '& .fc-agenda-client-col': {
                paddingLeft: '24px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-lab-col': {
                paddingLeft: '24px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-status-col': {
                justifyContent: 'flex-end'
              }
            },
            // Móviles muy angostos (< 420px)
            '@container agenda-list (max-width: 419px)': {
              '& .fc-agenda-event-main': {
                gridTemplateColumns: 'minmax(0, 1fr) auto',
                gridTemplateAreas: '"date actions" "client client" "lab status" "services services"',
                rowGap: '4px',
                columnGap: '6px'
              },
              '& .fc-agenda-services-col': {
                paddingLeft: '24px',
                boxSizing: 'border-box'
              }
            },
            // Fallback por media query para pantallas móviles
            '@media (max-width: 600px)': {
              '& .fc-agenda-list-header': {
                display: 'none'
              },
              '& .fc-agenda-event-cell': {
                padding: '7px 8px !important'
              },
              '& .fc-agenda-event-main': {
                gridTemplateColumns: 'minmax(128px, 150px) minmax(0, 1fr) auto',
                gridTemplateAreas: '"date status actions" "client client client" "lab services services"',
                alignItems: 'center',
                rowGap: '4px',
                columnGap: '8px'
              },
              '& .fc-agenda-client-col': {
                paddingLeft: '24px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-lab-col': {
                paddingLeft: '24px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-status-col': {
                justifyContent: 'flex-end'
              }
            },
            '@media (max-width: 420px)': {
              '& .fc-agenda-event-main': {
                gridTemplateColumns: 'minmax(0, 1fr) auto',
                gridTemplateAreas: '"date actions" "client client" "lab status" "services services"',
                rowGap: '4px',
                columnGap: '6px'
              },
              '& .fc-agenda-services-col': {
                paddingLeft: '24px',
                boxSizing: 'border-box'
              }
            },
            // Scroll horizontal suave en vistas Mes y Semana en pantallas angostas
            '@media (max-width: 767px)': {
              '& .fc-dayGridMonth-view, & .fc-timeGridWeek-view': {
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch'
              },
              '& .fc-dayGridMonth-view .fc-scrollgrid, & .fc-timeGridWeek-view .fc-scrollgrid': {
                minWidth: '640px'
              }
            },
            // Eliminar hover gris en eventos de todas las vistas y agregar cursor pointer
            '& .fc-daygrid-event:hover, & .fc-timegrid-event:hover, & .fc-h-event:hover': {
              backgroundColor: 'transparent !important',
              cursor: 'pointer !important'
            },
            '& .fc-daygrid-event, & .fc-timegrid-event, & .fc-h-event': {
              backgroundColor: 'transparent !important',
              border: 'none !important',
              marginBottom: '1px !important',
              cursor: 'pointer !important'
            },
            '& .fc-event-main': {
              backgroundColor: 'transparent !important',
              border: 'none !important'
            },
            // Reducir espaciado vertical entre eventos y acercar a bordes
            '& .fc-daygrid-day-events': {
              margin: '0 !important',
              padding: '2px !important'
            },
            '& .fc-daygrid-event-harness': {
              marginBottom: '0px !important',
              marginTop: '0px !important',
              marginLeft: '0px !important',
              marginRight: '0px !important'
            },
            '& .fc-daygrid-day-frame': {
              padding: '2px !important'
            },
            '& .fc-timeGridWeek-view .fc-timegrid-slot, & .fc-timeGridDay-view .fc-timegrid-slot': {
              height: '6rem !important'
            },
            '& .fc-dayGridMonth-view .fc-daygrid-day-frame': {
              cursor: 'pointer',
              transition: 'background-color 0.15s ease',
              '&:hover': {
                backgroundColor: alpha(theme.palette.primary.main, 0.04)
              }
            },
            '& .fc-dayGridMonth-view .fc-daygrid-day-top': {
              display: 'flex',
              flexDirection: 'row !important',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%'
            },
            '& .fc-dayGridMonth-view .fc-day-add-btn': {
              display: soloLectura ? 'none' : 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '22px',
              height: '22px',
              padding: 0,
              border: 'none',
              borderRadius: '4px',
              backgroundColor: 'transparent',
              color: theme.palette.primary.main,
              cursor: 'pointer',
              opacity: 0,
              pointerEvents: 'none',
              transition: 'opacity 0.15s ease, background-color 0.15s ease',
              '& i': {
                fontSize: '0.95rem',
                lineHeight: 1
              },
              '&:hover': {
                backgroundColor: alpha(theme.palette.primary.main, 0.12)
              }
            },
            '& .fc-dayGridMonth-view .fc-daygrid-day:hover .fc-day-add-btn, & .fc-dayGridMonth-view .fc-day-add-btn:focus-visible': {
              opacity: 1,
              pointerEvents: 'auto'
            },
            ...(!soloLectura
              ? {
                  '& .fc-timeGridWeek-view .fc-timegrid-slot-lane, & .fc-timeGridDay-view .fc-timegrid-slot-lane': {
                    cursor: 'pointer',
                    transition: 'background-color 0.12s ease',
                    '&:hover': {
                      backgroundColor: alpha(theme.palette.primary.main, 0.06)
                    }
                  },
                  '& .fc-timeGridWeek-view .fc-daygrid-day-frame, & .fc-timeGridDay-view .fc-daygrid-day-frame': {
                    cursor: 'pointer',
                    transition: 'background-color 0.12s ease',
                    '&:hover': {
                      backgroundColor: alpha(theme.palette.primary.main, 0.05)
                    }
                  }
                }
              : {}),
            '& .fc-daygrid-day-top': {
              marginBottom: '2px !important'
            },
            '& .fc .fc-dayGridMonth-view .fc-daygrid-event, & .fc .fc-dayGridMonth-view .fc-daygrid-event-harness .fc-event, & .fc .fc-dayGridMonth-view .fc-daygrid-event-harness:not(:last-of-type) .fc-event, & .fc .fc-popover .fc-daygrid-event, & .fc .fc-popover .fc-daygrid-event-harness .fc-event, & .fc .fc-popover .fc-daygrid-event-harness:not(:last-of-type) .fc-event': {
              margin: '0 0 3px 0 !important',
              padding: '0 !important',
              borderRadius: '6px !important',
              border: 'none !important',
              backgroundColor: 'transparent !important',
              display: 'block',
              width: '100%'
            },
            '& .fc .fc-dayGridMonth-view .fc-daygrid-event .fc-event-main, & .fc .fc-popover .fc-daygrid-event .fc-event-main': {
              padding: '0 !important',
              width: '100%'
            },
            '& .fc-popover-body': {
              maxHeight: '340px',
              overflowY: 'auto'
            },
            // Estilos para vistas de semana y día (timegrid)
            '& .fc-timegrid-event-harness': {
              margin: '0 !important',
              padding: '1px 2px !important'
            },
            '& .fc-timegrid-col-events': {
              padding: '0 1px !important'
            },
            '& .fc-timegrid-event': {
              margin: '0 !important',
              border: 'none !important',
              borderRadius: '6px !important',
              overflow: 'hidden'
            },
            '& .fc-timeGridWeek-view .fc-timegrid-event, & .fc-timeGridDay-view .fc-timegrid-event': {
              margin: '0 !important',
              border: 'none !important',
              borderRadius: '6px !important'
            },
            '& .fc-timeGridWeek-view .fc-timegrid-event .fc-event-main, & .fc-timeGridDay-view .fc-timegrid-event .fc-event-main': {
              padding: '0 !important',
              margin: '0 !important',
              border: 'none !important',
              borderRadius: '6px !important',
              height: '100% !important',
              width: '100% !important'
            },
            // Sección superior "Sin horario" (allDay) en vistas de semana y día
            '& .fc-timegrid .fc-timegrid-axis.fc-scrollgrid-shrink .fc-timegrid-axis-frame': {
              padding: '8px 4px',
              alignItems: 'center',
              justifyContent: 'center'
            },
            '& .fc-timegrid .fc-timegrid-axis.fc-scrollgrid-shrink .fc-timegrid-axis-cushion': {
              textTransform: 'none !important',
              textAlign: 'center',
              whiteSpace: 'normal !important',
              fontSize: '0.72rem',
              fontWeight: 500,
              lineHeight: 1.25,
              color: 'var(--mui-palette-text-secondary) !important'
            },
            '& .fc-timegrid .fc-daygrid-body table': {
              tableLayout: 'fixed !important'
            },
            '& .fc-timegrid .fc-daygrid-day': {
              padding: '0 !important',
              verticalAlign: 'top'
            },
            '& .fc-timegrid .fc-daygrid-day-frame': {
              padding: '4px !important',
              minHeight: '42px',
              overflow: 'hidden'
            },
            '& .fc-timegrid .fc-daygrid-day-top, & .fc-timegrid .fc-daygrid-day-bottom': {
              display: 'none !important',
              margin: '0 !important'
            },
            '& .fc-timegrid .fc-daygrid-day-events': {
              margin: '0 !important',
              padding: '0 !important',
              minHeight: '34px !important',
              maxHeight: '168px',
              overflowY: 'auto',
              overflowX: 'hidden',
              boxSizing: 'border-box',
              scrollbarWidth: 'thin',
              '&::-webkit-scrollbar': {
                width: '5px',
                height: '5px'
              },
              '&::-webkit-scrollbar-thumb': {
                backgroundColor: 'rgba(0, 0, 0, 0.22)',
                borderRadius: '4px'
              },
              '&::before, &::after': {
                display: 'none !important',
                content: 'none'
              }
            },
            '& .fc-timeGridWeek-view .fc-daygrid-day-events': {
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              paddingRight: '2px !important'
            },
            '& .fc-timeGridWeek-view .fc-daygrid-event-harness': {
              width: '100%',
              flexShrink: 0
            },
            '& .fc-timeGridDay-view .fc-daygrid-day-events': {
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'stretch',
              gap: '6px',
              maxHeight: '184px'
            },
            '& .fc-timeGridDay-view .fc-daygrid-event-harness': {
              flex: '0 1 225px',
              minWidth: 'min(185px, 100%)',
              maxWidth: '260px'
            },
            '& .fc-timegrid .fc-daygrid-event-harness': {
              margin: '0 !important',
              minWidth: 0,
              maxWidth: '100%'
            },
            '& .fc .fc-timegrid .fc-daygrid-event, & .fc .fc-timegrid .fc-daygrid-event-harness .fc-event, & .fc .fc-timegrid .fc-daygrid-event-harness:not(:last-of-type) .fc-event, & .fc .fc-timegrid .fc-h-event': {
              margin: '0 !important',
              marginBottom: '0 !important',
              padding: '0 !important',
              border: 'none !important',
              backgroundColor: 'transparent !important',
              borderRadius: '6px !important',
              width: '100%',
              height: '100%',
              display: 'block'
            },
            '& .fc-timegrid .fc-daygrid-event .fc-event-main': {
              padding: '0 !important',
              width: '100%',
              height: '100%'
            },
            '& .fc-agenda-card': {
              borderWidth: '1px',
              borderStyle: 'solid',
              borderLeftWidth: '3px',
              borderRadius: '6px',
              padding: '4px 6px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '2px',
              width: '100%',
              minWidth: 0,
              boxSizing: 'border-box',
              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
              color: 'var(--mui-palette-text-primary)',
              overflow: 'hidden',
              transition: 'box-shadow 0.15s ease',
              '&:hover': {
                boxShadow: '0 2px 6px rgba(0, 0, 0, 0.1)'
              }
            },
            '& .fc-agenda-card-body': {
              display: 'flex',
              flexDirection: 'column',
              gap: '1px',
              minWidth: 0,
              minHeight: 0,
              overflow: 'hidden'
            },
            '& .fc-agenda-card--month': {
              padding: '4px 6px',
              gap: '2px'
            },
            '& .fc-agenda-card--timed': {
              height: '100%',
              containerType: 'inline-size',
              containerName: 'agenda-card'
            },
            '& .fc-timeGridDay-view .fc-agenda-card--timed': {
              padding: '5px 8px'
            },
            '& .fc-timeGridWeek-view .fc-agenda-card--timed': {
              padding: '3px 5px'
            },
            '& .fc-sin-horario-card': {
              height: '100%'
            },
            '& .fc-timeGridDay-view .fc-sin-horario-card': {
              padding: '6px 9px',
              gap: '3px'
            },
            '& .fc-agenda-card-status-short': {
              display: 'none'
            },
            '@container agenda-card (max-width: 88px)': {
              '& .fc-agenda-card-time-end, & .fc-agenda-card-status-dot, & .fc-agenda-card-status-full': {
                display: 'none'
              },
              '& .fc-agenda-card-status-short': {
                display: 'inline'
              },
              '& .fc-agenda-card-status': {
                padding: '1px 4px'
              }
            },
            '& .fc-sin-horario-header': {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '4px',
              minWidth: 0
            },
            '& .fc-sin-horario-label': {
              fontSize: '0.66rem',
              fontWeight: 700,
              lineHeight: 1.2,
              color: 'var(--mui-palette-text-primary)',
              whiteSpace: 'nowrap'
            },
            '& .fc-timeGridDay-view .fc-sin-horario-label': {
              fontSize: '0.73rem'
            },
            '& .fc-sin-horario-menu-btn': {
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              border: 'none',
              background: 'transparent',
              color: 'var(--mui-palette-text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
              flexShrink: 0,
              pointerEvents: 'auto !important',
              transition: 'background-color 0.15s ease, color 0.15s ease',
              '&:hover': {
                backgroundColor: 'var(--mui-palette-action-hover)',
                color: 'var(--mui-palette-text-primary)'
              }
            },
            '& .fc-sin-horario-title': {
              fontSize: '0.68rem',
              fontWeight: 600,
              lineHeight: 1.2,
              color: 'var(--mui-palette-text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            },
            '& .fc-timeGridDay-view .fc-sin-horario-title': {
              fontSize: '0.75rem',
              lineHeight: 1.25
            },
            '& .fc-sin-horario-comuna': {
              fontSize: '0.64rem',
              fontWeight: 400,
              lineHeight: 1.2,
              color: 'var(--mui-palette-text-secondary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            },
            '& .fc-timeGridDay-view .fc-sin-horario-comuna': {
              fontSize: '0.71rem'
            },
            '& .fc-sin-horario-footer': {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '4px',
              marginTop: '2px',
              minWidth: 0
            },
            '& .fc-sin-horario-lab': {
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              minWidth: 0,
              overflow: 'hidden',
              flex: '1 1 auto'
            },
            '& .fc-sin-horario-lab-dot': {
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              flexShrink: 0
            },
            '& .fc-sin-horario-lab-name': {
              fontSize: '0.62rem',
              fontWeight: 500,
              lineHeight: 1.2,
              color: 'var(--mui-palette-text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            },
            '& .fc-sin-horario-lab-empty': {
              color: 'var(--mui-palette-text-secondary)'
            },
            '& .fc-timeGridDay-view .fc-sin-horario-lab-name': {
              fontSize: '0.69rem'
            },
            '& .fc-sin-horario-status': {
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              padding: '1px 5px',
              borderRadius: '10px',
              fontSize: '0.6rem',
              fontWeight: 600,
              lineHeight: 1.2,
              flexShrink: 0,
              whiteSpace: 'nowrap'
            },
            '& .fc-timeGridDay-view .fc-sin-horario-status': {
              fontSize: '0.67rem',
              padding: '1px 6px',
              lineHeight: 1.25
            },
            '& .fc-sin-horario-status-dot': {
              width: '5px',
              height: '5px',
              borderRadius: '50%',
              flexShrink: 0
            },
            '@media (max-width: 600px)': {
              '& .fc-timeGridDay-view .fc-daygrid-event-harness': {
                flex: '1 1 100%',
                minWidth: 0,
                maxWidth: '100%'
              }
            }
          })}>
            {/* Cabecera principal: título, tarjetas KPI y controles */}
            <Box sx={{ borderBottom: theme => `1px solid ${theme.palette.divider}`, pb: 2, mb: 1.5 }}>
              {/* Fila superior: título + botones de acción */}
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: { xs: 'flex-start', sm: 'center' },
                  flexWrap: 'wrap',
                  gap: 1.5,
                  mb: 2
                }}
              >
                <Box>
                  <Typography variant='h5' sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                    Agenda
                  </Typography>
                  <Typography variant='body2' color='text.secondary'>
                    Planificación y programación de visitas en terreno
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                  {!props.lgAbove && props.handleLeftSidebarToggle && (
                    <Button
                      variant='outlined'
                      size='small'
                      color='primary'
                      onClick={props.handleLeftSidebarToggle}
                      startIcon={<i className='ri-filter-3-line' />}
                    >
                      Filtros{props.activeFiltersCount ? ` (${props.activeFiltersCount})` : ''}
                    </Button>
                  )}
                  {!props.lgAbove && !soloLectura && (
                    <Button
                      variant='contained'
                      size='small'
                      color='primary'
                      onClick={handleAddEventSidebarToggleInternal}
                      startIcon={<i className='ri-add-line' />}
                    >
                      Añadir Cita
                    </Button>
                  )}
                  {currentView === 'listMonth' && (
                    <Button
                      disabled={soloLectura}
                      variant='outlined'
                      size='small'
                      color='primary'
                      startIcon={<i className='ri-file-list-3-line'></i>}
                      endIcon={<i className='ri-arrow-down-s-line'></i>}
                      onClick={handleReportsMenuOpen}
                    >
                      Reportes
                    </Button>
                  )}
                </Box>
              </Box>
              {/* Fila de tarjetas KPI */}
              <Box sx={{ mb: 2.5 }}>
                <AgendaSummaryCards
                  stats={summaryStats}
                  activeFilter={activeKpiFilter}
                  onToggleFilter={handleToggleKpiFilter}
                />
              </Box>
              {/* Fila inferior: selección masiva a la izquierda y pastillas de estado a la derecha */}
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 1,
                  pt: 2,
                  borderTop: theme => `1px solid ${theme.palette.divider}`
                }}
              >
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Button
                    disabled={soloLectura}
                    variant='text'
                    size='small'
                    color='primary'
                    onClick={handleSelectAll}
                    startIcon={<i className={`ri-${selectAll ? 'checkbox-fill' : 'checkbox-blank-line'}`}></i>}
                    sx={{ px: 0.5, fontWeight: 500, fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                  >
                    Seleccionar todo
                  </Button>
                  {selectedEvents.length > 0 && (
                    <Typography variant='body2' color='text.secondary'>
                      {selectedEvents.length} evento{selectedEvents.length !== 1 ? 's' : ''} seleccionado
                      {selectedEvents.length !== 1 ? 's' : ''}
                    </Typography>
                  )}
                  {selectedEvents.length > 1 && (
                    <Button
                      disabled={soloLectura}
                      variant='contained'
                      size='small'
                      color='primary'
                      startIcon={<i className='ri-edit-line'></i>}
                      onClick={handleEditSelected}
                    >
                      Editar ({selectedEvents.length})
                    </Button>
                  )}
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    gap: 0.75,
                    flexWrap: 'wrap',
                    justifyContent: { xs: 'flex-start', lg: 'flex-end' }
                  }}
                >
                  {/* Pastilla TODAS */}
                  <Box
                    onClick={() => {
                      const newFilters = { ...visibleStatusFilters }
                      if (visibleStatusFilters.TODOS && activeKpiFilter === null) {
                        newFilters.TODOS = false
                        newFilters.CREADA = true
                        newFilters.AGENDADA = true
                        newFilters.COMPLETADA = false
                        newFilters.SUSPENDIDA = false
                        newFilters.SUSPENDIDA_TERRENO = false
                        newFilters.ELIMINADA = false
                      } else {
                        Object.keys(newFilters).forEach(key => {
                          newFilters[key as keyof VisibleStatusFiltersType] = key === 'TODOS'
                        })
                      }
                      handleVisibleFilterStatus(newFilters)
                    }}
                    sx={theme => {
                      const isActive = activeKpiFilter === null && visibleStatusFilters.TODOS
                      return {
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.65,
                        px: { xs: 1.5, lg: 1.25, xl: 1.5 },
                        py: 0.4,
                        fontSize: { xs: '0.78rem', lg: '0.74rem', xl: '0.78rem' },
                        whiteSpace: 'nowrap',
                        borderRadius: '999px',
                        cursor: 'pointer',
                        backgroundColor: isActive ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
                        border: '1px solid',
                        borderColor: isActive ? theme.palette.primary.main : theme.palette.divider,
                        color: isActive ? theme.palette.primary.main : theme.palette.text.secondary,
                        transition: 'all 0.2s',
                        fontWeight: isActive ? 600 : 500,
                        '&:hover': {
                          backgroundColor: alpha(theme.palette.primary.main, 0.08),
                          borderColor: theme.palette.primary.main,
                          color: theme.palette.primary.main
                        }
                      }
                    }}
                  >
                    <Box
                      component='span'
                      sx={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        backgroundColor: activeKpiFilter === null && visibleStatusFilters.TODOS ? '#1976d2' : '#757575'
                      }}
                    />
                    Todas
                  </Box>
                  {/* Pastillas de estado visibles */}
                  {(['CREADA', 'AGENDADA', 'COMPLETADA', 'SUSPENDIDA', 'SUSPENDIDA_TERRENO', 'ELIMINADA'] as VisibleStatusType[]).map(status => {
                    const statusLabels: Record<VisibleStatusType, string> = {
                      CREADA: 'Creada',
                      AGENDADA: 'Agendada',
                      COMPLETADA: 'Completada',
                      SUSPENDIDA: 'Suspendida',
                      SUSPENDIDA_TERRENO: 'Suspendida Terreno',
                      ELIMINADA: 'Eliminada'
                    }
                    const pillDotColors: Record<VisibleStatusType, string> = {
                      CREADA: STATUS_FILTER_COLORS.CREADA,
                      AGENDADA: STATUS_FILTER_COLORS.AGENDADA,
                      COMPLETADA: STATUS_FILTER_COLORS.COMPLETADA,
                      SUSPENDIDA: STATUS_FILTER_COLORS.SUSPENDIDA,
                      SUSPENDIDA_TERRENO: STATUS_FILTER_COLORS.SUSPENDIDA_TERRENO,
                      ELIMINADA: STATUS_FILTER_COLORS.ELIMINADA
                    }
                    const isAllActive = activeKpiFilter === null && visibleStatusFilters.TODOS
                    const isActive = activeKpiFilter === null && visibleStatusFilters[status]
                    return (
                      <Box
                        key={status}
                        onClick={() => {
                          if (isAllActive) {
                            return
                          }
                          if (activeKpiFilter !== null) {
                            handleVisibleFilterStatus({
                              TODOS: false,
                              CREADA: status === 'CREADA',
                              AGENDADA: status === 'AGENDADA',
                              COMPLETADA: status === 'COMPLETADA',
                              SUSPENDIDA: status === 'SUSPENDIDA',
                              SUSPENDIDA_TERRENO: status === 'SUSPENDIDA_TERRENO',
                              ELIMINADA: status === 'ELIMINADA'
                            })
                            return
                          }
                          handleVisibleFilterStatus({
                            ...visibleStatusFilters,
                            [status]: !visibleStatusFilters[status]
                          })
                        }}
                        sx={theme => ({
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.65,
                          px: { xs: 1.5, lg: 1.25, xl: 1.5 },
                          py: 0.4,
                          fontSize: { xs: '0.78rem', lg: '0.74rem', xl: '0.78rem' },
                          whiteSpace: 'nowrap',
                          borderRadius: '999px',
                          cursor: isAllActive ? 'not-allowed' : 'pointer',
                          backgroundColor: isActive ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
                          border: '1px solid',
                          borderColor: isActive ? theme.palette.primary.main : theme.palette.divider,
                          color: isActive ? theme.palette.primary.main : theme.palette.text.secondary,
                          opacity: isAllActive ? 0.5 : 1,
                          fontWeight: isActive ? 600 : 500,
                          transition: 'all 0.2s',
                          '&:hover': isAllActive
                            ? {}
                            : {
                                backgroundColor: alpha(theme.palette.primary.main, 0.08),
                                borderColor: theme.palette.primary.main,
                                color: theme.palette.primary.main
                              }
                        })}
                      >
                        <Box
                          component='span'
                          sx={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            backgroundColor: pillDotColors[status]
                          }}
                        />
                        {statusLabels[status]}
                      </Box>
                    )
                  })}
                </Box>
              </Box>
            </Box>
            <FullCalendar
              key={calendarKey}
              ref={calendarRef}
              {...calendarOptions}
              customButtons={{
                prev: {
                  hint: 'Anterior',
                  click: () => handleNavigatePeriod(-1)
                },
                next: {
                  hint: 'Siguiente',
                  click: () => handleNavigatePeriod(1)
                },
                addEventButton: {
                  text: 'Agregar Evento',
                  click: handleAddEventSidebarToggleInternal
                },
                todayButton: {
                  text: 'Hoy',
                  click: handleTodayClick
                }
              }}
            />
            {currentView !== 'listMonth' &&
              calendarSubheaderContainer &&
              createPortal(
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    mb: 1.5
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant='body2' color='text.secondary' sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                      Colorear por
                    </Typography>
                    <Select
                      size='small'
                      value={colorBy}
                      data-testid='agenda-color-by'
                      inputProps={{ 'aria-label': 'Colorear visitas por' }}
                      onChange={e => setColorBy(e.target.value as CalendarColorBy)}
                      sx={{
                        minWidth: 175,
                        fontSize: '0.8125rem',
                        '& .MuiSelect-select': {
                          py: 0.55,
                          px: 1.5
                        }
                      }}
                    >
                      <MenuItem value='laboratorista'>Laboratorista</MenuItem>
                      <MenuItem value='sectorComercial'>Sector Comercial</MenuItem>
                      <MenuItem value='estado'>Estado</MenuItem>
                    </Select>
                  </Box>
                  <Typography
                    variant='body2'
                    color='text.secondary'
                    data-testid='agenda-calendar-total-count'
                    sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}
                  >
                    {formatVisitasCount(visibleViewVisitsCount)}
                  </Typography>
                </Box>,
                calendarSubheaderContainer
              )}
            {currentView !== 'listMonth' && (
              <Box
                data-testid='agenda-color-legend'
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 2,
                  pt: 1.5,
                  mt: 1.5,
                  borderTop: theme => `1px solid ${theme.palette.divider}`
                }}
              >
                {colorBy === 'laboratorista' ? (
                  <>
                    {calendarLabLegend.labs.map(lab => (
                      <Box key={lab.key} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          component='span'
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: lab.color,
                            flexShrink: 0
                          }}
                        />
                        <Typography variant='caption' color='text.secondary' sx={{ fontSize: '0.75rem' }}>
                          {lab.name}
                        </Typography>
                      </Box>
                    ))}
                    {(calendarLabLegend.hasUnassigned || calendarLabLegend.labs.length === 0) && (
                      <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          component='span'
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: UNASSIGNED_LAB_COLOR,
                            flexShrink: 0
                          }}
                        />
                        <Typography variant='caption' color='text.secondary' sx={{ fontSize: '0.75rem' }}>
                          Sin asignar
                        </Typography>
                      </Box>
                    )}
                    <Typography variant='caption' color='text.disabled' sx={{ fontSize: '0.75rem' }}>
                      · Estado en etiqueta
                    </Typography>
                  </>
                ) : colorBy === 'sectorComercial' ? (
                  <>
                    {calendarSectorLegend.sectors.map(sector => (
                      <Box key={sector.label} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          component='span'
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: sector.color,
                            flexShrink: 0
                          }}
                        />
                        <Typography variant='caption' color='text.secondary' sx={{ fontSize: '0.75rem' }}>
                          {sector.label}
                        </Typography>
                      </Box>
                    ))}
                    {(calendarSectorLegend.hasSinSector || calendarSectorLegend.sectors.length === 0) && (
                      <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          component='span'
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: UNASSIGNED_LAB_COLOR,
                            flexShrink: 0
                          }}
                        />
                        <Typography variant='caption' color='text.secondary' sx={{ fontSize: '0.75rem' }}>
                          Sin sector comercial
                        </Typography>
                      </Box>
                    )}
                    <Typography variant='caption' color='text.disabled' sx={{ fontSize: '0.75rem' }}>
                      · Estado en etiqueta
                    </Typography>
                  </>
                ) : (
                  <>
                    {VISIBLE_STATUS_LEGEND.map(item => (
                      <Box key={item.key} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          component='span'
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: item.color,
                            flexShrink: 0
                          }}
                        />
                        <Typography variant='caption' color='text.secondary' sx={{ fontSize: '0.75rem' }}>
                          {item.label}
                        </Typography>
                      </Box>
                    ))}
                    <Typography variant='caption' color='text.disabled' sx={{ fontSize: '0.75rem' }}>
                      · Color por estado
                    </Typography>
                  </>
                )}
              </Box>
            )}
            {currentView === 'listMonth' && (
              <AgendaListView
                events={filteredEvents}
                groupBy={listGroupBy}
                onGroupByChange={setListGroupBy}
                selectedEventIds={selectedEventIds}
                soloLectura={soloLectura}
                statusColors={statusColors}
                onToggleEventSelection={handleSelectEvent}
                onToggleGroupSelection={handleToggleGroupSelection}
                onViewEvent={handleViewEvent}
                onAssignLaboratorista={eventId => {
                  setSelectedEventId(eventId)
                  setAsignarLaboratoristaOpen(true)
                }}
                onOpenEventMenu={(eventId, estado, anchorEl) => {
                  setSelectedEventId(eventId)
                  setSelectedEventEstado(estado)
                  setEventMenuAnchorEl(anchorEl)
                }}
              />
            )}
          </Box>
        </CardContent>
      </Card>

      <EventPreview open={previewOpen} onClose={handleClosePreview} event={selectedEventForView} />
      <EditEventSidebar
        editEventSidebarOpen={editEventSidebarOpen}
        handleEditEventSidebarToggle={handleEditEventSidebarToggle}
        selectedEvent={selectedEventForView}
      />
      <DuplicateEventSidebar
        duplicateEventSidebarOpen={duplicateEventSidebarOpen}
        handleDuplicateEventSidebarToggle={handleDuplicateEventSidebarToggle}
        selectedEvent={selectedEventForView}
      />
      <AddEventSidebar
        addEventSidebarOpen={props.addEventSidebarOpen}
        handleAddEventSidebarToggle={handleAddEventSidebarToggleInternal}
        initialStartDate={prefilledAddSlot?.start || null}
        initialEndDate={prefilledAddSlot?.end || null}
      />
      <AsignarLaboratoristaModal
        open={asignarLaboratoristaOpen}
        onClose={() => {
          setAsignarLaboratoristaOpen(false)
          setSelectedEventId(null)
        }}
        eventId={selectedEventId}
        onAssign={selectedEventId ? handleAssignLaboratoristas : handleBulkAssignLaboratoristas}
        isBulkEdit={!selectedEventId && selectedEvents.length > 1}
      />
      <ReprogramarEventoModal
        open={reprogramarModalOpen}
        onClose={() => {
          setReprogramarModalOpen(false)
          setSelectedEventId(null)
          setSelectedEventDates({ start: null, end: null })
        }}
        eventId={selectedEventId}
        onReprogramar={selectedEventId ? handleReprogramarEvento : handleBulkReprogramar}
        fechaInicioActual={selectedEventDates.start || undefined}
        fechaFinActual={selectedEventDates.end || undefined}
        isBulkEdit={!selectedEventId && selectedEvents.length > 1}
        selectedEvents={selectedEvents}
        events={events}
      />
      <CambiarEstadoModal
        open={cambiarEstadoModalOpen}
        onClose={() => {
          setCambiarEstadoModalOpen(false)
          setSelectedEventId(null)
          setSelectedEventData(null)
        }}
        eventId={selectedEventId}
        estadoActual={selectedEventEstado}
        onCambiarEstado={selectedEventId ? handleCambiarEstado : handleBulkCambiarEstado}
        isBulkEdit={!selectedEventId && selectedEvents.length > 1}
        eventData={selectedEventData}
      />

      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        aria-labelledby='alert-dialog-title'
        aria-describedby='alert-dialog-description'
      >
        <DialogTitle id='alert-dialog-title'>
          {selectedEventId ? '¿Eliminar evento?' : (selectedEvents.length > 1 ? '¿Eliminar eventos seleccionados?' : '¿Eliminar evento?')}
        </DialogTitle>
        <DialogContent>
          <DialogContentText id='alert-dialog-description'>
            {selectedEventId
              ? '¿Estás seguro de que deseas eliminar este evento? Esta acción no se puede deshacer.'
              : (selectedEvents.length > 1
                ? `¿Estás seguro de que deseas eliminar los ${selectedEvents.length} eventos seleccionados? Esta acción no se puede deshacer.`
                : '¿Estás seguro de que deseas eliminar este evento? Esta acción no se puede deshacer.')}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button disabled={soloLectura} onClick={() => setDeleteDialogOpen(false)}>Cancelar</Button>
          <Button
            disabled={soloLectura}
            onClick={selectedEventId ? handleEliminarEvento : (selectedEvents.length > 1 ? handleBulkEliminar : handleEliminarEvento)}
            color='error'
            variant='contained'
            autoFocus
          >
            Eliminar
          </Button>
        </DialogActions>
      </Dialog>

      <Menu
        anchorEl={eventMenuAnchorEl}
        open={Boolean(eventMenuAnchorEl)}
        onClose={handleEventMenuClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right'
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right'
        }}
      >
        <MenuItem
          onClick={() => handleMenuAction('editar')}
          disabled={!canEditAgendaVisita(selectedEventEstado)}
          sx={{
            opacity: !canEditAgendaVisita(selectedEventEstado) ? 0.5 : 1,
            cursor: !canEditAgendaVisita(selectedEventEstado) ? 'not-allowed' : 'pointer'
          }}
        >
          <i className='ri-edit-line' style={{ marginRight: '8px' }}></i>
          Editar
        </MenuItem>
        <MenuItem onClick={() => handleMenuAction('duplicar')}>
          <i className='ri-file-copy-line' style={{ marginRight: '8px' }}></i>
          Duplicar
        </MenuItem>
        <MenuItem
          onClick={() => handleMenuAction('asignarLaboratorista')}
          disabled={!isEstadoPermiteAsignacion(selectedEventEstado)}
          sx={{
            opacity: !isEstadoPermiteAsignacion(selectedEventEstado) ? 0.5 : 1,
            cursor: !isEstadoPermiteAsignacion(selectedEventEstado) ? 'not-allowed' : 'pointer'
          }}
        >
          <i className='ri-user-star-line' style={{ marginRight: '8px' }}></i>
          Asignar Laboratorista
        </MenuItem>
        <MenuItem
          onClick={() => handleMenuAction('reprogramar')}
          disabled={!isEstadoPermiteAsignacion(selectedEventEstado)}
          sx={{
            opacity: !isEstadoPermiteAsignacion(selectedEventEstado) ? 0.5 : 1,
            cursor: !isEstadoPermiteAsignacion(selectedEventEstado) ? 'not-allowed' : 'pointer'
          }}
        >
          <i className='ri-calendar-line' style={{ marginRight: '8px' }}></i>
          Reprogramar (Fecha / Hora)
        </MenuItem>
        <MenuItem onClick={() => handleMenuAction('cambiarEstado')}>
          <i className='ri-exchange-line' style={{ marginRight: '8px' }}></i>
          Cambiar Estado
        </MenuItem>
      </Menu>

      {/* Menú para edición masiva */}
      <Menu
        anchorEl={bulkEditMenuAnchorEl}
        open={Boolean(bulkEditMenuAnchorEl)}
        onClose={() => setBulkEditMenuAnchorEl(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right'
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right'
        }}
      >
        <MenuItem
          onClick={() => handleBulkMenuAction('reprogramar')}
          disabled={selectedEvents.some(selectedEvent => {
            const evento = events.find(e => String(e.id) === String(selectedEvent.id))
            const estado = evento?.extendedProps?.estado || 'AGENDADA'
            return estado !== 'CREADA' && estado !== 'AGENDADA'
          })}
          sx={{
            opacity: selectedEvents.some(selectedEvent => {
              const evento = events.find(e => String(e.id) === String(selectedEvent.id))
              const estado = evento?.extendedProps?.estado || 'AGENDADA'
              return estado !== 'CREADA' && estado !== 'AGENDADA'
            }) ? 0.5 : 1,
            cursor: selectedEvents.some(selectedEvent => {
              const evento = events.find(e => String(e.id) === String(selectedEvent.id))
              const estado = evento?.extendedProps?.estado || 'AGENDADA'
              return estado !== 'CREADA' && estado !== 'AGENDADA'
            }) ? 'not-allowed' : 'pointer'
          }}
        >
          <ListItemIcon>
            <i className='ri-calendar-line' style={{ fontSize: '1.25rem' }}></i>
          </ListItemIcon>
          <ListItemText>Reprogramar Eventos</ListItemText>
        </MenuItem>
        <MenuItem
          onClick={() => handleBulkMenuAction('asignarLaboratorista')}
          disabled={selectedEvents.some(selectedEvent => {
            const evento = events.find(e => String(e.id) === String(selectedEvent.id))
            return !isEstadoPermiteAsignacion(evento?.extendedProps?.estado)
          })}
          sx={{
            opacity: selectedEvents.some(selectedEvent => {
              const evento = events.find(e => String(e.id) === String(selectedEvent.id))
              return !isEstadoPermiteAsignacion(evento?.extendedProps?.estado)
            }) ? 0.5 : 1,
            cursor: selectedEvents.some(selectedEvent => {
              const evento = events.find(e => String(e.id) === String(selectedEvent.id))
              return !isEstadoPermiteAsignacion(evento?.extendedProps?.estado)
            }) ? 'not-allowed' : 'pointer'
          }}
        >
          <ListItemIcon>
            <i className='ri-user-star-line' style={{ fontSize: '1.25rem' }}></i>
          </ListItemIcon>
          <ListItemText>Asignar Laboratoristas</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => handleBulkMenuAction('cambiarEstado')}>
          <ListItemIcon>
            <i className='ri-exchange-line' style={{ fontSize: '1.25rem' }}></i>
          </ListItemIcon>
          <ListItemText>Cambiar Estado</ListItemText>
        </MenuItem>
        {/* <MenuItem onClick={() => handleBulkMenuAction('eliminar')} sx={{ color: 'error.main' }}>
          <ListItemIcon>
            <i className='ri-delete-bin-line' style={{ fontSize: '1.25rem', color: 'error.main' }}></i>
          </ListItemIcon>
          <ListItemText>Eliminar Eventos</ListItemText>
        </MenuItem> */}
      </Menu>

      {/* Menú para reportes */}
      <Menu
        anchorEl={reportsMenuAnchorEl}
        open={Boolean(reportsMenuAnchorEl)}
        onClose={handleReportsMenuClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right'
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right'
        }}
      >
        <MenuItem disabled={soloLectura} onClick={() => handleReportAction('exportarAgenda')}>
          <ListItemIcon>
            <i className='ri-file-excel-line' style={{ fontSize: '1.25rem' }}></i>
          </ListItemIcon>
          <ListItemText>Exportar Agenda</ListItemText>
        </MenuItem>
        <Tooltip title={agendaDiariaConfig.reason} arrow placement='left'>
          <span>
            <MenuItem
              onClick={() => handleReportAction('agendaDiaria')}
              disabled={!agendaDiariaConfig.enabled || soloLectura || generatingAgendaDiaria}
              sx={{
                opacity: agendaDiariaConfig.enabled ? 1 : 0.5,
                cursor: agendaDiariaConfig.enabled ? 'pointer' : 'not-allowed'
              }}
            >
              <ListItemIcon>
                <i
                  className='ri-calendar-check-line'
                  style={{ fontSize: '1.25rem', opacity: agendaDiariaConfig.enabled ? 1 : 0.5 }}
                ></i>
              </ListItemIcon>
              <ListItemText>
                {generatingAgendaDiaria ? 'Generando Agenda...' : 'Agenda Diaria Laboratorista'}
              </ListItemText>
            </MenuItem>
          </span>
        </Tooltip>
      </Menu>
      <Menu
        open={Boolean(slotMenuState)}
        onClose={handleSlotMenuClose}
        anchorReference='anchorPosition'
        anchorPosition={slotMenuState ? { top: slotMenuState.mouseY, left: slotMenuState.mouseX } : undefined}
      >
        {slotMenuState && (
          <Box sx={{ px: 2, py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant='caption' color='text.secondary' sx={{ display: 'block', fontWeight: 600 }}>
              {slotMenuState.start.toLocaleDateString('es-CL', {
                weekday: 'short',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
              })}
              {slotMenuState.allDay
                ? ' · Sin horario'
                : ` · ${formatEventTime(slotMenuState.start)} - ${formatEventTime(slotMenuState.end)}`}
            </Typography>
          </Box>
        )}
        <MenuItem onClick={handleCreateVisitaFromSlot} data-testid='slot-menu-create-visita'>
          <ListItemIcon>
            <i className='ri-add-circle-line' style={{ fontSize: '1.25rem' }}></i>
          </ListItemIcon>
          <ListItemText>Crear visita</ListItemText>
        </MenuItem>
      </Menu>

      <Snackbar
        open={openSnackbar}
        autoHideDuration={3000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert onClose={handleCloseSnackbar} severity={snackbarSeverity} sx={{ width: '100%' }}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </>
  )
}

export default Calendar
