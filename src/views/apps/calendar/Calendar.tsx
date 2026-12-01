import { useEffect, useState, useCallback, useRef } from 'react'

import { alpha } from '@mui/material/styles'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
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
import type { EventInput, CalendarOptions } from '@fullcalendar/core'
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
import { formatDateForBackend } from '@/utils/dateUtils'
import CambiarEstadoModal from './modals/CambiarEstadoModal'
import type { CalendarProps } from '@/types/apps/calendarTypes'
import { parseDateFromBackend } from '@/utils/dateUtils'
import { getInitials } from '@/utils/getInitials'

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
type VisibleStatusType = 'CREADA' | 'AGENDADA' | 'ELIMINADA' | 'COMPLETADA' | 'SUSPENDIDA'
type VisibleStatusFiltersType = Record<VisibleStatusType, boolean> & { TODOS: boolean }

interface EventInfo {
  event: {
    id: string | number
    title: string
    start: Date
    end: Date
    extendedProps: any
  }
  view: {
    type: string
  }
  timeText: string
}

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
  const overflowTooltipRef = useRef<HTMLDivElement | null>(null)
  const [eventMenuAnchorEl, setEventMenuAnchorEl] = useState<null | HTMLElement>(null)
  const [bulkEditMenuAnchorEl, setBulkEditMenuAnchorEl] = useState<null | HTMLElement>(null)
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
  const { hasPermission } = usePermissions()
  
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
    ELIMINADA: false,
    COMPLETADA: false,
    SUSPENDIDA: false
  })

  const [filteredEvents, setFilteredEvents] = useState<EventInput[]>([])
  const [calendarKey, setCalendarKey] = useState<number>(0)
  const [currentView, setCurrentView] = useState<string>('listMonth')
  const [calendarInitialDate, setCalendarInitialDate] = useState<Date>(() => {
    return props.selectedDate || (props.selectedDateRange?.start || new Date())
  })
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(() => {
    return props.selectedDate || (props.selectedDateRange?.start || new Date())
  })

  const { enqueueSnackbar } = useSnackbar()

  const hideOverflowTooltip = useCallback(() => {
    const tooltip = overflowTooltipRef.current
    if (tooltip) {
      tooltip.style.opacity = '0'
      tooltip.style.visibility = 'hidden'
    }
  }, [])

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
    }
  }, [hideOverflowTooltip])


  // Helper function to format date to YYYY-MM-DD in local timezone
  const formatDateToString = (date: Date): string => {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  // Helper function to format time for events
  const formatEventTime = (date: Date): string => {
    if (!date || isNaN(date.getTime())) return ''
    return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
  }

  // Helper function to get laboratorista initials
  const getLaboratoristaInitials = (asignados: any[]): string => {
    if (!asignados || asignados.length === 0) return ''
    const primerAsignado = asignados[0]
    const nombre = primerAsignado.user?.name || primerAsignado.user?.nombre || primerAsignado.nombre || ''
    return nombre ? getInitials(nombre) : ''
  }

  // Helper function to format status for display (replace underscores with spaces)
  const formatStatusForDisplay = (status: string): string => {
    if (!status) return 'AGENDADA'
    return status.replace(/_/g, ' ')
  }

  // Solo CREADA y AGENDADA permiten asignar laboratorista (y reprogramar)
  const isEstadoPermiteAsignacion = (status?: string): boolean => {
    const normalized = status || 'AGENDADA'
    return normalized === 'CREADA' || normalized === 'AGENDADA'
  }

  const getLabDotColor = (key: string): string => {
    const palette = ['#7c4dff', '#1976d2', '#00897b', '#e65100', '#c2185b', '#5e35b1', '#0288d1', '#2e7d32']
    let hash = 0
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0
    }
    return palette[Math.abs(hash) % palette.length]
  }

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
    props.handleAddEventSidebarToggle()
  }

  const handleEventMenuClose = () => {
    setEventMenuAnchorEl(null)
  }

  // Función para abrir el menú de opciones desde las vistas de semana/día
  const openEventMenu = useCallback((eventId: string) => {
    setSelectedEventId(eventId)
    const targetEvent = events.find(event => String(event.id) === String(eventId))
    setSelectedEventEstado(targetEvent?.extendedProps?.estado || 'AGENDADA')

    // Buscar el botón que fue clickeado
    const menuButton = document.querySelector(`[data-event-id="${eventId}"] .event-menu-button`) as HTMLElement | null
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
      case 'editar':
        const eventToEdit = events.find(event => String(event.id) === String(selectedEventId))

        if (eventToEdit) {
          setSelectedEventForView(eventToEdit)
          setEditEventSidebarOpen(true)
        }

        break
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
    setVisibleStatusFilters(filters)

    // Mapear los filtros visibles a los filtros completos
    const newStatusFilters: StatusFiltersType = {
      TODOS: filters.TODOS,
      CREADA: filters.CREADA,
      ELIMINADA: filters.ELIMINADA,
      AGENDADA: filters.AGENDADA,
      SUSPENDIDA: filters.SUSPENDIDA,
      SUSPENDIDA_TERRENO: filters.SUSPENDIDA, // Mapear SUSPENDIDA a ambos tipos de suspensión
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

  // Aplicar filtros cuando cambien los eventos o los filtros
  useEffect(() => {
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

    // Filtrar por cliente
    if (props.filters.cliente) {
      filtered = filtered.filter(event => {
        const eventClienteId = event.extendedProps?.clienteId
        return eventClienteId === props.filters.cliente?.clienteId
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

    // Filtrar por laboratoristas
    if (props.filters.laboratoristas.length > 0) {
      const laboratoristaIds = props.filters.laboratoristas.map(lab => lab.id)
      console.log('Filtros de laboratoristas (frontend):', laboratoristaIds)
      filtered = filtered.filter(event => {
        const eventAsignados = event.extendedProps?.asignados || []
        console.log('Evento asignados:', eventAsignados)
        const hasMatch = eventAsignados.some((asignado: any) => {
          // Los asignados vienen con estructura { user: { id: string } }
          const asignadoId = asignado.user?.id || asignado.id || asignado
          console.log('Comparando:', asignadoId, 'con:', laboratoristaIds)
          // Convertir ambos a string para comparación consistente
          return laboratoristaIds.includes(String(asignadoId))
        })
        console.log('Evento tiene coincidencia:', hasMatch)
        return hasMatch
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

    // Aplicar filtros de estado
    if (statusFilters.TODOS) {
      // Si "TODOS" está seleccionado, mostrar todos los eventos incluyendo eliminados
      // No aplicar ningún filtro de estado
    } else {
      // Aplicar filtros de estado
      filtered = filtered.filter(event => {
        const eventStatus = event.extendedProps?.estado || 'AGENDADA'

        // Verificar si algún filtro de estado está activo (excluyendo TODOS)
        const { TODOS, ...otherFilters } = statusFilters
        const algunFiltroActivo = Object.values(otherFilters).some(value => value)

        // Si no hay filtros activos, mostrar todos los eventos excepto eliminados
        if (!algunFiltroActivo) {
          return eventStatus !== 'ELIMINADA'
        }

        // Si hay filtros activos, aplicarlos (incluyendo ELIMINADA si está seleccionado)
        return statusFilters[eventStatus as StatusType]
      })
    }

    setFilteredEvents(filtered)

    // Limpiar eventos seleccionados cuando cambian las fechas
    if (props.selectedDate || (props.selectedDateRange && props.selectedDateRange.start && props.selectedDateRange.end)) {
      setSelectedEvents([])
      setSelectAll(false)
    }
  }, [props.selectedDate, props.selectedDateRange, props.filters, events, statusFilters])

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

  // Navegar el calendario cuando cambie la fecha seleccionada
  useEffect(() => {
    if (props.selectedDate && calendarRef.current) {
      const calendarApi = calendarRef.current.getApi()
      calendarApi.gotoDate(props.selectedDate)

      // Limpiar eventos seleccionados cuando cambia la fecha
      setSelectedEvents([])
      setSelectAll(false)
    }
  }, [props.selectedDate])

  // Actualizar la fecha inicial del calendario cuando cambien las fechas seleccionadas
  useEffect(() => {
    const targetDate = props.selectedDate || (props.selectedDateRange?.start || new Date())
    setCalendarInitialDate(targetDate)
    setCurrentCalendarDate(targetDate)
  }, [props.selectedDate, props.selectedDateRange?.start])

  const handleSelectAll = () => {
    setSelectAll(prev => {
      const newSelectAll = !prev

      if (newSelectAll) {
        // Solo seleccionar los eventos que están siendo mostrados actualmente en el DOM
        const visibleEventRows = document.querySelectorAll('.fc-list-event')
        const visibleEvents: SelectedEvent[] = []

        visibleEventRows.forEach(row => {
          const eventId = row.querySelector('.fc-list-event-title')?.getAttribute('data-event-id')
          if (eventId) {
            const event = filteredEvents.find(e => String(e.id) === eventId)
            if (event) {
              visibleEvents.push({
                id: eventId,
                title: event.title as string,
                start: event.start as string,
                end: event.end as string,
                laboratoristas: event.extendedProps?.asignados || []
              })
            }
          }
        })

        setSelectedEvents(visibleEvents)
      } else {
        setSelectedEvents([])
      }

      // Actualizar inmediatamente todos los botones de checkbox visibles
      setTimeout(() => {
        const checkboxButtons = document.querySelectorAll('.event-checkbox-button')
        checkboxButtons.forEach((button: Element) => {
          if (button instanceof HTMLElement) {
            if (newSelectAll) {
              button.style.backgroundColor = '#1976d2'
              button.innerHTML = `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="white"/>
                </svg>
              `
            } else {
              button.style.backgroundColor = 'transparent'
              button.innerHTML = ''
            }
          }
        })
      }, 0)

      return newSelectAll
    })
  }

  const handleSelectEvent = useCallback((eventId: string) => {
    setSelectedEvents(prevSelection => {
      const event = events.find(e => String(e.id) === String(eventId))

      if (!event) return prevSelection

      const isSelected = prevSelection.some(e => e.id === eventId)

      if (isSelected) {
        const newSelection = prevSelection.filter(e => e.id !== eventId)

        // Si no quedan eventos seleccionados, desactivar "Seleccionar Todo"
        if (newSelection.length === 0) {
          setSelectAll(false)
        }

        return newSelection
      } else {
        const newEvent = {
          id: String(eventId),
          title: event.title as string,
          start: event.start as string,
          end: event.end as string,
          laboratoristas: event.extendedProps?.asignados || []
        }

        const newSelection = [...prevSelection, newEvent]

        // Verificar si todos los eventos visibles están seleccionados para activar "Seleccionar Todo"
        setTimeout(() => {
          const visibleEventRows = document.querySelectorAll('.fc-list-event')
          const visibleEventIds = Array.from(visibleEventRows).map(row =>
            row.querySelector('.fc-list-event-title')?.getAttribute('data-event-id')
          ).filter(Boolean)

          const allVisibleSelected = visibleEventIds.length > 0 &&
            visibleEventIds.every(eventId => newSelection.some(event => event.id === eventId))

          if (allVisibleSelected && !selectAll) {
            setSelectAll(true)
          }
        }, 0)

        return newSelection
      }
    })
  }, [events, selectAll])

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

  // Actualizar los botones de checkbox cuando cambia selectedEvents
  useEffect(() => {
    const checkboxButtons = document.querySelectorAll('.event-checkbox-button')

    checkboxButtons.forEach((button: Element) => {
      if (button instanceof HTMLElement) {
        const row = button.closest('.fc-list-event')

        if (row instanceof HTMLElement) {
          const eventId = row.querySelector('.fc-list-event-title')?.getAttribute('data-event-id')

          if (eventId) {
            const isSelected = selectedEvents.some(event => event.id === eventId)
            if (isSelected) {
              button.style.backgroundColor = '#1976d2'
              button.innerHTML = `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="white"/>
                </svg>
              `
            } else {
              button.style.backgroundColor = 'transparent'
              button.innerHTML = ''
            }
          }
        }
      }
    })

    // También actualizar el checkbox de "Seleccionar Todo"
    const selectAllCheckbox = document.querySelector('.fc-list-day-checkbox input[type="checkbox"]')
    if (selectAllCheckbox instanceof HTMLInputElement) {
      // Verificar si todos los eventos visibles en el DOM están seleccionados
      const visibleEventRows = document.querySelectorAll('.fc-list-event')
      const visibleEventIds = Array.from(visibleEventRows).map(row =>
        row.querySelector('.fc-list-event-title')?.getAttribute('data-event-id')
      ).filter(Boolean)

      const allVisibleSelected = visibleEventIds.length > 0 &&
        visibleEventIds.every(eventId => selectedEvents.some(event => event.id === eventId))

      selectAllCheckbox.checked = allVisibleSelected
    }
  }, [selectedEvents, selectAll, filteredEvents])

  const handleEditSelected = (event: React.MouseEvent<HTMLElement>) => {
    if (selectedEvents.length === 0) return
    setBulkEditMenuAnchorEl(event.currentTarget)
  }

  const handleBulkMenuAction = (action: string) => {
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

      return {
        Fecha: fecha,
        'Hora Inicio': horaInicio,
        'Hora Fin': horaFin,
        Cliente: cliente,
        'Número de Obra': numeroObra,
        Obra: obra,
        Comuna: comuna,
        Estado: estado,
        Laboratoristas: laboratoristasText || 'Sin asignar',
        Servicios: serviciosText || 'Sin servicios'
      }
    })
  }

  // Función para verificar si se cumplen las condiciones para agenda diaria
  const canShowAgendaDiaria = () => {
    const hasLaboratoristaFilter = props.filters.laboratoristas.length > 0

    return hasLaboratoristaFilter
  }

  // Estado para controlar si la agenda diaria está disponible
  const [agendaDiariaEnabled, setAgendaDiariaEnabled] = useState(false)

  // useEffect para actualizar el estado cuando cambien los filtros
  useEffect(() => {
    setAgendaDiariaEnabled(canShowAgendaDiaria())
  }, [props.filters.laboratoristas])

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
          const ws = XLSX.utils.json_to_sheet(data)

          // Ajustar el ancho de las columnas
          const colWidths = [
            { wch: 12 }, // Fecha
            { wch: 10 }, // Hora Inicio
            { wch: 10 }, // Hora Fin
            { wch: 25 }, // Cliente
            { wch: 15 }, // Número de Obra
            { wch: 30 }, // Obra
            { wch: 15 }, // Comuna
            { wch: 12 }, // Estado
            { wch: 35 }, // Laboratoristas (más ancho para múltiples líneas)
            { wch: 50 }  // Servicios (más ancho para nombre + cantidad + observaciones)
          ]
          ws['!cols'] = colWidths

          // Ajustar la altura de las filas para mostrar correctamente los saltos de línea
          const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
          for (let row = range.s.r + 1; row <= range.e.r; row++) {
            const cellAddress = XLSX.utils.encode_cell({ r: row, c: 8 }) // Columna I (Laboratoristas)
            if (ws[cellAddress] && ws[cellAddress].v && ws[cellAddress].v.includes('\n')) {
              ws[cellAddress].s = ws[cellAddress].s || {}
              ws[cellAddress].s.alignment = ws[cellAddress].s.alignment || {}
              ws[cellAddress].s.alignment.wrapText = true
            }

            const cellAddressServicios = XLSX.utils.encode_cell({ r: row, c: 9 }) // Columna J (Servicios)
            if (ws[cellAddressServicios] && ws[cellAddressServicios].v) {
              ws[cellAddressServicios].s = ws[cellAddressServicios].s || {}
              ws[cellAddressServicios].s.alignment = ws[cellAddressServicios].s.alignment || {}
              ws[cellAddressServicios].s.alignment.wrapText = true
              // Ajustar altura de fila si hay múltiples servicios
              if (ws[cellAddressServicios].v.includes('\n')) {
                ws['!rows'] = ws['!rows'] || []
                ws['!rows'][row] = { hpt: 15 * (ws[cellAddressServicios].v.split('\n').length + 1) }
              }
            }
          }

          // Agregar la hoja al workbook
          XLSX.utils.book_append_sheet(wb, ws, 'Agenda')

          // Generar el archivo Excel
          const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'binary' })

          // Convertir a Blob y descargar
          const blob = new Blob([s2ab(wbout)], { type: 'application/octet-stream' })
          const fechaActual = new Date().toISOString().split('T')[0]
          const fileName = `agenda_${fechaActual}.xlsx`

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
        if (!agendaDiariaEnabled) {
          enqueueSnackbar('Para ver la agenda diaria debe filtrar por un laboratorista', {
            variant: 'warning'
          })
          return
        }

        // Obtener el laboratorista seleccionado
        const laboratoristaSeleccionado = props.filters.laboratoristas[0]
        const fechaSeleccionada = props.selectedDate

        console.log('Generando agenda diaria para:', {
          laboratorista: laboratoristaSeleccionado,
          fecha: fechaSeleccionada
        })

        // Aquí iría la lógica para generar la agenda diaria del laboratorista
        const nombreLaboratorista = laboratoristaSeleccionado?.name || 'el laboratorista seleccionado'
        const fechaFormateada = fechaSeleccionada ? new Date(fechaSeleccionada).toLocaleDateString('es-ES') : 'fecha seleccionada'

        try {
          // Obtener los datos de la agenda para el laboratorista y fecha seleccionados
          const agendaData = {
            laboratorista: laboratoristaSeleccionado,
            fecha: fechaSeleccionada,
            eventos: filteredEvents
          }

          const response = await fetch('/api/agenda/pdf/diaria', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(agendaData)
          })

          if (!response.ok) {
            throw new Error('Error al generar el PDF de agenda diaria')
          }

          const blob = await response.blob()
          const url = window.URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = `agenda_diaria_${nombreLaboratorista}_${fechaFormateada}.pdf`
          document.body.appendChild(a)
          a.click()
          window.URL.revokeObjectURL(url)
          document.body.removeChild(a)

          enqueueSnackbar(`¡Agenda diaria generada exitosamente para ${nombreLaboratorista}!`, {
            variant: 'success'
          })
        } catch (error) {
          console.error('Error al generar agenda diaria:', error)
          enqueueSnackbar('Error al generar la agenda diaria', {
            variant: 'error'
          })
        }
        break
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

  const calendarOptions: CalendarOptions = {
    events: filteredEvents,
    plugins: [interactionPlugin, dayGridPlugin, timeGridPlugin, listPlugin],
    initialView: currentView,
    locale: esLocale,
    buttonText: {
      today: 'Hoy',
      month: 'Mes',
      week: 'Semana',
      day: 'Día',
      list: 'Lista'
    },
    headerToolbar: {
      start: 'prev,next today',
      center: 'title',
      end: 'listMonth,dayGridMonth,timeGridWeek,timeGridDay'
    },
    datesSet: (dateInfo) => {
      // Actualizar la fecha actual del calendario cuando el usuario navega
      setCurrentCalendarDate(dateInfo.start)
    },
    views: {
      dayGridMonth: {
        dayMaxEvents: 2
      },
      timeGrid: {
        dayMaxEvents: true
      },
      dayGrid: {
        dayMaxEvents: true
      },
      listMonth: {
        listDayFormat: { weekday: 'long', day: 'numeric', month: 'long' },
        listDaySideFormat: { year: 'numeric' },
        displayEventTime: false,
        displayEventEnd: false,
        noEventsContent: 'No hay eventos para mostrar',
        eventDidMount: info => {
          const row = info.el.closest('.fc-list-event')

          if (row && row instanceof HTMLElement) {
            // Deshabilitar completamente la apariencia clickeable
            row.style.cssText = `
              display: table-row !important;
              width: 100%;
              cursor: default !important;
              background-color: transparent !important;
              height: auto !important;
              pointer-events: none !important;
            `
            row.classList.remove('fc-event-clickable')
            row.classList.remove('fc-list-event-hoverable')

            // Removidos los event listeners de hover para evitar conflictos

            // Remover cualquier evento de hover existente
            const cells = row.querySelectorAll('td')

            cells.forEach(cell => {
              if (cell instanceof HTMLElement) {
                // No deshabilitamos pointer-events en las celdas
                if (cell.classList.contains('fc-list-event-time')) {
                  cell.textContent = ''
                }
              }
            })

            // Crear el botón de vista previa
            const viewButton = document.createElement('button')

            viewButton.innerHTML = `
              <svg viewBox="0 0 24 24" style="width: 20px; height: 20px;">
                <path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
              </svg>
            `
            viewButton.className = 'fc-list-event-preview-button'
            viewButton.style.cssText = `
              background: none;
              border: none;
              cursor: pointer;
              padding: 4px;
              color: #666;
              display: flex;
              align-items: center;
              justify-content: center;
              border-radius: 50%;
              transition: background-color 0.2s;
              min-width: 32px;
              height: 32px;
              pointer-events: auto !important;
            `
            viewButton.addEventListener('mouseover', () => {
              viewButton.style.backgroundColor = 'rgba(0,0,0,0.04)'
            })
            viewButton.addEventListener('mouseout', () => {
              viewButton.style.backgroundColor = 'transparent'
            })
            viewButton.addEventListener('click', e => {
              e.preventDefault()
              e.stopPropagation()
              handleViewEvent(info.event.id)
            })

            // Crear el botón de edición
            const editButton = document.createElement('button')

            editButton.innerHTML = `
              <svg viewBox="0 0 24 24" style="width: 20px; height: 20px;">
                <path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
              </svg>
            `
            editButton.className = 'fc-list-event-edit-button'
            editButton.style.cssText = `
              background: none;
              border: none;
              cursor: pointer;
              padding: 4px;
              color: #666;
              display: flex;
              align-items: center;
              justify-content: center;
              border-radius: 50%;
              transition: background-color 0.2s;
              min-width: 32px;
              height: 32px;
              pointer-events: auto !important;
            `
            editButton.addEventListener('mouseover', () => {
              editButton.style.backgroundColor = 'rgba(0,0,0,0.04)'
            })
            editButton.addEventListener('mouseout', () => {
              editButton.style.backgroundColor = 'transparent'
            })
            editButton.addEventListener('click', e => {
              e.preventDefault()
              e.stopPropagation()
              const eventToEdit = events.find(event => String(event.id) === String(info.event.id))

              if (eventToEdit) {
                setSelectedEventForView(eventToEdit)
                setEditEventSidebarOpen(true)
              }
            })

            // Crear el botón de persona
            const personButton = document.createElement('button')

            personButton.innerHTML = `
              <svg viewBox="0 0 24 24" style="width: 20px; height: 20px;">
                <path fill="currentColor" d="M15,14C12.33,14 7,15.33 7,18V20H23V18C23,15.33 17.67,14 15,14M15,12A4,4 0 0,0 19,8A4,4 0 0,0 15,4A4,4 0 0,0 11,8A4,4 0 0,0 15,12M5,13.28L7.45,14.77L6.8,11.96L9,10.08L6.11,9.83L5,7.19L3.89,9.83L1,10.08L3.2,11.96L2.55,14.77L5,13.28Z"/>
              </svg>
            `
            personButton.className = 'fc-list-event-person-button'
            personButton.style.cssText = `
              background: none;
              border: none;
              cursor: pointer;
              padding: 4px;
              color: #666;
              display: flex;
              align-items: center;
              justify-content: center;
              border-radius: 50%;
              transition: background-color 0.2s;
              min-width: 32px;
              height: 32px;
              pointer-events: auto !important;
            `
            personButton.addEventListener('mouseover', () => {
              personButton.style.backgroundColor = 'rgba(0,0,0,0.04)'
            })
            personButton.addEventListener('mouseout', () => {
              personButton.style.backgroundColor = 'transparent'
            })
            personButton.addEventListener('click', e => {
              e.preventDefault()
              e.stopPropagation()
              setSelectedEventId(info.event.id)
              setAsignarLaboratoristaOpen(true)
            })
            personButton.title = 'Asignar Laboratorista'

            // Crear el botón de menú
            const menuButton = document.createElement('button')

            menuButton.innerHTML = `
              <svg viewBox="0 0 24 24" style="width: 20px; height: 20px;">
                <path fill="currentColor" d="M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z"/>
              </svg>
            `
            menuButton.style.cssText = `
              background: none;
              border: none;
              cursor: pointer;
              padding: 8px;
              color: rgba(0, 0, 0, 0.54);
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              width: 32px;
              height: 32px;
              transition: background-color 0.2s;
              pointer-events: auto !important;
            `
            menuButton.addEventListener('mouseover', () => {
              menuButton.style.backgroundColor = 'rgba(0, 0, 0, 0.04)'
            })
            menuButton.addEventListener('mouseout', () => {
              menuButton.style.backgroundColor = 'transparent'
            })
            menuButton.addEventListener('click', e => {
              e.preventDefault()
              e.stopPropagation()
              setSelectedEventId(info.event.id)
              setSelectedEventEstado(info.event.extendedProps?.estado || 'AGENDADA')
              setEventMenuAnchorEl(e.currentTarget as HTMLElement)
            })

            const actionContainer = document.createElement('div')

            actionContainer.className = 'fc-list-event-actions fc-agenda-actions-row'
            actionContainer.style.cssText = `
              pointer-events: auto !important;
            `

            // Contenedor para las acciones (centrado)
            const actionsCenterContainer = document.createElement('div')
            actionsCenterContainer.className = 'fc-agenda-actions-buttons'
            actionsCenterContainer.appendChild(viewButton)
            actionsCenterContainer.appendChild(editButton)
            actionsCenterContainer.appendChild(personButton)
            actionsCenterContainer.appendChild(menuButton)

            // Contenedor para el nombre del laboratorista (derecha)
            const laboratoristaContainer = document.createElement('div')
            laboratoristaContainer.className = 'fc-agenda-lab-col'

            // Obtener el primer laboratorista asignado
            const asignados = info.event.extendedProps?.asignados || []
            if (asignados.length > 0) {
              const primerLaboratorista = asignados[0]
              const nombreLaboratorista = primerLaboratorista.user?.name ||
                primerLaboratorista.user?.nombre ||
                primerLaboratorista.nombre ||
                'Laboratorista'

              const laboratoristaText = document.createElement('div')
              laboratoristaText.className = 'fc-agenda-lab-name'
              laboratoristaText.textContent = nombreLaboratorista
              attachOverflowTooltip(laboratoristaText, nombreLaboratorista)
              laboratoristaContainer.appendChild(laboratoristaText)
            }

            actionContainer.appendChild(actionsCenterContainer)
            if (asignados.length > 0) {
              actionContainer.appendChild(laboratoristaContainer)
            }

            // Crear la columna de checkbox como botón simple
            const checkboxCell = document.createElement('div')
            checkboxCell.className = 'fc-list-event-checkbox'
            checkboxCell.style.cssText = `
              display: flex;
              align-items: center;
              justify-content: center;
              pointer-events: auto !important;
              z-index: 999;
            `

            const eventId = String(info.event.id)
            const isSelected = selectedEvents.some(event => String(event.id) === eventId)

            // Crear un checkbox personalizado con CSS
            const checkboxButton = document.createElement('button')
            checkboxButton.className = 'event-checkbox-button'
            checkboxButton.style.cssText = `
              background: ${isSelected ? '#1976d2' : 'transparent'};
              border: 2px solid #1976d2;
              border-radius: 3px;
              cursor: pointer;
              padding: 0;
              pointer-events: auto !important;
              z-index: 1000;
              position: relative;
              width: 18px;
              height: 18px;
              display: flex;
              align-items: center;
              justify-content: center;
              min-width: 18px;
              transition: all 0.2s ease;
            `

            // Agregar el ícono de check si está seleccionado
            if (isSelected) {
              checkboxButton.innerHTML = `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="white"/>
                </svg>
              `
            }

            checkboxButton.onclick = (e) => {
              e.stopPropagation()
              e.preventDefault()

              // Cambiar visualmente el estado
              const currentlySelected = checkboxButton.style.backgroundColor === 'rgb(25, 118, 210)' // #1976d2 en rgb

              if (currentlySelected) {
                // Deseleccionar
                checkboxButton.style.backgroundColor = 'transparent'
                checkboxButton.innerHTML = ''
              } else {
                // Seleccionar
                checkboxButton.style.backgroundColor = '#1976d2'
                checkboxButton.innerHTML = `
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="white"/>
                  </svg>
                `
              }

              // Llamar a la función de selección
              const toggleFn = (window as any).toggleEventSelection
              if (toggleFn) {
                toggleFn(eventId)
              }

              return false
            }

            checkboxCell.appendChild(checkboxButton)

            // Obtener referencias a las columnas
            const timeCol = row.querySelector('.fc-list-event-time')
            const dotCol = row.querySelector('.fc-list-event-graphic')
            const titleCol = row.querySelector('.fc-list-event-title')

            // Ajustar estilos de las columnas existentes
            if (timeCol instanceof HTMLElement) {
              timeCol.style.display = 'none'
            }

            if (dotCol instanceof HTMLElement) {
              dotCol.style.display = 'none'
            }

            if (titleCol instanceof HTMLElement) {
              titleCol.setAttribute('colspan', '3')
              titleCol.style.cssText = `
                width: 100%;
                max-width: 100%;
                position: relative;
                padding: 12px;
                vertical-align: middle;
                box-sizing: border-box;
              `

              // Obtener los datos del evento
              const eventDate = info.event.start
              const dayName = eventDate?.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')
              const dayNumber = eventDate?.getDate()

              // Función auxiliar para formatear hora de manera segura
              const formatTime = (date: Date): string => {
                if (!date || isNaN(date.getTime())) return ''
                return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
              }

              // Función para formatear rango de tiempo con manejo especial para 00:00
              const formatTimeRange = (start: Date, end: Date): string => {
                const startTime = formatTime(start)
                const endTime = formatTime(end)

                // Si alguna de las horas está vacía, no mostrar el rango
                if (!startTime || !endTime) return ''

                return `${startTime} - ${endTime}`
              }

              const timeRange = info.event.start && info.event.end
                ? formatTimeRange(info.event.start, info.event.end)
                : ''





              const cliente = info.event.extendedProps?.cliente?.nombreCliente || 'Sin Cliente'
              const comuna = info.event.extendedProps?.comuna || 'Sin comuna'
              const numeroObra = info.event.extendedProps?.obra?.numeroObra || '';
              const obra =
                info.event.extendedProps?.obra?.nombreObra || info.event.extendedProps?.direccion || 'Sin ubicación'

              const servicios = info.event.extendedProps?.servicios || []
              const serviciosText = servicios.length > 0
                ? servicios.map((servicio: any) => {
                  if (typeof servicio === 'string') return servicio
                  return servicio.servicio || servicio.nombre || servicio.tipoServicio || servicio.descripcion || 'Servicio'
                }).join(', ')
                : 'Sin servicios'

              // Limpiar el contenido original
              titleCol.textContent = ''

              const eventCardWrapper = document.createElement('div')
              eventCardWrapper.className = 'fc-agenda-event-card'

              const infoContainer = document.createElement('div')
              infoContainer.className = 'fc-agenda-event-main'

              // Crear el contenedor de fecha y checkbox
              const dateCheckboxContainer = document.createElement('div')
              dateCheckboxContainer.className = 'fc-agenda-date-col'

              // Agregar el checkbox al contenedor de fecha
              dateCheckboxContainer.appendChild(checkboxCell)

              // Crear el contenedor de fecha
              const dateContainer = document.createElement('div')
              dateContainer.style.cssText = `
                display: flex;
                flex-direction: column;
                gap: 2px;
                min-width: 0;
              `
              dateContainer.innerHTML = `
                <div style="
                  font-size: 0.8125rem;
                  color: #666;
                  font-weight: 500;
                  white-space: nowrap;
                ">${dayName} ${dayNumber}</div>
                <div style="
                  font-size: 0.8125rem;
                  color: #333;
                  white-space: nowrap;
                ">${timeRange}</div>
              `
              dateCheckboxContainer.appendChild(dateContainer)

              // Crear el contenedor de información del cliente/obra
              const clienteObraContainer = document.createElement('div')
              clienteObraContainer.className = 'fc-agenda-client-col'

              // Crear elemento del cliente con comuna
              const clienteText = `${numeroObra} - ${comuna} - ${cliente}`
              const clienteDiv = document.createElement('div')
              clienteDiv.style.cssText = `
                font-size: 0.875rem;
                color: #333;
                font-weight: 500;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                max-width: 100%;
              `
              clienteDiv.textContent = clienteText
              attachOverflowTooltip(clienteDiv, clienteText)
              clienteObraContainer.appendChild(clienteDiv)

              // Crear elemento de la obra
              const obraDiv = document.createElement('div')
              obraDiv.style.cssText = `
                font-size: 0.8125rem;
                color: #666;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                max-width: 100%;
              `
              obraDiv.textContent = obra
              attachOverflowTooltip(obraDiv, obra)
              clienteObraContainer.appendChild(obraDiv)

              // Crear el contenedor del estado
              const estadoContainer = document.createElement('div')
              estadoContainer.className = 'fc-agenda-status-col'
              estadoContainer.innerHTML = `
                <div style="
                  padding: 4px 10px;
                  border-radius: 16px;
                  font-size: 0.72rem;
                  font-weight: 600;
                  background-color: ${alpha(statusColors[info.event.extendedProps?.estado as StatusType] || statusColors.AGENDADA, 0.12)};
                  color: ${statusColors[info.event.extendedProps?.estado as StatusType] || statusColors.AGENDADA};
                  text-align: center;
                  white-space: nowrap;
                ">
                  ${formatStatusForDisplay(info.event.extendedProps?.estado || 'AGENDADA')}
                </div>
              `

              // Crear contenedor para servicios (a la derecha de cliente/obra)
              const serviciosContainer = document.createElement('div')
              serviciosContainer.className = 'fc-agenda-services-col'

              // Crear elementos de servicios (máximo 2 visibles, con tooltip siempre disponible)
              if (servicios.length > 0) {
                const maxServiciosVisibles = 2
                const serviciosVisibles = servicios.slice(0, maxServiciosVisibles)
                const serviciosRestantes = servicios.slice(maxServiciosVisibles)

                serviciosContainer.style.setProperty('pointer-events', 'auto', 'important')
                serviciosContainer.style.cursor = 'help'

                // Mostrar los primeros 2 servicios
                serviciosVisibles.forEach((servicio: any) => {
                  const servicioDiv = document.createElement('div')
                  servicioDiv.style.cssText = `
                    font-size: 0.75rem;
                    color: #1976d2;
                    font-weight: 500;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    text-align: left;
                    width: 100%;
                    max-width: 100%;
                    padding-left: 0;
                    margin-left: 0;
                  `
                  const servicioText = typeof servicio === 'string'
                    ? servicio
                    : servicio.servicio || servicio.nombre || servicio.tipoServicio || servicio.descripcion || 'Servicio'
                  servicioDiv.textContent = servicioText
                  serviciosContainer.appendChild(servicioDiv)
                })

                // Si hay más de 2 servicios, mostrar indicador
                if (serviciosRestantes.length > 0) {
                  const masServiciosDiv = document.createElement('div')
                  masServiciosDiv.style.cssText = `
                    font-size: 0.75rem;
                    color: #666;
                    font-weight: 500;
                    position: relative;
                    display: block;
                    text-align: left;
                    width: 100%;
                    padding-left: 0;
                    margin-left: 0;
                  `
                  masServiciosDiv.textContent = `+${serviciosRestantes.length} más...`
                  serviciosContainer.appendChild(masServiciosDiv)
                }

                // Crear contenido del tooltip con TODOS los servicios (se muestra siempre al pasar por la sección)
                const todosLosServicios = servicios.map((servicio: any) => {
                  return typeof servicio === 'string'
                    ? servicio
                    : servicio.servicio || servicio.nombre || servicio.tipoServicio || servicio.descripcion || 'Servicio'
                })

                // Crear tooltip con todos los servicios
                const tooltip = document.createElement('div')
                tooltip.style.cssText = `
                  position: fixed;
                  background: rgba(0, 0, 0, 0.9);
                  color: white;
                  padding: 12px 16px;
                  border-radius: 6px;
                  font-size: 0.75rem;
                  z-index: 9999;
                  opacity: 0;
                  visibility: hidden;
                  transition: opacity 0.3s ease, visibility 0.3s ease;
                  pointer-events: none;
                  max-width: min(400px, calc(100vw - 24px));
                  white-space: normal;
                  line-height: 1.5;
                  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
                  word-wrap: break-word;
                `

                // Crear lista con bullet points
                const serviciosList = document.createElement('ul')
                serviciosList.style.cssText = `
                  margin: 0;
                  padding-left: 16px;
                  list-style-type: disc;
                `

                todosLosServicios.forEach((servicioText: string) => {
                  const listItem = document.createElement('li')
                  listItem.style.cssText = `
                    margin-bottom: 4px;
                    line-height: 1.4;
                  `
                  // En el tooltip mostrar los servicios completos sin truncar
                  listItem.textContent = servicioText
                  serviciosList.appendChild(listItem)
                })

                // Agregar título al tooltip
                const tooltipTitle = document.createElement('div')
                tooltipTitle.style.cssText = `
                  font-weight: 600;
                  margin-bottom: 8px;
                  color: #fff;
                `
                tooltipTitle.textContent = 'Servicios de la visita:'

                tooltip.appendChild(tooltipTitle)
                tooltip.appendChild(serviciosList)

                // Agregar tooltip al body para evitar problemas de overflow
                document.body.appendChild(tooltip)

                // Agregar eventos para mostrar/ocultar tooltip en toda la sección de servicios
                serviciosContainer.addEventListener('mouseenter', () => {
                  const rect = serviciosContainer.getBoundingClientRect()
                  const tooltipWidth = tooltip.offsetWidth || 300
                  const tooltipHeight = tooltip.offsetHeight || 60
                  const clampedLeft = Math.max(12, Math.min(rect.left, window.innerWidth - tooltipWidth - 12))
                  let top = rect.top - tooltipHeight - 8
                  if (top < 12) {
                    top = rect.bottom + 8
                  }
                  tooltip.style.left = `${clampedLeft}px`
                  tooltip.style.top = `${top}px`
                  tooltip.style.opacity = '1'
                  tooltip.style.visibility = 'visible'
                })

                serviciosContainer.addEventListener('mouseleave', () => {
                  tooltip.style.opacity = '0'
                  tooltip.style.visibility = 'hidden'
                })

                // Limpiar tooltip cuando se destruya el elemento
                const observer = new MutationObserver((mutations) => {
                  mutations.forEach((mutation) => {
                    mutation.removedNodes.forEach((node) => {
                      if (node === serviciosContainer || (node instanceof Element && node.contains(serviciosContainer))) {
                        tooltip.remove()
                        observer.disconnect()
                      }
                    })
                  })
                })
                observer.observe(document.body, { childList: true, subtree: true })
              } else {
                const noServiciosDiv = document.createElement('div')
                noServiciosDiv.style.cssText = `
                  font-size: 0.75rem;
                  color: #999;
                  font-style: italic;
                  text-align: left;
                  width: 100%;
                  padding-left: 0;
                  margin-left: 0;
                `
                noServiciosDiv.textContent = 'Sin servicios'
                serviciosContainer.appendChild(noServiciosDiv)
              }

              // Agregar todo al contenedor principal usando appendChild
              infoContainer.innerHTML = ''
              infoContainer.appendChild(dateCheckboxContainer)
              infoContainer.appendChild(clienteObraContainer)
              infoContainer.appendChild(serviciosContainer)
              infoContainer.appendChild(estadoContainer)
              eventCardWrapper.appendChild(infoContainer)
              eventCardWrapper.appendChild(actionContainer)
              titleCol.appendChild(eventCardWrapper)

              // Agregar el ID del evento al título para referencia
              titleCol.setAttribute('data-event-id', String(info.event.id))
            }

            // Ocultar la columna de tiempo original ya que mostramos la información en el título
            if (timeCol instanceof HTMLElement) {
              timeCol.style.display = 'none'
            }
          }
        },
        headerDidMount: (info: HeaderInfo) => {
          const headerRow = info.el.querySelector('.fc-list-day')

          if (headerRow && headerRow instanceof HTMLElement) {
            // Crear la columna de checkbox en el encabezado
            const checkboxHeaderCell = document.createElement('th')

            checkboxHeaderCell.className = 'fc-list-day-checkbox'
            checkboxHeaderCell.style.cssText = `
              width: 48px;
              min-width: 48px;
              padding: 16px 8px;
              vertical-align: middle;
              display: flex;
              align-items: center;
              justify-content: center;
            `

            const checkbox = document.createElement('input')

            checkbox.type = 'checkbox'
            checkbox.checked = selectAll && filteredEvents.length > 0
            checkbox.style.cssText = `
              width: 18px;
              height: 18px;
              cursor: pointer;
            `
            checkbox.addEventListener('change', handleSelectAll)

            checkboxHeaderCell.appendChild(checkbox)
            headerRow.insertBefore(checkboxHeaderCell, headerRow.firstChild)
          }
        }
      }
    },
    direction: 'ltr',
    initialDate: currentCalendarDate,
    navLinks: true,
    eventClick: (info) => {
      // Verificar si el clic fue en un botón de opciones o acciones dentro del evento
      if (info.jsEvent.target && (info.jsEvent.target as HTMLElement).closest('.event-menu-button, .fc-list-event-preview-button, .fc-list-event-edit-button, .fc-list-event-person-button')) {
        return; // No abrir preview si fue clic en un botón de acción
      }

      // Solo abrir preview si no estamos en vista de lista (ya que en lista tiene sus propios botones)
      if (info.view.type !== 'listMonth') {
        handleViewEvent(info.event.id)
      }
    },
    dateClick(info) {
      console.log('Fecha clickeada:', info.date)
    },
    viewDidMount(info) {
      // Actualizar la vista actual cuando cambia
      setCurrentView(info.view.type)

      // Actualizar la fecha actual del calendario
      setCurrentCalendarDate(info.view.currentStart)
    },
    eventContent: (info: EventInfo) => {
      // Si estamos en la vista de lista, no aplicamos ningún estilo especial
      if (info.view.type === 'listMonth') {
        return { html: '' }
      }

      const backgroundColor = statusColors[info.event.extendedProps.estado as StatusType] || statusColors.AGENDADA

      // Para la vista mensual (incluyendo el popover de "más eventos")
      if (info.view.type === 'dayGridMonth') {
        // Formatear la hora de manera más limpia
        const timeText = info.timeText ? info.timeText.replace(/\s/g, '') : ''
        const numeroObra = info.event.extendedProps?.obra?.numeroObra || ''
        const cliente = info.event.extendedProps?.cliente?.nombreCliente || ''
        const comuna = info.event.extendedProps?.comuna || ''

        // Crear partes del texto con validación
        const parts = []
        if (timeText) parts.push(timeText)
        if (numeroObra) parts.push(numeroObra)
        if (cliente) parts.push(cliente)
        if (comuna) parts.push(comuna)

        const displayText = parts.join(' - ')

        return {
          html: `
            <div style="
              background-color: ${alpha(backgroundColor, 0.15)};
              border-radius: 10px;
              padding: 2px 8px;
              margin: 0;
              width: 100%;
              overflow: hidden;
              white-space: nowrap;
              text-overflow: ellipsis;
            ">
              <div style="
                color: ${backgroundColor};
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

      // Para vista semanal - ocupar todo el espacio disponible con menú de opciones
      if (info.view.type === 'timeGridWeek') {
        // Obtener datos del evento
        const horaInicio = formatEventTime(info.event.start)
        const horaFin = formatEventTime(info.event.end)
        const estado = info.event.extendedProps?.estado || 'AGENDADA'
        const numeroObra = info.event.extendedProps?.obra?.numeroObra || ''
        const cliente = info.event.extendedProps?.cliente?.nombreCliente || ''
        const comuna = info.event.extendedProps?.comuna || ''
        const laboratorista = getLaboratoristaInitials(info.event.extendedProps?.asignados || [])
        const eventId = info.event.id

        // Formatear líneas de información
        const linea1 = `${horaInicio} - ${horaFin} ${formatStatusForDisplay(estado)}`
        const linea2 = numeroObra && cliente ? `${numeroObra} - ${cliente}` : (numeroObra || cliente || '')
        const linea3 = comuna
        const linea4 = laboratorista

        return {
          html: `
            <div
              data-event-id="${info.event.id}"
              style="
                background-color: ${backgroundColor};
                color: white;
                height: 100%;
                width: 100%;
                display: flex;
                position: relative;
                border-radius: 0;
                margin: 0;
                pointer-events: auto;
              "
            >
              <div style="
                flex: 1;
                display: flex;
                flex-direction: column;
                justify-content: center;
                text-align: left;
                padding: 4px;
                box-sizing: border-box;
                overflow: hidden;
                gap: 1px;
              ">
                <div style="
                  font-weight: bold;
                  font-size: 0.55rem;
                  line-height: 1.0;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  text-align: left;
                ">
                  ${linea1}
                </div>
                ${linea2 ? `<div style="
                  font-weight: 500;
                  font-size: 0.5rem;
                  line-height: 1.0;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  text-align: left;
                ">
                  ${linea2}
                </div>` : ''}
                ${linea3 ? `<div style="
                  font-weight: 400;
                  font-size: 0.5rem;
                  line-height: 1.0;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  text-align: left;
                ">
                  ${linea3}
                </div>` : ''}
                ${linea4 ? `<div style="
                  font-weight: bold;
                  font-size: 0.55rem;
                  line-height: 1.0;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  background-color: rgba(255, 255, 255, 0.2);
                  border-radius: 8px;
                  padding: 1px 4px;
                  margin-top: 1px;
                  text-align: left;
                ">
                  ${linea4}
                </div>` : ''}
              </div>

              <!-- Menú de opciones -->
              <div style="
                position: absolute;
                top: 2px;
                right: 2px;
                display: flex;
                align-items: center;
                justify-content: center;
                width: 20px;
                height: 20px;
              ">
                <button
                  class="event-menu-button"
                  onclick="event.stopPropagation(); event.preventDefault(); window.openEventMenu && window.openEventMenu('${eventId}'); return false;"
                  style="
                    background: rgba(255, 255, 255, 0.2);
                    border: none;
                    border-radius: 50%;
                    cursor: pointer;
                    padding: 0;
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 16px;
                    height: 16px;
                    font-size: 10px;
                    transition: background-color 0.2s;
                    pointer-events: auto;
                  "
                  onmouseover="this.style.backgroundColor='rgba(255, 255, 255, 0.3)'"
                  onmouseout="this.style.backgroundColor='rgba(255, 255, 255, 0.2)'"
                  title="Opciones"
                >
                  <svg viewBox="0 0 24 24" style="width: 12px; height: 12px;">
                    <path fill="currentColor" d="M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z"/>
                  </svg>
                </button>
              </div>
            </div>
          `
        }
      }

      // Para vista de día - ocupar todo el espacio disponible con menú de opciones
      if (info.view.type === 'timeGridDay') {
        // Obtener datos del evento
        const horaInicio = formatEventTime(info.event.start)
        const horaFin = formatEventTime(info.event.end)
        const estado = info.event.extendedProps?.estado || 'AGENDADA'
        const numeroObra = info.event.extendedProps?.obra?.numeroObra || ''
        const cliente = info.event.extendedProps?.cliente?.nombreCliente || ''
        const comuna = info.event.extendedProps?.comuna || ''
        const laboratorista = getLaboratoristaInitials(info.event.extendedProps?.asignados || [])
        const eventId = info.event.id

        // Formatear líneas de información
        const linea1 = `${horaInicio} - ${horaFin} ${formatStatusForDisplay(estado)}`
        const linea2 = numeroObra && cliente ? `${numeroObra} - ${cliente}` : (numeroObra || cliente || '')
        const linea3 = comuna
        const linea4 = laboratorista

        return {
          html: `
            <div
              data-event-id="${info.event.id}"
              style="
                background-color: ${backgroundColor};
                color: white;
                height: 100%;
                width: 100%;
                display: flex;
                position: relative;
                border-radius: 0;
                margin: 0;
                pointer-events: auto;
              "
            >
              <div style="
                flex: 1;
                display: flex;
                flex-direction: column;
                justify-content: center;
                text-align: left;
                padding: 4px 8px;
                box-sizing: border-box;
                overflow: hidden;
                gap: 1px;
              ">
                <div style="
                  font-weight: bold;
                  font-size: 0.75rem;
                  line-height: 1.1;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  text-align: left;
                ">
                  ${linea1}
                </div>
                ${linea2 ? `<div style="
                  font-weight: 500;
                  font-size: 0.7rem;
                  line-height: 1.1;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  text-align: left;
                ">
                  ${linea2}
                </div>` : ''}
                ${linea3 ? `<div style="
                  font-weight: 400;
                  font-size: 0.65rem;
                  line-height: 1.1;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  text-align: left;
                ">
                  ${linea3}
                </div>` : ''}
                ${linea4 ? `<div style="
                  font-weight: bold;
                  font-size: 0.7rem;
                  line-height: 1.1;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                  width: 100%;
                  background-color: rgba(255, 255, 255, 0.2);
                  border-radius: 8px;
                  padding: 1px 4px;
                  margin-top: 1px;
                  text-align: left;
                ">
                  ${linea4}
                </div>` : ''}
              </div>

              <!-- Menú de opciones -->
              <div style="
                position: absolute;
                top: 4px;
                right: 4px;
                display: flex;
                align-items: center;
                justify-content: center;
                width: 24px;
                height: 24px;
              ">
                <button
                  class="event-menu-button"
                  onclick="event.stopPropagation(); event.preventDefault(); window.openEventMenu && window.openEventMenu('${eventId}'); return false;"
                  style="
                    background: rgba(255, 255, 255, 0.2);
                    border: none;
                    border-radius: 50%;
                    cursor: pointer;
                    padding: 0;
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 20px;
                    height: 20px;
                    font-size: 12px;
                    transition: background-color 0.2s;
                    pointer-events: auto;
                  "
                  onmouseover="this.style.backgroundColor='rgba(255, 255, 255, 0.3)'"
                  onmouseout="this.style.backgroundColor='rgba(255, 255, 255, 0.2)'"
                  title="Opciones"
                >
                  <svg viewBox="0 0 24 24" style="width: 14px; height: 14px;">
                    <path fill="currentColor" d="M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z"/>
                  </svg>
                </button>
              </div>
            </div>
          `
        }
      }

      // Para otras vistas - mismo estilo que vista mensual
      const timeText = info.timeText ? info.timeText.replace(/\s/g, '') : ''
      const numeroObra = info.event.extendedProps?.obra?.numeroObra || ''
      const cliente = info.event.extendedProps?.cliente?.nombreCliente || ''
      const comuna = info.event.extendedProps?.comuna || ''

      // Crear partes del texto con validación
      const parts = []
      if (timeText) parts.push(timeText)
      if (numeroObra) parts.push(numeroObra)
      if (cliente) parts.push(cliente)
      if (comuna) parts.push(comuna)

      const displayText = parts.join(' - ')

      return {
        html: `
          <div style="
            background-color: ${alpha(backgroundColor, 0.15)};
            border-radius: 10px;
            padding: 2px 8px;
            margin: 0;
            width: 100%;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
          ">
            <div style="
              color: ${backgroundColor};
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
      if (props.filters.cliente) {
        params.append('clienteId', props.filters.cliente.clienteId.toString())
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

      if (params.toString()) {
        url += `?${params.toString()}`
      }

      const response = await fetch(url)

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
            clienteId: event.cliente?.clienteId,
            tipoVisita: event.tipoVisita,
            servicios: event.servicios,
            asignados: event.asignados,
            equipos: event.equipos,
            obra: event.obra,
            obraId: event.obra?.obraId,
            solicitud: event.solicitud,
            solicitudId: event.solicitud?.id || event.solicitudId,
            direccion: event.direccion,
            comuna: event.comuna,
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

      setSelectedEventId(eventId)
      setAsignarLaboratoristaOpen(true)
    }

    document.addEventListener('personEvent', handlePersonEventClick as EventListener)

    return () => {
      document.removeEventListener('personEvent', handlePersonEventClick as EventListener)
    }
  }, [])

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
      // Usar un pequeño delay para asegurar que el evento se haya creado
      setTimeout(() => {
        fetchEvents()
      }, 100)
    }
    // Actualizar la referencia para el próximo ciclo
    prevAddEventSidebarOpen.current = props.addEventSidebarOpen
  }, [props.addEventSidebarOpen])

  return (
    <>
      <Card sx={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
        <CardContent sx={{ p: { xs: 2, sm: 3, lg: 4 }, '&:last-child': { pb: { xs: 2, sm: 3, lg: 4 } } }}>
          <Box sx={{
            height: '100%',
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            overflow: 'visible',
            '& .fc': {
              width: '100%',
              maxWidth: '100%'
            },
            '& .fc-view-harness': {
              width: '100%',
              maxWidth: '100%',
              margin: '0 !important'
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
            // Estilos responsivos para cada fila de evento en vista Lista
            '& .fc-agenda-event-card': {
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              width: '100%',
              minWidth: 0
            },
            '& .fc-agenda-event-main': {
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              minWidth: 0
            },
            '& .fc-agenda-date-col': {
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flex: '0 0 112px',
              minWidth: '104px'
            },
            '& .fc-agenda-client-col': {
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              flex: '1 1 0%',
              minWidth: 0,
              overflow: 'hidden'
            },
            '& .fc-agenda-services-col': {
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              flex: '0 1 175px',
              minWidth: '110px',
              maxWidth: '210px',
              alignItems: 'flex-start',
              justifyContent: 'flex-start',
              overflow: 'hidden'
            },
            '& .fc-agenda-status-col': {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flex: '0 0 auto',
              pointerEvents: 'auto'
            },
            '& .fc-agenda-actions-row': {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              width: '100%',
              minWidth: 0
            },
            '& .fc-agenda-actions-buttons': {
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              flex: 1,
              justifyContent: 'center',
              minWidth: 0
            },
            '& .fc-agenda-lab-col': {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flex: '0 1 auto',
              minWidth: 0,
              maxWidth: '140px'
            },
            '& .fc-agenda-lab-name': {
              fontSize: '0.75rem',
              color: '#666',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '100%'
            },
            // Reflow en contenedores angostos (tablets, móviles o ventanas divididas)
            '@container agenda-list (max-width: 580px)': {
              '& .fc-agenda-event-main': {
                flexWrap: 'wrap',
                alignItems: 'flex-start',
                rowGap: '8px',
                columnGap: '10px'
              },
              '& .fc-agenda-date-col': {
                order: 1,
                flex: '1 1 auto',
                minWidth: 0
              },
              '& .fc-agenda-status-col': {
                order: 2,
                marginLeft: 'auto'
              },
              '& .fc-agenda-client-col': {
                order: 3,
                flex: '1 0 100%',
                width: '100%',
                paddingLeft: '26px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-services-col': {
                order: 4,
                flex: '1 0 100%',
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                paddingLeft: '26px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-actions-row': {
                flexWrap: 'wrap',
                paddingLeft: '22px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-actions-buttons': {
                justifyContent: 'flex-start'
              }
            },
            // Fallback por media query para navegadores sin @container o pantallas móviles
            '@media (max-width: 600px)': {
              '& .fc-agenda-event-main': {
                flexWrap: 'wrap',
                alignItems: 'flex-start',
                rowGap: '8px',
                columnGap: '10px'
              },
              '& .fc-agenda-date-col': {
                order: 1,
                flex: '1 1 auto',
                minWidth: 0
              },
              '& .fc-agenda-status-col': {
                order: 2,
                marginLeft: 'auto'
              },
              '& .fc-agenda-client-col': {
                order: 3,
                flex: '1 0 100%',
                width: '100%',
                paddingLeft: '26px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-services-col': {
                order: 4,
                flex: '1 0 100%',
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                paddingLeft: '26px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-actions-row': {
                flexWrap: 'wrap',
                paddingLeft: '22px',
                boxSizing: 'border-box'
              },
              '& .fc-agenda-actions-buttons': {
                justifyContent: 'flex-start'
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
            '& .fc-daygrid-event:hover, & .fc-timegrid-event:hover': {
              backgroundColor: 'transparent !important',
              cursor: 'pointer !important'
            },
            '& .fc-daygrid-event, & .fc-timegrid-event': {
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
              padding: '1px !important'
            },
            '& .fc-daygrid-event-harness': {
              marginBottom: '0px !important',
              marginTop: '0px !important',
              marginLeft: '0px !important',
              marginRight: '0px !important'
            },
            '& .fc-daygrid-day-frame': {
              padding: '1px !important'
            },
            '& .fc-daygrid-day-top': {
              marginBottom: '1px !important'
            },
            // Estilos para vistas de semana y día (timegrid)
            '& .fc-timegrid-event-harness': {
              marginBottom: '1px !important',
              marginTop: '0px !important',
              marginLeft: '1px !important',
              marginRight: '1px !important'
            },
            '& .fc-timegrid-col-events': {
              padding: '1px !important'
            },
            '& .fc-timegrid-event': {
              marginBottom: '1px !important'
            },
            // Estilos específicos para vista semanal - eventos ocupan todo el espacio
            '& .fc-timeGridWeek-view .fc-timegrid-event': {
              margin: '0 !important',
              border: 'none !important',
              borderRadius: '0 !important'
            },
            '& .fc-timeGridWeek-view .fc-timegrid-event-harness': {
              margin: '0 !important',
              padding: '0 !important'
            },
            '& .fc-timeGridWeek-view .fc-timegrid-event .fc-event-main': {
              padding: '0 !important',
              margin: '0 !important',
              border: 'none !important',
              borderRadius: '0 !important',
              height: '100% !important',
              width: '100% !important'
            }
          }}>
            {/* Contenedor principal de los filtros */}
            <Box sx={{ borderBottom: theme => `1px solid ${theme.palette.divider}` }}>
              {/* Fila de selección y edición */}
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 1.5,
                  p: { xs: 1.5, sm: 2 },
                  borderBottom: theme => `1px solid ${theme.palette.divider}`
                }}
              >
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
                  <Button
                    disabled={soloLectura}
                    variant='text'
                    size='small'
                    color='primary'
                    onClick={handleSelectAll}
                    startIcon={<i className={`ri-${selectAll ? 'checkbox-fill' : 'checkbox-blank-line'}`}></i>}
                  >
                    Seleccionar Todo
                  </Button>
                  {selectedEvents.length > 0 && (
                    <Typography variant='body2' color='text.secondary'>
                      {selectedEvents.length} evento{selectedEvents.length !== 1 ? 's' : ''} seleccionado
                      {selectedEvents.length !== 1 ? 's' : ''}
                    </Typography>
                  )}
                </Box>

                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                  {/* Botón de Reportes - solo visible en vista de lista */}
                  {currentView === 'listMonth' && (
                    <Button
                      disabled={soloLectura}
                      variant='outlined'
                      size='small'
                      color='primary'
                      startIcon={<i className='ri-file-chart-line'></i>}
                      endIcon={<i className='ri-arrow-down-s-line'></i>}
                      onClick={handleReportsMenuOpen}
                    >
                      Reportes
                    </Button>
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
              </Box>

              {/* Fila de los filtros de estado */}
              <Box
                sx={{
                  display: 'flex',
                  gap: 1,
                  p: { xs: 1.5, sm: 2 },
                  flexWrap: 'wrap',
                  justifyContent: 'center'
                }}
              >
                {/* Pastilla TODAS */}
                <Box
                  onClick={() => {
                    const newFilters = { ...visibleStatusFilters }
                    if (visibleStatusFilters.TODOS) {
                      // Si TODAS está activo, desactivarlo y activar los filtros por defecto
                      newFilters.TODOS = false
                      newFilters.CREADA = true
                      newFilters.AGENDADA = true
                      newFilters.ELIMINADA = false
                      newFilters.COMPLETADA = false
                      newFilters.SUSPENDIDA = false
                    } else {
                      // Si TODAS no está activo, activarlo y desactivar todos los demás
                      Object.keys(newFilters).forEach(key => {
                        newFilters[key as keyof VisibleStatusFiltersType] = key === 'TODOS'
                      })
                    }
                    handleVisibleFilterStatus(newFilters)
                  }}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    px: { xs: 2, sm: 2.5 },
                    py: { xs: 0.5, sm: 0.75 },
                    fontSize: { xs: '0.78rem', sm: '0.85rem' },
                    borderRadius: 2,
                    cursor: 'pointer',
                    backgroundColor: visibleStatusFilters.TODOS ? 'rgba(25, 118, 210, 0.08)' : 'transparent',
                    border: '1px solid #757575',
                    color: visibleStatusFilters.TODOS ? '#1976d2' : '#757575',
                    transition: 'all 0.2s',
                    fontWeight: visibleStatusFilters.TODOS ? 'bold' : 'normal',
                    '&:hover': {
                      backgroundColor: 'rgba(25, 118, 210, 0.12)',
                      color: '#1976d2'
                    }
                  }}
                >
                  <Box
                    component='span'
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: visibleStatusFilters.TODOS ? '#1976d2' : '#757575'
                    }}
                  />
                  Todas
                </Box>

                {/* Pastillas de estado visibles */}
                {(['CREADA', 'AGENDADA', 'ELIMINADA', 'COMPLETADA', 'SUSPENDIDA'] as VisibleStatusType[]).map((status) => {
                  const statusLabels = {
                    CREADA: 'Creada',
                    AGENDADA: 'Agendada',
                    ELIMINADA: 'Eliminada',
                    COMPLETADA: 'Completadas',
                    SUSPENDIDA: 'Suspendidas'
                  }

                  return (
                    <Box
                      key={status}
                      onClick={() => {
                        if (visibleStatusFilters.TODOS) {
                          // Si TODAS está activo, no permitir cambios individuales
                          return
                        }
                        handleVisibleFilterStatus({
                          ...visibleStatusFilters,
                          [status]: !visibleStatusFilters[status]
                        })
                      }}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        px: { xs: 2, sm: 2.5 },
                        py: { xs: 0.5, sm: 0.75 },
                        fontSize: { xs: '0.78rem', sm: '0.85rem' },
                        borderRadius: 2,
                        cursor: visibleStatusFilters.TODOS ? 'not-allowed' : 'pointer',
                        backgroundColor: visibleStatusFilters[status] ? 'rgba(25, 118, 210, 0.08)' : 'transparent',
                        border: '1px solid #757575',
                        color: visibleStatusFilters[status] ? '#1976d2' : '#757575',
                        opacity: visibleStatusFilters.TODOS ? 0.5 : 1,
                        transition: 'all 0.2s',
                        '&:hover': visibleStatusFilters.TODOS ? {} : {
                          backgroundColor: 'rgba(25, 118, 210, 0.12)',
                          color: '#1976d2'
                        }
                      }}
                    >
                      <Box
                        component='span'
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: visibleStatusFilters[status] ? '#1976d2' : statusColors[status as StatusType]
                        }}
                      />
                      {statusLabels[status]}
                    </Box>
                  )
                })}
              </Box>
            </Box>
            <FullCalendar
              key={calendarKey}
              ref={calendarRef}
              {...calendarOptions}
              customButtons={{
                addEventButton: {
                  text: 'Agregar Evento',
                  click: handleAddEventSidebarToggleInternal
                }
              }}
            />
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
        <MenuItem onClick={() => handleMenuAction('editar')}>
          <i className='ri-edit-line' style={{ marginRight: '8px' }}></i>
          Editar
        </MenuItem>
        <MenuItem onClick={() => handleMenuAction('duplicar')}>
          <i className='ri-file-copy-line' style={{ marginRight: '8px' }}></i>
          Duplicar
        </MenuItem>
        <MenuItem onClick={() => handleMenuAction('asignarLaboratorista')}>
          <i className='ri-user-star-line' style={{ marginRight: '8px' }}></i>
          Asignar Laboratorista
        </MenuItem>
        <MenuItem
          onClick={() => handleMenuAction('reprogramar')}
          disabled={selectedEventEstado !== 'CREADA' && selectedEventEstado !== 'AGENDADA'}
          sx={{
            opacity: selectedEventEstado !== 'CREADA' && selectedEventEstado !== 'AGENDADA' ? 0.5 : 1,
            cursor: selectedEventEstado !== 'CREADA' && selectedEventEstado !== 'AGENDADA' ? 'not-allowed' : 'pointer'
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
        <MenuItem onClick={() => handleBulkMenuAction('asignarLaboratorista')}>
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
        <MenuItem 
          onClick={() => handleReportAction('agendaDiaria')}
          disabled={!agendaDiariaEnabled || soloLectura}
          sx={{
            opacity: agendaDiariaEnabled ? 1 : 0.5,
            cursor: agendaDiariaEnabled ? 'pointer' : 'not-allowed'
          }}
        >
          <ListItemIcon>
            <i className='ri-calendar-check-line' style={{ fontSize: '1.25rem', opacity: agendaDiariaEnabled ? 1 : 0.5 }}></i>
          </ListItemIcon>
          <ListItemText>
            Agenda Diaria Laboratorista
          </ListItemText>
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
