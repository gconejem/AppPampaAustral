'use client'

// React Imports
import { useState } from 'react'

// MUI Imports
import { useMediaQuery } from '@mui/material'
import type { Theme } from '@mui/material/styles'

// Third-party Imports
import { useDispatch, useSelector } from 'react-redux'

// Type Imports
import type { CalendarColors, CalendarType, ServicioTerreno } from '@/types/apps/calendarTypes'

// Component Imports
import Calendar from './Calendar'
import SidebarLeft from './SidebarLeft'
import AddEventSidebar from './AddEventSidebar'
import { REGIONES_CHILE } from '@/data/clientData'

// CalendarColors Object
const calendarsColor: CalendarColors = {
  Personal: 'error',
  Business: 'primary',
  Family: 'warning',
  Holiday: 'success',
  ETC: 'info'
}

// Interfaces para los filtros
interface Cliente {
  clienteId: number
  razonSocial: string
  rut: string
  nombreCliente: string
}

interface Obra {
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

interface Laboratorista {
  id: string
  name: string
  email: string
}

interface CalendarFilters {
  clientes: Cliente[]
  obras: Obra[]
  laboratoristas: Laboratorista[]
  sectoresComerciales: string[]
  regiones: string[]
  comunas: string[]
  tiposEvento: string[]
  serviciosTerreno: ServicioTerreno[]
}

const AppCalendar = () => {
  // States
  const [calendarApi, setCalendarApi] = useState<null | any>(null)
  const [leftSidebarOpen, setLeftSidebarOpen] = useState<boolean>(false)
  const [addEventSidebarOpen, setAddEventSidebarOpen] = useState<boolean>(false)
  // Inicializar con la fecha de hoy como rango seleccionado por defecto (hoy - hoy)
  const today = new Date()
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [selectedDateRange, setSelectedDateRange] = useState<{ start: Date | null; end: Date | null } | null>({
    start: today,
    end: today
  })


  // Estados para los filtros
  const [filters, setFilters] = useState<CalendarFilters>({
    clientes: [],
    obras: [],
    laboratoristas: [],
    sectoresComerciales: [],
    regiones: [],
    comunas: [],
    tiposEvento: [],
    serviciosTerreno: []
  })

  // Hooks
  const dispatch = useDispatch()
  const calendarStore = useSelector((state: { calendarReducer: CalendarType }) => state.calendarReducer)
  const lgAbove = useMediaQuery((theme: Theme) => theme.breakpoints.up('lg'))

  const activeFiltersCount =
    filters.clientes.length +
    filters.obras.length +
    filters.laboratoristas.length +
    filters.sectoresComerciales.length +
    filters.regiones.length +
    filters.comunas.length +
    filters.tiposEvento.length +
    filters.serviciosTerreno.length

  const handleLeftSidebarToggle = () => setLeftSidebarOpen(!leftSidebarOpen)

  const handleAddEventSidebarToggle = () => setAddEventSidebarOpen(!addEventSidebarOpen)

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date)
    // Limpiar el rango cuando se selecciona una fecha específica
    setSelectedDateRange(null)
  }

  const handleRangeSelect = (startDate: Date | null, endDate: Date | null) => {
    setSelectedDateRange({ start: startDate, end: endDate })
    // Limpiar la fecha específica cuando se selecciona un rango
    setSelectedDate(null)
  }



  const handleFilterChange = (filterType: string, value: any) => {
    setFilters(prev => {
      switch (filterType) {
        case 'Cliente': {
          const clientesSeleccionados: Cliente[] = value || []
          const normalizarRut = (rut?: string | null) => (rut || '').replace(/[.\-\s]/g, '').toUpperCase()
          const rutsValidos = new Set(clientesSeleccionados.map(c => normalizarRut(c.rut)))

          return {
            ...prev,
            clientes: clientesSeleccionados,
            obras:
              clientesSeleccionados.length > 0
                ? prev.obras.filter(obra => rutsValidos.has(normalizarRut(obra.rut)))
                : []
          }
        }
        case 'Obra':
          return {
            ...prev,
            obras: value
          }
        case 'ObraConCliente':
          // Selección de obra: se sincronizan los clientes correspondientes sin limpiar las obras
          return {
            ...prev,
            clientes: value.clientes,
            obras: value.obras
          }
        case 'Laboratorista':
          return {
            ...prev,
            laboratoristas: value
          }
        case 'SectorComercial':
          return {
            ...prev,
            sectoresComerciales: value
          }
        case 'Region': {
          // Mantener solo las comunas que pertenecen a las regiones seleccionadas
          const regionesSeleccionadas: string[] = value || []
          const comunasValidas = new Set(
            regionesSeleccionadas.flatMap(
              region => (REGIONES_CHILE as Record<string, { comunas: string[] }>)[region]?.comunas || []
            )
          )

          return {
            ...prev,
            regiones: regionesSeleccionadas,
            comunas: prev.comunas.filter(comuna => comunasValidas.has(comuna))
          }
        }
        case 'ComunaConRegion':
          // Selección de comuna: se prellenan las regiones correspondientes
          return {
            ...prev,
            regiones: value.regiones,
            comunas: value.comunas
          }
        case 'Comuna':
          return {
            ...prev,
            comunas: value
          }
        case 'TipoEvento':
          return {
            ...prev,
            tiposEvento: value
          }
        case 'ServicioTerreno':
          return {
            ...prev,
            serviciosTerreno: value
          }
        default:
          return prev
      }
    })
  }

  const handleClearAllFilters = () => {
    setFilters({
      clientes: [],
      obras: [],
      laboratoristas: [],
      sectoresComerciales: [],
      regiones: [],
      comunas: [],
      tiposEvento: [],
      serviciosTerreno: []
    })
  }

  return (
    <>
      <SidebarLeft
        mdAbove={lgAbove}
        dispatch={dispatch}
        calendarApi={calendarApi}
        calendarStore={calendarStore}
        calendarsColor={calendarsColor}
        leftSidebarOpen={leftSidebarOpen}
        handleLeftSidebarToggle={handleLeftSidebarToggle}
        handleAddEventSidebarToggle={handleAddEventSidebarToggle}
        onDateSelect={handleDateSelect}
        onRangeSelect={handleRangeSelect}
        filters={filters}
        onFilterChange={handleFilterChange}
        onClearAllFilters={handleClearAllFilters}
      />
      <div className='p-2 sm:p-4 lg:p-4 xl:p-5 pbe-0 flex-1 min-is-0 max-is-full overflow-x-hidden bg-backgroundPaper rounded'>
        <Calendar
          handleAddEventSidebarToggle={handleAddEventSidebarToggle}
          handleLeftSidebarToggle={handleLeftSidebarToggle}
          lgAbove={lgAbove}
          activeFiltersCount={activeFiltersCount}
          addEventSidebarOpen={addEventSidebarOpen}
          selectedDate={selectedDate}
          selectedDateRange={selectedDateRange}
          filters={filters}
          onDateChange={handleDateSelect}
          onDateRangeChange={handleRangeSelect}
        />
      </div>
      <AddEventSidebar
        addEventSidebarOpen={addEventSidebarOpen}
        handleAddEventSidebarToggle={handleAddEventSidebarToggle}
      />
    </>
  )
}

export default AppCalendar
