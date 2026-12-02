// React Imports
import type { Dispatch } from 'react'

// Third-party Imports
import type { EventInput } from '@fullcalendar/core'

// Interfaces para los filtros
export interface Cliente {
  clienteId: number
  razonSocial: string
  rut: string
  nombreCliente: string
}

export interface Obra {
  obraId: number
  numeroObra: string
  nombreObra: string
  direccion: string
  comuna: string
  region: string
  rut?: string
  nombreCliente?: string
  razonSocial?: string | null
}

export interface Laboratorista {
  id: string
  name: string
  email: string
}

// Opción especial del filtro de laboratoristas: visitas sin laboratorista asignado
export const SIN_ASIGNAR_LABORATORISTA_ID = '__SIN_ASIGNAR__'

export const SIN_ASIGNAR_LABORATORISTA: Laboratorista = {
  id: SIN_ASIGNAR_LABORATORISTA_ID,
  name: 'Sin Asignar',
  email: ''
}

// Producto del maestro con tipo «Terreno» (se guarda en AgendaServicio.codigo vía sku)
export interface ServicioTerreno {
  productoId: number
  sku: string
  nombre: string
  descripcion?: string | null
  area?: string | null
  familia?: string | null
}

export interface CalendarFilters {
  clientes: Cliente[]
  obras: Obra[]
  laboratoristas: Laboratorista[]
  sectoresComerciales: string[]
  regiones: string[]
  comunas: string[]
  tiposEvento: string[]
  serviciosTerreno: ServicioTerreno[]
}

// Types
export type CalendarType = {
  events: EventInput[]
  selectedEvent: EventInput | null
  selectedCalendars: string[]
}

export type CalendarColors = {
  [key: string]: string
}

export type AddEventType = Omit<EventInput, 'id'>

export type SidebarLeftProps = {
  mdAbove: boolean
  calendarApi: any
  calendarStore: CalendarType
  leftSidebarOpen: boolean
  dispatch: Dispatch
  calendarsColor: CalendarColors
  handleLeftSidebarToggle: () => void
  handleAddEventSidebarToggle: () => void
  onDateSelect?: (date: Date) => void
  onRangeSelect?: (startDate: Date | null, endDate: Date | null) => void
  selectedDateRange?: { start: Date | null; end: Date | null } | null


  filters: CalendarFilters
  onFilterChange: (filterType: string, value: any) => void
  onClearAllFilters: () => void
}

export type CalendarProps = {
  handleAddEventSidebarToggle: () => void
  handleLeftSidebarToggle?: () => void
  lgAbove?: boolean
  activeFiltersCount?: number
  selectedDate?: Date | null
  selectedDateRange?: { start: Date | null; end: Date | null } | null
  filters: CalendarFilters
  onDateChange?: (date: Date) => void
  onDateRangeChange?: (startDate: Date | null, endDate: Date | null) => void
}

export type AddEventSidebarType = {
  calendarStore: CalendarType
  addEventSidebarOpen: boolean
  handleAddEventSidebarToggle: () => void
}
