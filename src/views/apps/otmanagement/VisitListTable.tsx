'use client'

// React Imports
import { useEffect, useState, useMemo, useCallback } from 'react'

// Next Imports
import { useParams } from 'next/navigation'

// MUI Imports
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import Divider from '@mui/material/Divider'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'
import Grid from '@mui/material/Grid'
import { alpha, styled } from '@mui/material/styles'
import TablePagination from '@mui/material/TablePagination'
import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import type { SelectChangeEvent } from '@mui/material/Select'
import Select from '@mui/material/Select'
import FormControlLabel from '@mui/material/FormControlLabel'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Alert from '@mui/material/Alert'
import Snackbar from '@mui/material/Snackbar'
import Popover from '@mui/material/Popover'
import Tooltip from '@mui/material/Tooltip'
import Autocomplete from '@mui/material/Autocomplete'
import CircularProgress from '@mui/material/CircularProgress'
import InputAdornment from '@mui/material/InputAdornment'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import Switch from '@mui/material/Switch'
import SearchIcon from '@mui/icons-material/Search'

// Third-party Imports
import { rankItem } from '@tanstack/match-sorter-utils'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel
} from '@tanstack/react-table'
import type { ColumnDef, FilterFn } from '@tanstack/react-table'
import type { RankingInfo } from '@tanstack/match-sorter-utils'
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import { es } from 'date-fns/locale'
import * as XLSX from 'xlsx'

// Type Imports
import type { ThemeColor } from '@core/types'

// Component Imports
import TableFilters from './TableFilters'
import AddUserDrawer from './AddUserDrawer'
import OptionMenu from '@core/components/option-menu'
import CustomAvatar from '@core/components/mui/Avatar'
import PDFModal from './components/PDFModal'
import AceptacionVisitaPDF from './pdfs/AceptacionVisitaPDF'
import VisitSummaryCards, { calculateVisitSummaryStats, matchesVisitKpiFilter } from './VisitSummaryCards'
import type { VisitKpiFilter } from './VisitSummaryCards'
import type { OrdenTrabajo } from '@/types/otTypes'

// Util Imports
import { getInitials } from '@/utils/getInitials'
import { parseDateFromBackend } from '@/utils/dateUtils'
import { normalizarRut } from '@/utils/rut-utils'
import { SECTORES_COMERCIALES } from '@/constants/sectoresComerciales'
import { REGIONES_CHILE } from '@/data/clientData'

// Style Imports
import tableStyles from '@core/styles/table.module.css'

// Imports para permisos - NUEVO
import { usePermissions } from '@/hooks/usePermissions'
import { permisos } from '@/permisos/permisos'


declare module '@tanstack/table-core' {
  interface FilterFns {
    fuzzy: FilterFn<unknown>
    global: FilterFn<unknown>
  }
  interface FilterMeta {
    itemRank: RankingInfo
  }
}

type UserRoleType = {
  [key: string]: { icon: string; color: string }
}

type UserStatusType = {
  [key: string]: ThemeColor
}

// Styled Components
const Icon = styled('i')({})

const fuzzyFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  // Rank the item
  const itemRank = rankItem(row.getValue(columnId), value)

  // Store the itemRank info
  addMeta({
    itemRank
  })

  // Return if the item should be filtered in/out
  return itemRank.passed
}

// Filtro global personalizado que busca en todas las columnas relevantes
const globalFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  const searchValue = value.toLowerCase()
  const rowData = row.original as Agenda

  // Campos donde buscar
  const searchFields = [
    // Fecha (formateada)
    rowData.fechaInicio ? parseDateFromBackend(rowData.fechaInicio.toString()).toLocaleDateString('es-ES') : '',
    // Hora (formateada HH:MM)
    rowData.fechaInicio ? (() => {
      const date = parseDateFromBackend(rowData.fechaInicio.toString())
      return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
    })() : '',
    // Laboratorista
    rowData.asignados?.[0]?.user?.name || '',
    // Cliente
    rowData.cliente?.nombreCliente || '',
    // RUT del cliente
    rowData.cliente?.rut || '',
    // Nombre de obra
    rowData.obra?.nombreObra || '',
    // Número de obra
    rowData.obra?.numeroObra || '',
    // Comuna
    rowData.comuna || rowData.obra?.comuna || '',
    // Región
    rowData.obra?.region || '',
    // Sector comercial
    rowData.sectorComercial || '',
    // Estado
    rowData.estado || '',
    // Servicios
    ...(rowData.servicios?.map(s => s.servicio) || []),
    ...(rowData.servicios?.map(s => s.codigo) || []),
    ...(rowData.servicios?.map(s => s.observacion) || []),
    // Título de la visita
    rowData.titulo || '',
    // Tipo de visita
    rowData.tipoVisita || '',
    // Hora llegada y hora salida (datos adicionales de tiempo)
    rowData.horaLlegada || '',
    rowData.horaSalida || ''
  ]

  // Buscar en todos los campos
  const found = searchFields.some(field =>
    field && field.toString().toLowerCase().includes(searchValue)
  )

  // Para compatibilidad con react-table, retornamos el ranking
  const itemRank = rankItem(searchFields.join(' '), value)
  addMeta({ itemRank })

  return found
}

const userRoleObj: UserRoleType = {
  admin: { icon: 'ri-vip-crown-line', color: 'error' },
  author: { icon: 'ri-computer-line', color: 'warning' },
  editor: { icon: 'ri-edit-box-line', color: 'info' },
  maintainer: { icon: 'ri-pie-chart-2-line', color: 'success' },
  subscriber: { icon: 'ri-user-3-line', color: 'primary' }
}

const userStatusObj: UserStatusType = {
  active: 'success',
  pending: 'warning',
  inactive: 'secondary'
}

const REGIONES_MAP = REGIONES_CHILE as Record<string, { comunas: string[] }>
const TODAS_LAS_COMUNAS = Array.from(
  new Set(Object.values(REGIONES_MAP).flatMap(region => region.comunas || []))
).sort((a, b) => a.localeCompare(b, 'es'))

const OPCIONES_SECTORES_COMERCIALES = SECTORES_COMERCIALES.map(sector => sector.label)

// Universo P2: desde Agendada en adelante, excluyendo Creada, Eliminada y Suspendida desde oficina
const ESTADOS_UNIVERSO_P2 = [
  'AGENDADA',
  'SUSPENDIDA_TERRENO',
  'COMPLETADA',
  'EN_REVISION',
  'RECIBIDA_PARCIAL',
  'RECIBIDA_OK',
  'CODIFICADA',
  'ANULADA'
] as const

// Filtro rápido "Por recibir": Completadas, Suspendidas en Terreno, En Revisión y Recibidas Parciales
const ESTADOS_POR_RECIBIR = [
  'COMPLETADA',
  'SUSPENDIDA_TERRENO',
  'EN_REVISION',
  'RECIBIDA_PARCIAL'
] as const

const ESTADO_LABELS: Record<string, string> = {
  AGENDADA: 'Agendada',
  SUSPENDIDA_TERRENO: 'Suspendida en Terreno',
  COMPLETADA: 'Completada',
  EN_REVISION: 'En Revisión',
  RECIBIDA_PARCIAL: 'Recibida Parcial',
  RECIBIDA_OK: 'Recibida OK',
  CODIFICADA: 'Codificada',
  ANULADA: 'Anulada'
}

export interface VisitGeneralFilters {
  fechaInicio: string
  fechaFin: string
  clienteId?: string
  obraId?: string
  laboratorista?: string
  sectorComercial?: string
  comuna?: string
}

interface ClienteFilterOption {
  clienteId: number
  nombreCliente: string
  razonSocial?: string
  rut: string
}

interface ObraFilterOption {
  obraId: number
  nombreObra: string
  numeroObra: string
  rut?: string
  nombreCliente?: string
  comuna?: string
}

// Types
interface Agenda {
  id: number
  titulo: string
  tipoVisita: string
  fechaInicio: Date
  fechaFin: Date
  estado: string
  comuna?: string | null
  sectorComercial?: string | null
  horaLlegada?: string
  horaSalida?: string
  movilizacion?: string
  kmAdicionales?: string
  comprobanteVisitaJSON?: any
  cliente?: {
    nombreCliente: string
    rut?: string
  }
  obra?: {
    nombreObra: string
    numeroObra?: string
    comuna?: string
    region?: string
  }
  asignados?: Array<{
    userId: string
    user?: {
      name: string
    }
  }>
  ordenesTrabajo?: OrdenTrabajo[]
  servicios?: Array<{
    id: number
    codigo: string
    servicio: string
    cantidad: number
    observacion?: string
    esSegundaVisita: boolean
  }>
}

const VisitListTable = ({
  tableData,
  onVisitSelect,
  selectedVisit,
  onFiltersChange,
  onSelectedVisitsChange,
  onVisitStatusChange
}: {
  tableData: Agenda[]
  onVisitSelect: (visit: Agenda | null) => void
  selectedVisit: Agenda | null
  onFiltersChange?: (filters: VisitGeneralFilters) => void
  onSelectedVisitsChange?: (visits: Agenda[]) => void
  onVisitStatusChange?: () => void
}) => {
  // Hook de permisos
  const { hasPermission } = usePermissions()
  
  // Verificar si el usuario solo tiene permisos de lectura
  const soloLectura =
    hasPermission(permisos.agenda.ver) &&
    !hasPermission(permisos.agenda.crear) &&
    !hasPermission(permisos.agenda.editar) &&
    !hasPermission(permisos.agenda.eliminar)

  // States
  const [addUserOpen, setAddUserOpen] = useState(false)
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null) // Solo permite una selección de fila
  const [data, setData] = useState<Agenda[]>([])
  const [loading, setLoading] = useState(false)
  const [globalFilterValue, setGlobalFilterValue] = useState('')
  const [selectedLaboratorista, setSelectedLaboratorista] = useState('')
  const [selectedSectorComercial, setSelectedSectorComercial] = useState('')
  const [selectedComuna, setSelectedComuna] = useState('')
  const [selectedEstado, setSelectedEstado] = useState<string[]>([...ESTADOS_POR_RECIBIR])
  const [activeKpiFilter, setActiveKpiFilter] = useState<VisitKpiFilter>(null)
  const [fechaInicio, setFechaInicio] = useState('')
  const [fechaFin, setFechaFin] = useState('')
  const [pdfModalOpen, setPdfModalOpen] = useState(false)
  const [selectedOT, setSelectedOT] = useState<OrdenTrabajo | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [detallesModalOpen, setDetallesModalOpen] = useState(false)
  const [editedVisit, setEditedVisit] = useState<Partial<Agenda>>({})
  const [isChangeStatusOpen, setIsChangeStatusOpen] = useState(false)
  const [selectedVisitForStatus, setSelectedVisitForStatus] = useState<Agenda | null>(null)
  const [newStatus, setNewStatus] = useState('')
  const [alertOpen, setAlertOpen] = useState(false)
  const [alertMessage, setAlertMessage] = useState('')
  const [alertSeverity, setAlertSeverity] = useState<'success' | 'error' | 'warning'>('success')

  // Nuevo estado para manejar selección múltiple
  const [selectedVisits, setSelectedVisits] = useState<Agenda[]>([])
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false)
  const [bulkNewStatus, setBulkNewStatus] = useState('')

  // Estados para el modal de edición masiva (similar al modal especial)
  const [bulkSpecialObservaciones, setBulkSpecialObservaciones] = useState('')
  const [bulkMotivoSuspension, setBulkMotivoSuspension] = useState('')
  const [bulkObservacionSuspendida, setBulkObservacionSuspendida] = useState('')

  // Verificar si todas las visitas seleccionadas tienen el mismo estado
  const allSelectedHaveSameStatus = useMemo(() => {
    console.log('🔍 Verificando estados de visitas seleccionadas:', {
      count: selectedVisits.length,
      visitas: selectedVisits.map(v => ({ id: v.id, estado: v.estado }))
    })

    if (selectedVisits.length === 0) return false
    if (selectedVisits.length === 1) return true

    const firstStatus = selectedVisits[0].estado
    const allSame = selectedVisits.every(visit => visit.estado === firstStatus)

    console.log('🔍 Resultado validación estados:', {
      firstStatus,
      allSame,
      estados: selectedVisits.map(v => v.estado)
    })

    return allSame
  }, [selectedVisits])

  // Obtener el estado común de las visitas seleccionadas
  const commonSelectedStatus = useMemo(() => {
    if (selectedVisits.length === 0) return ''
    return selectedVisits[0].estado
  }, [selectedVisits])

  // Función específica para obtener estados disponibles en el modal de cambio masivo
  const getAvailableStatesForBulkEdit = (currentStatus: string) => {
    // Los tres estados que permiten cambio masivo entre sí
    const bulkEditStates = ['EN_REVISION', 'ANULADA', 'RECIBIDA_OK']

    if (bulkEditStates.includes(currentStatus)) {
      // Retornar todos los estados del grupo excepto el actual
      return bulkEditStates.filter(estado => estado !== currentStatus)
    }

    // Para otros estados, no hay cambios disponibles
    return []
  }

  // Verificar si el estado común es uno de los permitidos para cambio masivo
  const isAllowedStatusForBulkChange = useMemo(() => {
    if (!commonSelectedStatus) return false

    const allowedStatuses = ['EN_REVISION', 'ANULADA', 'RECIBIDA_OK']
    return allowedStatuses.includes(commonSelectedStatus)
  }, [commonSelectedStatus])

  // Estados disponibles para el modal de bulk edit
  const availableStatesForBulkEdit = useMemo(() => {
    return getAvailableStatesForBulkEdit(commonSelectedStatus)
  }, [commonSelectedStatus])

  // Verificar si hay estados disponibles para cambiar
  const hasAvailableStatesForBulkEdit = useMemo(() => {
    return availableStatesForBulkEdit.length > 0
  }, [availableStatesForBulkEdit])

  // Estado para el modal de cambio de estado especial (botón !)
  const [isSpecialStatusOpen, setIsSpecialStatusOpen] = useState(false)
  const [specialStatus, setSpecialStatus] = useState('')
  const [specialObservaciones, setSpecialObservaciones] = useState('')
  const [motivoSuspension, setMotivoSuspension] = useState('')
  const [observacionSuspendida, setObservacionSuspendida] = useState('')

  // Estado para laboratoristas
  const [laboratoristas, setLaboratoristas] = useState<Array<{ id: string, name: string }>>([])
  const [loadingLaboratoristas, setLoadingLaboratoristas] = useState(false)

  // Estados para edición de servicios
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null)
  const [editedServiceData, setEditedServiceData] = useState<{
    cantidad: number
    observacion: string
  }>({ cantidad: 0, observacion: '' })

  // Estados para el buscador de servicios (similar a AddEventSidebar)
  const [serviciosBuscador, setServiciosBuscador] = useState<any[]>([])
  const [servicioSeleccionadoBuscador, setServicioSeleccionadoBuscador] = useState<any | null>(null)
  const [selectedArea, setSelectedArea] = useState('')
  const [selectedTipo, setSelectedTipo] = useState('Terreno')
  const [selectedFamilia, setSelectedFamilia] = useState('')
  const [tipos, setTipos] = useState<string[]>([])
  const [familias, setFamilias] = useState<Array<{ id: number; nombre: string; areaId: number }>>([])
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(null)
  const [areas, setAreas] = useState<Array<{ id: number; nombre: string }>>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [serviciosBuscadorAnchorEl, setServiciosBuscadorAnchorEl] = useState<null | HTMLElement>(null)
  const [loadingProductos, setLoadingProductos] = useState(false)
  const [showOnlyPaquetes, setShowOnlyPaquetes] = useState(false)
  const [filteredProductos, setFilteredProductos] = useState<any[]>([])
  const [totalProductos, setTotalProductos] = useState(0)
  const [productsPage, setProductsPage] = useState(0)
  const ITEMS_PER_PAGE = 10

  // Estados para filtros de cliente y obra (búsqueda ligera en backend y prellenado bidireccional)
  const [selectedCliente, setSelectedCliente] = useState<ClienteFilterOption | null>(null)
  const [selectedObra, setSelectedObra] = useState<ObraFilterOption | null>(null)
  const [clienteFiltroManual, setClienteFiltroManual] = useState(false)
  const [clientes, setClientes] = useState<ClienteFilterOption[]>([])
  const [obras, setObras] = useState<ObraFilterOption[]>([])
  const [loadingClientes, setLoadingClientes] = useState(false)
  const [loadingObras, setLoadingObras] = useState(false)
  const [clienteAutocompleteOpen, setClienteAutocompleteOpen] = useState(false)
  const [obraAutocompleteOpen, setObraAutocompleteOpen] = useState(false)

  // Estado para controlar si se debe limpiar la selección después de cargar datos
  const [shouldClearSelection, setShouldClearSelection] = useState(false)

  // Estados para búsqueda por texto
  const [clienteSearchValue, setClienteSearchValue] = useState('')
  const [obraSearchValue, setObraSearchValue] = useState('')

  // Estados para el modal de recepcionar
  const [isRecepcionarModalOpen, setIsRecepcionarModalOpen] = useState(false)
  const [observacionesRecepcion, setObservacionesRecepcion] = useState('')

  // Estado para servicios filtrados del modal (solo área "Servicios")
  const [serviciosFiltradosModal, setServiciosFiltradosModal] = useState<Array<{
    id: number
    codigo: string
    servicio: string
    cantidad: number
    observacion?: string
    esSegundaVisita: boolean
  }>>([])

  // Estado para el popover de obra
  const [popoverAnchor, setPopoverAnchor] = useState<HTMLElement | null>(null)
  const [popoverContent, setPopoverContent] = useState('')

  // Funciones para manejar el popover
  const handlePopoverOpen = (event: React.MouseEvent<HTMLElement>, nombreObra: string) => {
    setPopoverAnchor(event.currentTarget)
    setPopoverContent(`Nombre Obra: ${nombreObra}`)
  }

  const handlePopoverClose = () => {
    setPopoverAnchor(null)
    setPopoverContent('')
  }

  const isPopoverOpen = Boolean(popoverAnchor)

  // Hooks
  // const { lang: locale } = useParams()

  // Función para cargar laboratoristas desde el backend
  const fetchLaboratoristas = async () => {
    try {
      setLoadingLaboratoristas(true)
      const response = await fetch('/api/equipos/laboratoristas')

      if (!response.ok) {
        throw new Error('Error al cargar laboratoristas')
      }

      const data = await response.json()
      // Ordenar laboratoristas por nombre
      const sortedLaboratoristas = data
        .map((lab: any) => ({
          id: lab.id,
          name: lab.name
        }))
        .sort((a: any, b: any) => a.name.localeCompare(b.name))

      setLaboratoristas(sortedLaboratoristas)
    } catch (error) {
      console.error('Error al cargar laboratoristas:', error)
      setAlertSeverity('error')
      setAlertMessage('Error al cargar la lista de laboratoristas')
      setAlertOpen(true)
    } finally {
      setLoadingLaboratoristas(false)
    }
  }

  // Búsqueda remota ligera de clientes (debounce)
  useEffect(() => {
    const trimmedSearch = clienteSearchValue.trim()
    if (!clienteAutocompleteOpen && !trimmedSearch) return

    const controller = new AbortController()
    const delayMs = trimmedSearch ? 250 : 0

    const timer = setTimeout(async () => {
      try {
        setLoadingClientes(true)
        const params = new URLSearchParams({
          lite: 'true',
          limit: '30'
        })
        if (trimmedSearch) {
          params.set('search', trimmedSearch)
        }
        const response = await fetch(`/api/clientes?${params.toString()}`, { signal: controller.signal })
        if (!response.ok) {
          setClientes([])
          return
        }
        const data = await response.json()
        const normalized: ClienteFilterOption[] = (Array.isArray(data) ? data : [])
          .filter((cliente: any) => cliente.clienteId && (cliente.nombreCliente || cliente.razonSocial))
          .map((cliente: any) => ({
            clienteId: cliente.clienteId,
            nombreCliente: cliente.nombreCliente || cliente.razonSocial,
            razonSocial: cliente.razonSocial,
            rut: cliente.rut || ''
          }))
        setClientes(normalized)
      } catch (error: any) {
        if (error?.name !== 'AbortError') {
          console.error('Error al buscar clientes:', error)
          setClientes([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingClientes(false)
        }
      }
    }, delayMs)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [clienteAutocompleteOpen, clienteSearchValue])

  // Asegurar que el cliente seleccionado siempre esté presente en las opciones
  const clientesOptions = useMemo(() => {
    if (selectedCliente && !clientes.some(c => c.clienteId === selectedCliente.clienteId)) {
      return [selectedCliente, ...clientes]
    }
    return clientes
  }, [clientes, selectedCliente])

  // Búsqueda remota ligera de obras activas (filtra por cliente solo si el cliente se eligió manualmente)
  useEffect(() => {
    const trimmedSearch = obraSearchValue.trim()
    if (!obraAutocompleteOpen && !clienteFiltroManual && !trimmedSearch) return

    const controller = new AbortController()
    const delayMs = trimmedSearch ? 250 : 0

    const timer = setTimeout(async () => {
      try {
        setLoadingObras(true)
        const params = new URLSearchParams({
          lite: 'true',
          estadoObra: 'activa',
          limit: '30'
        })
        if (clienteFiltroManual && selectedCliente) {
          if (selectedCliente.rut) {
            params.set('rut', selectedCliente.rut)
          } else {
            params.set('clienteId', String(selectedCliente.clienteId))
          }
        }
        if (trimmedSearch) {
          params.set('search', trimmedSearch)
        }
        const response = await fetch(`/api/obras?${params.toString()}`, { signal: controller.signal })
        if (!response.ok) {
          setObras([])
          return
        }
        const data = await response.json()
        const normalized: ObraFilterOption[] = (Array.isArray(data) ? data : [])
          .filter((obra: any) => obra.obraId && (obra.numeroObra || obra.nombreObra))
          .map((obra: any) => ({
            obraId: obra.obraId,
            nombreObra: obra.nombreObra || '',
            numeroObra: obra.numeroObra || 'S/N',
            rut: obra.rut || '',
            nombreCliente: obra.nombreCliente || obra.razonSocial || '',
            comuna: obra.comuna || ''
          }))
          .sort((a, b) => (parseInt(b.numeroObra, 10) || 0) - (parseInt(a.numeroObra, 10) || 0))
        setObras(normalized)
      } catch (error: any) {
        if (error?.name !== 'AbortError') {
          console.error('Error al buscar obras:', error)
          setObras([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingObras(false)
        }
      }
    }, delayMs)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [obraAutocompleteOpen, obraSearchValue, clienteFiltroManual, selectedCliente])

  // Asegurar que la obra seleccionada siempre esté presente en las opciones
  const obrasOptions = useMemo(() => {
    if (selectedObra && !obras.some(o => o.obraId === selectedObra.obraId)) {
      return [selectedObra, ...obras]
    }
    return obras
  }, [obras, selectedObra])

  // Buscar cliente correspondiente a una obra cuando se filtra directamente por obra
  const buscarClientePorObra = useCallback(
    async (obra: ObraFilterOption): Promise<ClienteFilterOption | null> => {
      if (!obra.rut) return null
      const rutNorm = normalizarRut(obra.rut)
      const localMatch = clientesOptions.find(c => c.rut && normalizarRut(c.rut) === rutNorm)
      if (localMatch) return localMatch

      try {
        const res = await fetch(`/api/clientes?lite=true&rut=${encodeURIComponent(obra.rut)}&limit=1`)
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data) && data.length > 0) {
            const c = data[0]
            return {
              clienteId: c.clienteId,
              nombreCliente: c.nombreCliente || c.razonSocial,
              razonSocial: c.razonSocial,
              rut: c.rut || ''
            }
          }
        }
      } catch (error) {
        console.error('Error al buscar cliente de la obra:', error)
      }
      return null
    },
    [clientesOptions]
  )

  // Función para obtener los servicios de una visita específica desde el backend
  const fetchVisitaServicios = async (visitaId: number) => {
    try {
      console.log('Cargando servicios de la visita:', visitaId)
      const response = await fetch(`/api/agenda/${visitaId}`)

      if (!response.ok) {
        throw new Error(`Error al cargar servicios de la visita: ${response.status}`)
      }

      const data = await response.json()
      console.log('Datos de la visita cargados:', data)

      // Obtener todos los productos del área "Servicios" para verificar
      const productosResponse = await fetch('/api/productos?area=Servicios&limit=1000')
      let productosServicios: any[] = []

      if (productosResponse.ok) {
        const productosData = await productosResponse.json()
        productosServicios = productosData.productos || []
      }

      // Filtrar solo servicios del área "Servicios"
      const serviciosFiltrados = data.servicios?.filter((servicio: any) => {
        // Verificar si el código del servicio corresponde a un producto del área "Servicios"
        const productoCorrespondiente = productosServicios.find(
          producto => producto.sku === servicio.codigo
        )
        return productoCorrespondiente !== undefined
      }) || []

      console.log('Servicios filtrados del área Servicios:', serviciosFiltrados.length, 'de', data.servicios?.length || 0, 'total')

      return serviciosFiltrados
    } catch (error) {
      console.error('Error al cargar servicios de la visita:', error)
      setAlertSeverity('error')
      setAlertMessage('Error al cargar los servicios de la visita')
      setAlertOpen(true)
      return []
    }
  }

  // Función para cargar datos desde el backend con filtros generales (independiente de filtros de estado)
  const fetchVisitasWithFilters = async (filters: VisitGeneralFilters) => {
    try {
      setLoading(true)

      // Construir parámetros de consulta
      const params = new URLSearchParams()
      if (filters.fechaInicio) params.append('fechaInicio', filters.fechaInicio)
      if (filters.fechaFin) params.append('fechaFin', filters.fechaFin)
      if (filters.laboratorista) params.append('laboratorista', filters.laboratorista)
      if (filters.clienteId) params.append('clienteId', filters.clienteId)
      if (filters.obraId) params.append('obraId', filters.obraId)
      if (filters.sectorComercial) params.append('sectoresComerciales', filters.sectorComercial)
      if (filters.comuna) params.append('comunas', filters.comuna)

      const response = await fetch(`/api/agenda?${params.toString()}`)

      if (!response.ok) {
        throw new Error('Error al cargar las visitas')
      }

      const visitas = await response.json()

      // Ordenar las visitas de la más antigua a la más reciente por fechaInicio
      const visitasOrdenadas = visitas.sort((a: Agenda, b: Agenda) => {
        const fechaA = parseDateFromBackend(a.fechaInicio.toString())
        const fechaB = parseDateFromBackend(b.fechaInicio.toString())
        return fechaA.getTime() - fechaB.getTime()
      })

      setData(visitasOrdenadas)

      // Limpiar selección si se solicitó (como cuando se limpian filtros)
      if (shouldClearSelection) {
        console.log('🧹 Limpiando selección después de cargar datos como se solicitó')
        setSelectedVisits([])
        onVisitSelect(null)
        setShouldClearSelection(false) // Resetear la bandera
      }
    } catch (error) {
      console.error('Error al cargar visitas:', error)
      setAlertSeverity('error')
      setAlertMessage('Error al cargar las visitas: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    } finally {
      setLoading(false)
    }
  }

  const formatLocalDate = (date: Date): string => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const getDefaultDateRange = (): { fechaInicio: string, fechaFin: string } => {
    const today = new Date()
    const start = new Date(today)
    start.setDate(start.getDate() - 6)
    return {
      fechaInicio: formatLocalDate(start),
      fechaFin: formatLocalDate(today)
    }
  }

  // Efecto para inicializar fechas con los últimos 7 días y cargar laboratoristas
  useEffect(() => {
    console.log('Inicializando VisitListTable...')
    const { fechaInicio: defaultFechaInicio, fechaFin: defaultFechaFin } = getDefaultDateRange()

    setFechaInicio(defaultFechaInicio)
    setFechaFin(defaultFechaFin)

    fetchLaboratoristas()
  }, [])

  // Efecto para cargar datos cuando cambian período o filtros generales (independiente del filtro de estados)
  useEffect(() => {
    if (fechaInicio || fechaFin) {
      fetchVisitasWithFilters({
        fechaInicio,
        fechaFin,
        laboratorista: selectedLaboratorista || undefined,
        clienteId: selectedCliente ? String(selectedCliente.clienteId) : undefined,
        obraId: selectedObra ? String(selectedObra.obraId) : undefined,
        sectorComercial: selectedSectorComercial || undefined,
        comuna: selectedComuna || undefined
      })
    }
  }, [fechaInicio, fechaFin, selectedLaboratorista, selectedCliente, selectedObra, selectedSectorComercial, selectedComuna])

  // KPIs calculados según período y filtros generales, independientemente del filtro de estados
  const summaryStats = useMemo(() => calculateVisitSummaryStats(data), [data])

  const isTodosActive = useMemo(
    () =>
      activeKpiFilter === null &&
      selectedEstado.length === ESTADOS_UNIVERSO_P2.length &&
      ESTADOS_UNIVERSO_P2.every(estado => selectedEstado.includes(estado)),
    [activeKpiFilter, selectedEstado]
  )

  const isPorRecibirActive = useMemo(
    () =>
      activeKpiFilter === null &&
      selectedEstado.length === ESTADOS_POR_RECIBIR.length &&
      ESTADOS_POR_RECIBIR.every(estado => selectedEstado.includes(estado)),
    [activeKpiFilter, selectedEstado]
  )

  // Aplicar filtro de KPI o filtros de estado del universo P2 sobre los datos del período y filtros generales
  const filteredData = useMemo(() => {
    if (activeKpiFilter !== null) {
      return data.filter(visit => matchesVisitKpiFilter(visit.estado, activeKpiFilter))
    }

    if (selectedEstado.length === 0) {
      return []
    }

    return data.filter(visit => selectedEstado.includes(visit.estado))
  }, [data, activeKpiFilter, selectedEstado])

  // Mantener la selección sincronizada con las visitas visibles tras cambiar filtros o estados
  useEffect(() => {
    setSelectedVisits(prev => {
      if (prev.length === 0) return prev
      const visibleById = new Map(filteredData.map(v => [v.id, v]))
      const next = prev.map(v => visibleById.get(v.id)).filter((v): v is Agenda => Boolean(v))
      const unchanged = next.length === prev.length && next.every((v, index) => v === prev[index])
      return unchanged ? prev : next
    })
  }, [filteredData])

  // Efecto para notificar cambios de filtros generales al componente padre (sincronizados con tabla de OTs)
  useEffect(() => {
    if (onFiltersChange && (fechaInicio || fechaFin)) {
      onFiltersChange({
        fechaInicio,
        fechaFin,
        clienteId: selectedCliente ? String(selectedCliente.clienteId) : undefined,
        obraId: selectedObra ? String(selectedObra.obraId) : undefined,
        laboratorista: selectedLaboratorista || undefined,
        sectorComercial: selectedSectorComercial || undefined,
        comuna: selectedComuna || undefined
      })
    }
  }, [fechaInicio, fechaFin, selectedCliente, selectedObra, selectedLaboratorista, selectedSectorComercial, selectedComuna, onFiltersChange])

  // Efecto para notificar cambios en las visitas seleccionadas al componente padre
  useEffect(() => {
    if (onSelectedVisitsChange) {
      onSelectedVisitsChange(selectedVisits)
    }
  }, [selectedVisits, onSelectedVisitsChange])

  // Efecto para depurar la carga de clientes
  useEffect(() => {
    console.log('Estado de clientes actualizado:', clientes.length, 'clientes cargados')
  }, [clientes])

  // Efecto para depurar la carga de obras
  useEffect(() => {
    console.log('Estado de obras actualizado:', obras.length, 'obras cargadas')
  }, [obras])

  // Cargar tipos y familias para el buscador de servicios
  useEffect(() => {
    // Cargar todos los servicios para obtener tipos y familias únicas
    fetch('/api/productos?limit=1000')
      .then(res => {
        if (!res.ok) {
          throw new Error('Error al cargar servicios')
        }
        return res.json()
      })
      .then(response => {
        const data = response.productos || []

        // Obtener tipos únicos
        const uniqueTipos = Array.from(new Set(data.map((s: any) => s.tipo || 'Sin tipo')))
          .filter(tipo => tipo)
          .sort()

        // Obtener familias únicas
        const uniqueFamilias = Array.from(new Set(data.map((s: any) => s.familia || 'Sin familia')))
          .filter(familia => familia)
          .sort()

        setTipos(uniqueTipos as string[])
        setFamilias(uniqueFamilias.map((f, index) => ({ id: index, nombre: String(f), areaId: 0 })))
        setServiciosBuscador(data)
      })
      .catch(error => {
        console.error('Error al cargar servicios:', error)
        setAlertSeverity('error')
        setAlertMessage('Error al cargar los servicios')
        setAlertOpen(true)
        setServiciosBuscador([])
      })
  }, [])

  // Cargar áreas para el buscador de servicios
  useEffect(() => {
    fetch('/api/areas')
      .then(res => {
        if (!res.ok) {
          throw new Error('Error al cargar áreas')
        }
        return res.json()
      })
      .then(data => {
        console.log('Áreas cargadas:', data)
        setAreas(data)
      })
      .catch(error => {
        console.error('Error al cargar áreas:', error)
        setAlertSeverity('error')
        setAlertMessage('Error al cargar las áreas')
        setAlertOpen(true)
        setAreas([])
      })
  }, [])

  // Cargar familias cuando se selecciona un área
  useEffect(() => {
    if (selectedAreaId) {
      fetch(`/api/familias?areaId=${selectedAreaId}`)
        .then(res => {
          if (!res.ok) {
            throw new Error('Error al cargar familias')
          }
          return res.json()
        })
        .then(data => {
          console.log('Familias cargadas:', data)
          setFamilias(data)
        })
        .catch(error => {
          console.error('Error al cargar familias:', error)
          setAlertSeverity('error')
          setAlertMessage('Error al cargar las familias')
          setAlertOpen(true)
          setFamilias([])
        })
    } else {
      setFamilias([])
    }
  }, [selectedAreaId])

  // Efecto de paginación para productos
  useEffect(() => {
    if (serviciosBuscadorAnchorEl) { // Solo ejecutar cuando el popover está abierto
      const params = new URLSearchParams()
      params.append('page', (productsPage + 1).toString())
      params.append('limit', ITEMS_PER_PAGE.toString())
      if (searchTerm) params.append('search', searchTerm)
      if (selectedArea) params.append('area', selectedArea)
      if (selectedTipo) params.append('tipo', selectedTipo)
      if (selectedFamilia) params.append('familia', selectedFamilia)

      fetch(`/api/productos?${params.toString()}`)
        .then(res => {
          if (!res.ok) {
            throw new Error('Error al cargar servicios')
          }
          return res.json()
        })
        .then(response => {
          const data = response.productos || []
          setFilteredProductos(data)
          setTotalProductos(Number.isFinite(response.total) ? Number(response.total) : 0)
        })
        .catch(error => {
          console.error('Error al cargar servicios paginados:', error)
          setAlertSeverity('error')
          setAlertMessage('Error al cargar los servicios')
          setAlertOpen(true)
          setFilteredProductos([])
          setTotalProductos(0)
        })
    }
  }, [productsPage, searchTerm, selectedArea, selectedTipo, selectedFamilia, serviciosBuscadorAnchorEl])

  // Resetear la página cuando cambien los filtros
  useEffect(() => {
    if (serviciosBuscadorAnchorEl) {
      setProductsPage(0)
    }
  }, [selectedArea, selectedTipo, selectedFamilia, searchTerm])



  const handleToggleKpiFilter = (filter: Exclude<VisitKpiFilter, null>) => {
    setActiveKpiFilter(prev => (prev === filter ? null : filter))
  }

  const handleEstadoChange = (event: SelectChangeEvent<string[]>) => {
    const value = event.target.value
    const newValue = typeof value === 'string' ? value.split(',') : value
    setActiveKpiFilter(null)
    setSelectedEstado(newValue.filter(estado => (ESTADOS_UNIVERSO_P2 as readonly string[]).includes(estado)))
  }

  const handleSelectTodos = () => {
    setActiveKpiFilter(null)
    setSelectedEstado([...ESTADOS_UNIVERSO_P2])
  }

  const handleSelectPorRecibir = () => {
    setActiveKpiFilter(null)
    setSelectedEstado([...ESTADOS_POR_RECIBIR])
  }

  const handleClienteChange = (cliente: ClienteFilterOption | null) => {
    setSelectedCliente(cliente)
    setClienteFiltroManual(Boolean(cliente))

    if (!cliente) {
      setSelectedObra(null)
      setObraSearchValue('')
      return
    }

    // Si hay una obra seleccionada de otro cliente, limpiarla
    if (selectedObra && (!selectedObra.rut || normalizarRut(selectedObra.rut) !== normalizarRut(cliente.rut))) {
      setSelectedObra(null)
      setObraSearchValue('')
    }
  }

  const handleObraChange = async (obra: ObraFilterOption | null) => {
    setSelectedObra(obra)

    if (!obra) {
      if (!clienteFiltroManual) {
        setSelectedCliente(null)
        setClienteSearchValue('')
      }
      return
    }

    // Si no se eligió cliente manualmente (o no había cliente), prellenar el cliente de la obra
    if (!clienteFiltroManual || !selectedCliente) {
      const clienteObra = await buscarClientePorObra(obra)
      if (clienteObra) {
        setSelectedCliente(clienteObra)
      }
    }
  }

  const handleLimpiarFiltros = () => {
    const { fechaInicio: defaultFechaInicio, fechaFin: defaultFechaFin } = getDefaultDateRange()
    setShouldClearSelection(true)
    setFechaInicio(defaultFechaInicio)
    setFechaFin(defaultFechaFin)
    setSelectedCliente(null)
    setClienteFiltroManual(false)
    setClienteSearchValue('')
    setSelectedObra(null)
    setObraSearchValue('')
    setSelectedLaboratorista('')
    setSelectedSectorComercial('')
    setSelectedComuna('')
    setSelectedEstado([...ESTADOS_POR_RECIBIR])
    setActiveKpiFilter(null)
    setGlobalFilterValue('')
    setSelectedVisits([])
    onVisitSelect(null)
  }

  const handleRowSelection = (row: Agenda) => {
    console.log('📋 Selección de fila:', {
      rowId: row.id,
      estado: row.estado,
      currentSelected: selectedVisits.map(v => ({ id: v.id, estado: v.estado }))
    })

    // Si es la fila seleccionada actualmente en el detalle, mantener el comportamiento de deselección
    if (selectedVisit?.id === row.id) {
      onVisitSelect(null)

      // Remover de la lista de seleccionados también
      setSelectedVisits(prev => {
        const newSelected = prev.filter(v => v.id !== row.id)
        console.log('📋 Removiendo de selectedVisits (detalle):', newSelected.length)
        return newSelected
      })

      return
    }

    // Verificar si ya está en la lista de seleccionados
    const isSelected = selectedVisits.some(v => v.id === row.id)

    if (isSelected) {
      // Si ya está seleccionada, la quitamos de la lista
      setSelectedVisits(prev => {
        const newSelected = prev.filter(v => v.id !== row.id)
        console.log('📋 Removiendo de selectedVisits:', newSelected.length)
        return newSelected
      })

      // Si era la que estaba en el detalle, quitar el detalle
      if (selectedVisit?.id === row.id) {
        onVisitSelect(null)
      }
    } else {
      // Si no está seleccionada, la agregamos a la lista
      setSelectedVisits(prev => {
        const newSelected = [...prev, row]
        console.log('📋 Agregando a selectedVisits:', newSelected.length)
        return newSelected
      })

      // Actualizar el detalle para mostrar la fila recién seleccionada
      onVisitSelect(row)
    }
  }

  const handleFechaChange = (date: Date | null) => {
    if (!date) {
      setFechaInicio('')
      return
    }
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const newFecha = `${year}-${month}-${day}`
    setFechaInicio(newFecha)

    // Si la fecha fin es menor que la nueva fecha inicio, actualizarla
    if (fechaFin && newFecha > fechaFin) {
      setFechaFin(newFecha)
    }
  }

  const handleFechaFinChange = (date: Date | null) => {
    if (!date) {
      setFechaFin('')
      return
    }
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const newFecha = `${year}-${month}-${day}`

    // Validar que la fecha fin no sea menor que la fecha inicio
    if (fechaInicio && newFecha < fechaInicio) {
      setAlertSeverity('error')
      setAlertMessage('La fecha de fin no puede ser menor que la fecha de inicio')
      setAlertOpen(true)
      return
    }

    setFechaFin(newFecha)
  }

  const handlePDFClick = async () => {
    if (!selectedVisit) return

    try {
      // Generar y descargar el PDF del comprobante de visita
      const response = await fetch(`/api/agenda/${selectedVisit.id}/comprobante-pdf`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/pdf',
        },
      })

      if (!response.ok) {
        throw new Error(`Error ${response.status}: ${response.statusText}`)
      }

      // Obtener el blob del PDF
      const blob = await response.blob()

      // Crear URL temporal para descarga
      const url = window.URL.createObjectURL(blob)

      // Crear elemento de descarga
      const link = document.createElement('a')
      link.href = url
      link.download = `Comprobante_Visita_${selectedVisit.id}.pdf`

      // Simular clic para descargar
      document.body.appendChild(link)
      link.click()

      // Limpiar
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)

      // Mostrar mensaje de éxito
      setAlertSeverity('success')
      setAlertMessage('PDF del comprobante de visita generado y descargado correctamente')
      setAlertOpen(true)

    } catch (error) {
      console.error('Error al generar PDF del comprobante de visita:', error)

      // Mostrar mensaje de error
      setAlertSeverity('error')
      setAlertMessage('Error al generar el PDF del comprobante de visita')
      setAlertOpen(true)
    }
  }

  const handleVerComprobante = async () => {
    if (!selectedVisit) return

    setDetallesModalOpen(true)

    // Cargar servicios actualizados desde el backend
    try {
      const serviciosFiltrados = await fetchVisitaServicios(selectedVisit.id)

      // Actualizar solo el estado local de servicios filtrados para el modal
      setServiciosFiltradosModal(serviciosFiltrados)

      console.log('Servicios actualizados en el modal:', serviciosFiltrados.length)
    } catch (error) {
      console.error('Error al cargar servicios actualizados:', error)
      // Si hay error, usar los servicios existentes de la visita
      setServiciosFiltradosModal(selectedVisit.servicios || [])
    }
  }

  const handleCloseComprobante = () => {
    setDetallesModalOpen(false)
    // Limpiar estado de edición de servicios al cerrar el modal
    setEditingServiceId(null)
    setEditedServiceData({ cantidad: 0, observacion: '' })
    // Limpiar servicios filtrados del modal
    setServiciosFiltradosModal([])
  }

  // Función para manejar los cambios en los campos editables
  const handleFieldChange = (field: keyof Agenda, value: string) => {
    setEditedVisit(prev => ({
      ...prev,
      [field]: value
    }))
  }

  // Función para guardar los cambios
  const handleSaveChanges = async () => {
    try {
      if (!selectedVisit) {
        setAlertSeverity('error')
        setAlertMessage('No hay visita seleccionada para actualizar')
        setAlertOpen(true)
        return
      }

      console.log('Guardando cambios:', editedVisit)

      // Llamada a la API para actualizar los datos de la visita
      const response = await fetch(`/api/agenda/${selectedVisit.id}/actualizar-campos`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          horaLlegada: editedVisit.horaLlegada || null,
          horaSalida: editedVisit.horaSalida || null,
          movilizacion: editedVisit.movilizacion || null,
          kmAdicionales: editedVisit.kmAdicionales || null
        })
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.message || `Error ${response.status}: ${response.statusText}`)
      }

      const updatedVisit = await response.json()

      // Actualizar los datos localmente después de la respuesta exitosa de la API
      const updatedData = data.map(item =>
        item.id === selectedVisit.id
          ? { ...item, ...editedVisit }
          : item
      )

      setData(updatedData)

      // Actualizar la visita seleccionada
      onVisitSelect({ ...selectedVisit, ...editedVisit })

      // Salir del modo de edición
      setIsEditing(false)
      setEditedVisit({})

      // Mostrar mensaje de éxito
      setAlertSeverity('success')
      setAlertMessage('Los datos de la visita se actualizaron correctamente')
      setAlertOpen(true)

    } catch (error) {
      console.error('Error al guardar los cambios:', error)

      // Mostrar mensaje de error
      setAlertSeverity('error')
      setAlertMessage('Error al actualizar los datos: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Función para iniciar la edición
  const handleStartEditing = () => {
    if (selectedVisit) {
      setEditedVisit({
        horaLlegada: selectedVisit.horaLlegada || '',
        horaSalida: selectedVisit.horaSalida || '',
        movilizacion: selectedVisit.movilizacion || '',
        kmAdicionales: selectedVisit.kmAdicionales || ''
      })
      setIsEditing(true)
    }
  }

  // Función para manejar el cambio de estado
  const handleChangeStatus = async () => {
    try {
      if (!selectedVisitForStatus || !newStatus) return

      console.log('Cambiando estado de visita a:', { visitId: selectedVisitForStatus.id, newStatus })

      // Llamada a la API para actualizar el estado de la visita
      const response = await fetch(`/api/gestionvisita/${selectedVisitForStatus.id}/cambiar-estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          estado: newStatus

          // No actualizamos el estado de las OTs en este caso
        })
      })

      if (!response.ok) {
        throw new Error('Error al cambiar el estado')
      }

      // Actualizar los datos localmente después de la respuesta de la API
      const updatedData = data.map(item =>
        item.id === selectedVisitForStatus.id ? { ...item, estado: newStatus } : item
      )

      setData(updatedData)

      // Si la visita seleccionada es la que se está editando, actualizarla
      if (selectedVisit?.id === selectedVisitForStatus.id) {
        onVisitSelect({ ...selectedVisit, estado: newStatus })
      }

      // Cerrar el diálogo y limpiar estados
      setIsChangeStatusOpen(false)
      setSelectedVisitForStatus(null)
      setNewStatus('')

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage(`Estado cambiado a ${newStatus} correctamente`)
      setAlertOpen(true)
    } catch (error) {
      console.error('Error al cambiar el estado:', error)

      // Mostrar alerta de error
      setAlertSeverity('error')
      setAlertMessage('Error al cambiar el estado: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Función para manejar el cambio de estado a EN_REVISION
  const handleRevisionClick = async () => {
    try {
      if (!selectedVisit?.ordenesTrabajo?.length) return

      console.log('Cambiando estado de visita a REVISIÓN y OTs a EN_REVISION')

      // Llamada a la API para actualizar el estado de la visita
      const response = await fetch(`/api/gestionvisita/${selectedVisit.id}/cambiar-estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          estado: 'REVISIÓN',
          ordenesTrabajoEstado: 'EN_REVISION'
        })
      })

      if (!response.ok) {
        throw new Error('Error al cambiar el estado')
      }

      // Actualizar los datos localmente después de la respuesta de la API
      const updatedData = data.map(item => {
        if (item.id === selectedVisit.id) {
          return {
            ...item,
            estado: 'REVISIÓN',
            ordenesTrabajo: item.ordenesTrabajo?.map(ot => ({
              ...ot,
              estado: 'EN_REVISION'
            }))
          }
        }

        return item
      })

      setData(updatedData)

      // Si la visita seleccionada es la que se está editando, actualizarla
      if (selectedVisit) {
        onVisitSelect({
          ...selectedVisit,
          estado: 'REVISIÓN',
          ordenesTrabajo: selectedVisit.ordenesTrabajo?.map(ot => ({
            ...ot,
            estado: 'EN_REVISION'
          }))
        })
      }

      // Notificar al componente padre que se cambió el estado de OTs
      if (onVisitStatusChange) {
        onVisitStatusChange()
      }

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage('Estado cambiado a Revisión correctamente')
      setAlertOpen(true)
    } catch (error) {
      console.error('Error al cambiar el estado de las OTs:', error)

      // Mostrar alerta de error
      setAlertSeverity('error')
      setAlertMessage('Error al cambiar el estado: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Función para manejar el cambio de estado a DISPONIBLE
  const handleOKClick = async () => {
    try {
      if (!selectedVisit?.ordenesTrabajo?.length) return

      console.log('Cambiando estado de visita a OK y OTs a DISPONIBLE')

      // Llamada a la API para actualizar el estado de la visita
      const response = await fetch(`/api/gestionvisita/${selectedVisit.id}/cambiar-estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          estado: 'OK',
          ordenesTrabajoEstado: 'DISPONIBLE'
        })
      })

      if (!response.ok) {
        throw new Error('Error al cambiar el estado')
      }

      // Actualizar los datos localmente después de la respuesta de la API
      const updatedData = data.map(item => {
        if (item.id === selectedVisit.id) {
          return {
            ...item,
            estado: 'OK',
            ordenesTrabajo: item.ordenesTrabajo?.map(ot => ({
              ...ot,
              estado: 'DISPONIBLE'
            }))
          }
        }

        return item
      })

      setData(updatedData)

      // Si la visita seleccionada es la que se está editando, actualizarla
      if (selectedVisit) {
        onVisitSelect({
          ...selectedVisit,
          estado: 'OK',
          ordenesTrabajo: selectedVisit.ordenesTrabajo?.map(ot => ({
            ...ot,
            estado: 'DISPONIBLE'
          }))
        })
      }

      // Notificar al componente padre que se cambió el estado de OTs
      if (onVisitStatusChange) {
        onVisitStatusChange()
      }

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage('Estado cambiado a OK correctamente')
      setAlertOpen(true)
    } catch (error) {
      console.error('Error al cambiar el estado de las OTs:', error)

      // Mostrar alerta de error
      setAlertSeverity('error')
      setAlertMessage('Error al cambiar el estado: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Función para manejar el botón Recepcionar (abrir modal)
  const handleRecepcionarClick = () => {
    if (!selectedVisit) return
    setObservacionesRecepcion('') // Limpiar observaciones previas
    setIsRecepcionarModalOpen(true)
  }

  // Función para confirmar la recepción con observaciones
  const handleConfirmarRecepcion = async () => {
    try {
      if (!selectedVisit) return

      console.log('Cambiando estado de visita a RECIBIDA_OK y OTs a DISPONIBLE')

      // Llamada a la API para actualizar el estado de la visita
      const response = await fetch(`/api/gestionvisita/${selectedVisit.id}/cambiar-estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          estado: 'RECIBIDA_OK',
          observacionRecibidaOK: observacionesRecepcion
        })
      })

      if (!response.ok) {
        throw new Error('Error al cambiar el estado')
      }

      // Actualizar los datos localmente después de la respuesta de la API
      const updatedData = data.map(item => {
        if (item.id === selectedVisit.id) {
          return {
            ...item,
            estado: 'RECIBIDA_OK',
            ordenesTrabajo: item.ordenesTrabajo?.map(ot => ({
              ...ot,
              estado: 'DISPONIBLE'
            }))
          }
        }
        return item
      })

      setData(updatedData)

      // Actualizar la visita seleccionada
      onVisitSelect({
        ...selectedVisit,
        estado: 'RECIBIDA_OK',
        ordenesTrabajo: selectedVisit.ordenesTrabajo?.map(ot => ({
          ...ot,
          estado: 'DISPONIBLE'
        }))
      })

      // Cerrar los modales
      setIsRecepcionarModalOpen(false)
      setObservacionesRecepcion('')
      handleCloseComprobante()

      // Notificar al componente padre que se cambió el estado de una visita
      if (onVisitStatusChange) {
        onVisitStatusChange()
      }

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage('Visita recepcionada correctamente y órdenes de trabajo actualizadas a DISPONIBLE')
      setAlertOpen(true)
    } catch (error) {
      console.error('Error al recepcionar la visita:', error)

      // Mostrar alerta de error
      setAlertSeverity('error')
      setAlertMessage('Error al recepcionar la visita: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Función para cerrar el modal de recepcionar
  const handleCloseRecepcionarModal = () => {
    setIsRecepcionarModalOpen(false)
    setObservacionesRecepcion('')
  }

  // Nueva función para manejar el cambio de estado en masa (con validaciones como el modal especial)
  const handleBulkStatusChange = async () => {
    try {
      if (!selectedVisits.length || !bulkNewStatus) return

      // Validaciones específicas por estado (mismas que el modal especial)
      if (bulkNewStatus === 'ELIMINADA' && !bulkSpecialObservaciones) {
        setAlertSeverity('error')
        setAlertMessage('Debe ingresar observaciones para eliminación')
        setAlertOpen(true)
        return
      }

      if (bulkNewStatus === 'SUSPENDIDA' && !bulkMotivoSuspension) {
        setAlertSeverity('error')
        setAlertMessage('Debe seleccionar un motivo de suspensión')
        setAlertOpen(true)
        return
      }

      if (bulkNewStatus === 'SUSPENDIDA' && bulkMotivoSuspension === 'OTRO' && !bulkObservacionSuspendida) {
        setAlertSeverity('error')
        setAlertMessage('Debe especificar el motivo cuando selecciona "Otro"')
        setAlertOpen(true)
        return
      }

      if ((bulkNewStatus === 'EN_REVISION' || bulkNewStatus === 'ANULADA' || bulkNewStatus === 'RECIBIDA_OK') && !bulkSpecialObservaciones) {
        setAlertSeverity('error')
        setAlertMessage('Debe ingresar observaciones para este cambio de estado')
        setAlertOpen(true)
        return
      }

      console.log('Cambiando estado de visitas en masa:', {
        count: selectedVisits.length,
        newStatus: bulkNewStatus,
        observaciones: bulkSpecialObservaciones,
        motivoSuspension: bulkMotivoSuspension,
        observacionSuspendida: bulkObservacionSuspendida
      })

      // Preparar el cuerpo de la solicitud según el estado
      const requestBody: any = {
        estado: bulkNewStatus
      }

      // Agregar observaciones específicas según el estado
      switch (bulkNewStatus) {
        case 'ELIMINADA':
          requestBody.observacionEliminada = bulkSpecialObservaciones
          break
        case 'SUSPENDIDA':
          requestBody.motivoSuspension = bulkMotivoSuspension
          if (bulkMotivoSuspension === 'OTRO') {
            requestBody.observacionSuspendida = bulkObservacionSuspendida
          }
          break
        case 'EN_REVISION':
          requestBody.observacionEnRevision = bulkSpecialObservaciones
          break
        case 'ANULADA':
          requestBody.observacionAnulada = bulkSpecialObservaciones
          break
        case 'RECIBIDA_OK':
          requestBody.observacionRecibidaOK = bulkSpecialObservaciones
          break
      }

      // Usar Promise.all para hacer todas las solicitudes en paralelo
      const results = await Promise.all(
        selectedVisits.map(visit =>
          fetch(`/api/gestionvisita/${visit.id}/cambiar-estado`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
          })
        )
      )

      // Verificar si todas las solicitudes fueron exitosas
      if (results.some(res => !res.ok)) {
        throw new Error('Algunas visitas no pudieron ser actualizadas')
      }

      // Actualizar los datos localmente después de la respuesta de la API
      const updatedData = data.map(item => {
        if (selectedVisits.some(v => v.id === item.id)) {
          // Si se cambió a RECIBIDA_OK, también actualizar las OTs a DISPONIBLE
          if (bulkNewStatus === 'RECIBIDA_OK') {
            return {
              ...item,
              estado: bulkNewStatus,
              ordenesTrabajo: item.ordenesTrabajo?.map(ot => ({
                ...ot,
                estado: 'DISPONIBLE'
              }))
            }
          }
          return {
            ...item,
            estado: bulkNewStatus
          }
        }

        return item
      })

      setData(updatedData)

      // Si la visita seleccionada es una de las que se está editando, actualizarla
      if (selectedVisit && selectedVisits.some(v => v.id === selectedVisit.id)) {
        if (bulkNewStatus === 'RECIBIDA_OK') {
          onVisitSelect({
            ...selectedVisit,
            estado: bulkNewStatus,
            ordenesTrabajo: selectedVisit.ordenesTrabajo?.map(ot => ({
              ...ot,
              estado: 'DISPONIBLE'
            }))
          })
        } else {
          onVisitSelect({ ...selectedVisit, estado: bulkNewStatus })
        }
      }

      // Cerrar el diálogo y limpiar estados
      handleCloseBulkEditModal()

      // Notificar al componente padre que se cambió el estado de visitas (para actualizar tabla de OTs)
      if (onVisitStatusChange) {
        onVisitStatusChange()
      }

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage(
        bulkNewStatus === 'RECIBIDA_OK'
          ? `${selectedVisits.length} visitas actualizadas correctamente a estado ${bulkNewStatus} y OTs actualizadas a DISPONIBLE`
          : `${selectedVisits.length} visitas actualizadas correctamente a estado ${bulkNewStatus}`
      )
      setAlertOpen(true)
    } catch (error) {
      console.error('Error al cambiar el estado de las visitas:', error)

      // Mostrar alerta de error
      setAlertSeverity('error')
      setAlertMessage('Error al cambiar el estado: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Función para cerrar el modal de edición masiva y limpiar estados
  const handleCloseBulkEditModal = () => {
    setIsBulkEditOpen(false)
    setBulkNewStatus('')
    setBulkSpecialObservaciones('')
    setBulkMotivoSuspension('')
    setBulkObservacionSuspendida('')
  }

  // Función para manejar el cambio de estado especial (botón !)
  const handleSpecialStatusChange = async () => {
    try {
      if (!selectedVisit || !specialStatus) return

      // Validaciones específicas por estado
      if (specialStatus === 'ELIMINADA' && !specialObservaciones) {
        setAlertSeverity('error')
        setAlertMessage('Debe ingresar observaciones para eliminación')
        setAlertOpen(true)
        return
      }

      if (specialStatus === 'SUSPENDIDA' && !motivoSuspension) {
        setAlertSeverity('error')
        setAlertMessage('Debe seleccionar un motivo de suspensión')
        setAlertOpen(true)
        return
      }

      if (specialStatus === 'SUSPENDIDA' && motivoSuspension === 'OTRO' && !observacionSuspendida) {
        setAlertSeverity('error')
        setAlertMessage('Debe especificar el motivo cuando selecciona "Otro"')
        setAlertOpen(true)
        return
      }

      if ((specialStatus === 'EN_REVISION' || specialStatus === 'ANULADA' || specialStatus === 'RECIBIDA_OK') && !specialObservaciones) {
        setAlertSeverity('error')
        setAlertMessage('Debe ingresar observaciones para este cambio de estado')
        setAlertOpen(true)
        return
      }

      console.log('Cambiando estado especial de visita:', {
        visitId: selectedVisit.id,
        newStatus: specialStatus,
        observaciones: specialObservaciones,
        motivoSuspension,
        observacionSuspendida
      })

      // Preparar el cuerpo de la solicitud según el estado
      const requestBody: any = {
        estado: specialStatus
      }

      // Agregar observaciones específicas según el estado
      switch (specialStatus) {
        case 'ELIMINADA':
          requestBody.observacionEliminada = specialObservaciones
          break
        case 'SUSPENDIDA':
          requestBody.motivoSuspension = motivoSuspension
          if (motivoSuspension === 'OTRO') {
            requestBody.observacionSuspendida = observacionSuspendida
          }
          break
        case 'EN_REVISION':
          requestBody.observacionEnRevision = specialObservaciones
          break
        case 'ANULADA':
          requestBody.observacionAnulada = specialObservaciones
          break
        case 'RECIBIDA_OK':
          requestBody.observacionRecibidaOK = specialObservaciones
          break
      }

      // Llamada a la API para actualizar el estado de la visita
      const response = await fetch(`/api/gestionvisita/${selectedVisit.id}/cambiar-estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        throw new Error('Error al cambiar el estado')
      }

      // Actualizar los datos localmente después de la respuesta de la API
      const updatedData = data.map(item => {
        if (item.id === selectedVisit.id) {
          // Si se cambió a RECIBIDA_OK, también actualizar las OTs a DISPONIBLE
          if (specialStatus === 'RECIBIDA_OK') {
            return {
              ...item,
              estado: specialStatus,
              ordenesTrabajo: item.ordenesTrabajo?.map(ot => ({
                ...ot,
                estado: 'DISPONIBLE'
              }))
            }
          }
          return { ...item, estado: specialStatus }
        }
        return item
      })

      setData(updatedData)

      // Actualizar la visita seleccionada
      if (specialStatus === 'RECIBIDA_OK') {
        onVisitSelect({
          ...selectedVisit,
          estado: specialStatus,
          ordenesTrabajo: selectedVisit.ordenesTrabajo?.map(ot => ({
            ...ot,
            estado: 'DISPONIBLE'
          }))
        })
      } else {
        onVisitSelect({ ...selectedVisit, estado: specialStatus })
      }

      // Cerrar el diálogo y limpiar estados
      handleCloseSpecialStatusModal()

      // Cerrar también el modal de comprobante de visita
      handleCloseComprobante()

      // Notificar al componente padre que se cambió el estado de una visita (para actualizar tabla de OTs)
      if (onVisitStatusChange) {
        onVisitStatusChange()
      }

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage(
        specialStatus === 'RECIBIDA_OK'
          ? `Estado cambiado a ${specialStatus} correctamente y OTs actualizadas a DISPONIBLE`
          : `Estado cambiado a ${specialStatus} correctamente`
      )
      setAlertOpen(true)
    } catch (error) {
      console.error('Error al cambiar el estado:', error)

      // Mostrar alerta de error
      setAlertSeverity('error')
      setAlertMessage('Error al cambiar el estado: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Función para cerrar el modal especial y limpiar estados
  const handleCloseSpecialStatusModal = () => {
    setIsSpecialStatusOpen(false)
    setSpecialStatus('')
    setSpecialObservaciones('')
    setMotivoSuspension('')
    setObservacionSuspendida('')
  }

  // Función para obtener los estados disponibles según el estado actual
  const getAvailableStates = (currentStatus: string) => {
    switch (currentStatus) {
      case 'CREADA':
        return ['ELIMINADA', 'AGENDADA']
      case 'AGENDADA':
        return ['SUSPENDIDA']
      case 'COMPLETADA':
        return ['EN_REVISION', 'ANULADA']
      case 'EN_REVISION':
        return ['ANULADA', 'RECIBIDA_OK']
      case 'ANULADA':
        return ['EN_REVISION', 'RECIBIDA_OK']
      case 'RECIBIDA_OK':
        return ['EN_REVISION', 'ANULADA']
      default:
        return []
    }
  }

  // Funciones para edición de servicios
  const handleStartEditingService = (servicio: any) => {
    setEditingServiceId(servicio.id)
    setEditedServiceData({
      cantidad: servicio.cantidad,
      observacion: servicio.observacion || ''
    })
  }

  const handleCancelEditingService = () => {
    setEditingServiceId(null)
    setEditedServiceData({ cantidad: 0, observacion: '' })
  }

  const handleSaveServiceChanges = async () => {
    try {
      if (!selectedVisit || !editingServiceId) return

      console.log('Guardando cambios del servicio:', {
        visitId: selectedVisit.id,
        serviceId: editingServiceId,
        changes: editedServiceData
      })

      // Llamada a la API para actualizar el servicio
      const response = await fetch(`/api/agenda/${selectedVisit.id}/servicios/${editingServiceId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(editedServiceData)
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `Error ${response.status}: ${response.statusText}`)
      }

      // Actualizar los datos localmente después de la respuesta exitosa
      if (selectedVisit.servicios) {
        const updatedServicios = selectedVisit.servicios.map(servicio =>
          servicio.id === editingServiceId
            ? { ...servicio, ...editedServiceData }
            : servicio
        )

        const updatedVisit = { ...selectedVisit, servicios: updatedServicios }

        // Actualizar en la lista de datos
        const updatedData = data.map(item =>
          item.id === selectedVisit.id
            ? updatedVisit
            : item
        )

        setData(updatedData)
        onVisitSelect(updatedVisit)

        // Actualizar también los servicios filtrados del modal si el servicio editado está en la lista
        const servicioEnModal = serviciosFiltradosModal.find(s => s.id === editingServiceId)
        if (servicioEnModal) {
          const updatedServiciosFiltrados = serviciosFiltradosModal.map(servicio =>
            servicio.id === editingServiceId
              ? { ...servicio, ...editedServiceData }
              : servicio
          )
          setServiciosFiltradosModal(updatedServiciosFiltrados)
        }
      }

      // Limpiar estado de edición
      setEditingServiceId(null)
      setEditedServiceData({ cantidad: 0, observacion: '' })

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage('Servicio actualizado correctamente')
      setAlertOpen(true)

    } catch (error) {
      console.error('Error al guardar cambios del servicio:', error)
      setAlertSeverity('error')
      setAlertMessage('Error al actualizar el servicio: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  const handleDeleteService = async (servicioId: number) => {
    try {
      if (!selectedVisit) return

      console.log('Eliminando servicio:', { visitId: selectedVisit.id, serviceId: servicioId })

      // Llamada a la API para eliminar el servicio
      const response = await fetch(`/api/agenda/${selectedVisit.id}/servicios/${servicioId}`, {
        method: 'DELETE'
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `Error ${response.status}: ${response.statusText}`)
      }

      // Actualizar los datos localmente después de la respuesta exitosa
      if (selectedVisit.servicios) {
        const updatedServicios = selectedVisit.servicios.filter(servicio => servicio.id !== servicioId)
        const updatedVisit = { ...selectedVisit, servicios: updatedServicios }

        // Actualizar en la lista de datos
        const updatedData = data.map(item =>
          item.id === selectedVisit.id
            ? updatedVisit
            : item
        )

        setData(updatedData)
        onVisitSelect(updatedVisit)

        // Actualizar también los servicios filtrados del modal si el servicio eliminado estaba en la lista
        const servicioEnModal = serviciosFiltradosModal.find(s => s.id === servicioId)
        if (servicioEnModal) {
          const updatedServiciosFiltrados = serviciosFiltradosModal.filter(servicio => servicio.id !== servicioId)
          setServiciosFiltradosModal(updatedServiciosFiltrados)
        }
      }

      // Mostrar alerta de éxito
      setAlertSeverity('success')
      setAlertMessage('Servicio eliminado correctamente')
      setAlertOpen(true)

    } catch (error) {
      console.error('Error al eliminar servicio:', error)
      setAlertSeverity('error')
      setAlertMessage('Error al eliminar el servicio: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  // Funciones para el buscador de servicios
  const handleAreaChange = (e: SelectChangeEvent<string>) => {
    const areaNombre = e.target.value
    // En el modal de servicios, solo permitir área "Servicios"
    if (serviciosBuscadorAnchorEl && areaNombre !== 'Servicios') {
      return // No permitir cambiar el área
    }
    setSelectedArea(areaNombre)
    setSelectedFamilia('') // Resetear familia cuando cambia el área

    // Encontrar el ID del área seleccionada
    const areaSeleccionada = areas.find(a => a.nombre === areaNombre)
    setSelectedAreaId(areaSeleccionada?.id || null)
  }

  const handleFamiliaChange = (e: SelectChangeEvent<string>) => {
    setSelectedFamilia(e.target.value)
  }

  const handleTipoChange = (e: SelectChangeEvent<string>) => {
    setSelectedTipo(e.target.value)
  }

  const handleClearFilters = () => {
    setSelectedArea('Servicios') // Mantener área "Servicios" seleccionada
    setSelectedAreaId(null)
    setSelectedTipo('')
    setSelectedFamilia('')
    setSearchTerm('')
    setShowOnlyPaquetes(false)
    setProductsPage(0)
  }

  // Función para filtrar productos
  const filterProducts = (search: string, area: string, tipo: string, familia: string, onlyPaquetes = showOnlyPaquetes) => {
    const params = new URLSearchParams()
    params.append('page', '1')
    params.append('limit', ITEMS_PER_PAGE.toString())
    if (search) params.append('search', search)
    if (area) params.append('area', area)
    if (tipo) params.append('tipo', tipo)
    if (familia) params.append('familia', familia)
    if (onlyPaquetes) params.append('esPaquete', 'true')

    fetch(`/api/productos?${params.toString()}`)
      .then(res => {
        if (!res.ok) {
          throw new Error('Error al cargar servicios')
        }
        return res.json()
      })
      .then(response => {
        const data = response.productos || []
        setFilteredProductos(data)
        setTotalProductos(Number.isFinite(response.total) ? Number(response.total) : 0)
      })
      .catch(error => {
        console.error('Error al cargar servicios:', error)
        setAlertSeverity('error')
        setAlertMessage('Error al cargar los servicios')
        setAlertOpen(true)
        setFilteredProductos([])
        setTotalProductos(0)
      })
  }

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setSearchTerm(event.target.value)
    filterProducts(event.target.value, selectedArea, selectedTipo, selectedFamilia)
  }

  const handleOpenServiciosBuscador = (element: HTMLElement | null) => {
    setServiciosBuscadorAnchorEl(element)
    setLoadingProductos(true)
    setProductsPage(0)
    setSearchTerm('')
    setSelectedArea('Servicios') // Filtrar solo por área "Servicios"
    setSelectedAreaId(null)
    setSelectedTipo('') // Limpiar tipo para mostrar todos los tipos del área Servicios
    setSelectedFamilia('')
    setShowOnlyPaquetes(false)
    filterProducts('', 'Servicios', '', '', false) // Filtrar por área "Servicios"
    setLoadingProductos(false)
  }

  const handleCloseServiciosBuscador = () => {
    setServiciosBuscadorAnchorEl(null)
  }

  const handleSelectProduct = async (producto: any) => {
    if (!selectedVisit) return

    try {
      // Llamada a la API para agregar el servicio
      const response = await fetch(`/api/agenda/${selectedVisit.id}/servicios`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          codigo: producto.sku,
          servicio: producto.norma ? `${producto.nombre} - ${producto.norma}` : producto.nombre,
          cantidad: 1,
          observacion: '',
          esSegundaVisita: String(producto.sku ?? '').trim() === '2002'
        })
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `Error ${response.status}: ${response.statusText}`)
      }

      const result = await response.json()

      // Crear nuevo servicio con el ID real de la base de datos
      const nuevoServicio = {
        id: result.servicio.id,
        codigo: result.servicio.codigo,
        servicio: result.servicio.servicio,
        cantidad: result.servicio.cantidad,
        observacion: result.servicio.observacion || '',
        esSegundaVisita: result.servicio.esSegundaVisita
      }

      // Agregar el servicio a la lista (crear array si no existe)
      const serviciosActuales = selectedVisit.servicios || []
      const serviciosActualizados = [...serviciosActuales, nuevoServicio]
      const visitaActualizada = { ...selectedVisit, servicios: serviciosActualizados }

      // Actualizar en la lista de datos
      const updatedData = data.map(item =>
        item.id === selectedVisit.id ? visitaActualizada : item
      )

      setData(updatedData)
      onVisitSelect(visitaActualizada)

      // Agregar el nuevo servicio también a los servicios filtrados del modal
      // (ya que el buscador solo permite servicios del área "Servicios")
      const serviciosFiltradosActualizados = [...serviciosFiltradosModal, nuevoServicio]
      setServiciosFiltradosModal(serviciosFiltradosActualizados)

      // Cerrar el buscador
      handleCloseServiciosBuscador()

      // Mostrar mensaje de éxito
      setAlertSeverity('success')
      setAlertMessage('Servicio agregado correctamente')
      setAlertOpen(true)

    } catch (error) {
      console.error('Error al agregar servicio:', error)
      setAlertSeverity('error')
      setAlertMessage('Error al agregar el servicio: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  const handleShowOnlyPaquetesChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setShowOnlyPaquetes(event.target.checked)
    filterProducts(searchTerm, selectedArea, selectedTipo, selectedFamilia, event.target.checked)
  }

  // Función para exportar a Excel
  const handleExportToExcel = () => {
    const visitsToExport = selectedVisits.length > 0 ? selectedVisits : filteredData
    if (visitsToExport.length === 0) {
      setAlertSeverity('warning')
      setAlertMessage('No hay visitas disponibles para exportar')
      setAlertOpen(true)
      return
    }

    try {
      // Preparar los datos para el Excel
      const excelData = visitsToExport.map(visit => {
        const fechaInicio = parseDateFromBackend(visit.fechaInicio.toString())
        const fecha = fechaInicio.toLocaleDateString('es-ES')
        const hora = `${fechaInicio.getHours().toString().padStart(2, '0')}:${fechaInicio.getMinutes().toString().padStart(2, '0')}`

        // Formatear servicios para Excel - mejor presentación para múltiples servicios
        const servicios = visit.servicios && visit.servicios.length > 0
          ? visit.servicios.map((s, index) => {
            const numero = visit.servicios!.length > 1 ? `${index + 1}. ` : ''
            const observacion = s.observacion ? ` | Obs: ${s.observacion}` : ''
            return `${numero}${s.servicio} (Cantidad: ${s.cantidad}${observacion})`
          }).join('\n')
          : 'Sin servicios'

        return {
          'Fecha': fecha,
          'Hora': hora,
          'Laboratorista': visit.asignados?.[0]?.user?.name || 'Sin Asignar',
          'Cliente': visit.cliente?.nombreCliente || 'Sin Cliente',
          'RUT Cliente': visit.cliente?.rut || 'Sin RUT',
          'Número Obra': visit.obra?.numeroObra || 'Sin Obra',
          'Nombre Obra': visit.obra?.nombreObra || 'Sin Obra',
          'Comuna': visit.comuna || visit.obra?.comuna || 'Sin Comuna',
          'Región': visit.obra?.region || 'Sin Región',
          'Estado': visit.estado.replace(/_/g, ' '), // Reemplazar guiones bajos por espacios
          'Hora Llegada': visit.horaLlegada || '---',
          'Hora Salida': visit.horaSalida || '---',
          'Movilización': visit.movilizacion || '---',
          'Km Adicionales': visit.kmAdicionales || '---',
          'Título': visit.titulo || '---',
          'Tipo Visita': visit.tipoVisita || '---',
          'Servicios': servicios
        }
      })

      // Crear el libro de trabajo de Excel
      const worksheet = XLSX.utils.json_to_sheet(excelData)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Visitas')

      // Ajustar el ancho de las columnas
      const colWidths = [
        { wch: 12 }, // Fecha
        { wch: 8 },  // Hora
        { wch: 20 }, // Laboratorista
        { wch: 25 }, // Cliente
        { wch: 15 }, // RUT Cliente
        { wch: 15 }, // Número Obra
        { wch: 30 }, // Nombre Obra
        { wch: 15 }, // Comuna
        { wch: 15 }, // Región
        { wch: 15 }, // Estado
        { wch: 12 }, // Hora Llegada
        { wch: 12 }, // Hora Salida
        { wch: 15 }, // Movilización
        { wch: 15 }, // Km Adicionales
        { wch: 25 }, // Título
        { wch: 15 }, // Tipo Visita
        { wch: 50 }  // Servicios
      ]
      worksheet['!cols'] = colWidths

      // Generar nombre del archivo con fecha actual
      const now = new Date()
      const dateStr = now.toISOString().split('T')[0] // YYYY-MM-DD
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-') // HH-MM-SS
      const fileName = `visitas_seleccionadas_${dateStr}_${timeStr}.xlsx`

      // Descargar el archivo
      XLSX.writeFile(workbook, fileName)

      // Mostrar mensaje de éxito
      setAlertSeverity('success')
      setAlertMessage(`Se exportaron ${visitsToExport.length} visitas a Excel correctamente`)
      setAlertOpen(true)

    } catch (error) {
      console.error('Error al exportar a Excel:', error)
      setAlertSeverity('error')
      setAlertMessage('Error al exportar a Excel: ' + (error instanceof Error ? error.message : 'Error desconocido'))
      setAlertOpen(true)
    }
  }

  const columnHelper = createColumnHelper<Agenda>()

  const columns = useMemo(
    () => [
      {
        id: 'select',
        header: () => (
          <Checkbox
            size='small'
            checked={filteredData.length > 0 && selectedVisits.length === filteredData.length}
            indeterminate={selectedVisits.length > 0 && selectedVisits.length < filteredData.length}
            onChange={() => {
              if (selectedVisits.length === filteredData.length) {
                setSelectedVisits([])
                onVisitSelect(null)
              } else {
                setSelectedVisits(filteredData)
                if (filteredData.length > 0) {
                  onVisitSelect(filteredData[0])
                }
              }
            }}
            inputProps={{ 'aria-label': 'Seleccionar todo' }}
          />
        ),
        cell: ({ row }: { row: any }) => (
          <Checkbox
            size='small'
            checked={selectedVisits.some(v => v.id === row.original.id)}
            onChange={() => handleRowSelection(row.original)}
            inputProps={{ 'aria-label': 'select row' }}
          />
        )
      },
      columnHelper.accessor(
        row => {
          // Usar parseDateFromBackend para manejar correctamente las fechas del backend
          const date = parseDateFromBackend(row.fechaInicio.toString())

          if (isNaN(date.getTime())) {
            console.error('Fecha inválida:', row.fechaInicio)

            return 'Fecha inválida'
          }

          return `${date.getDate().toString().padStart(2, '0')}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getFullYear()}`
        },
        {
          id: 'fecha',
          header: 'Fecha',
          enableSorting: true,
          sortingFn: (rowA, rowB, columnId) => {
            const fechaA = parseDateFromBackend(rowA.original.fechaInicio.toString())
            const fechaB = parseDateFromBackend(rowB.original.fechaInicio.toString())
            return fechaA.getTime() - fechaB.getTime()
          },
          cell: info => (
            <Typography className='capitalize' color='text.primary'>
              {info.getValue()}
            </Typography>
          )
        }
      ),
      columnHelper.accessor(
        row => {
          // Usar parseDateFromBackend para manejar correctamente las fechas del backend
          const date = parseDateFromBackend(row.fechaInicio.toString())

          return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
        },
        {
          id: 'hora',
          header: 'Hora',
          cell: info => (
            <Typography className='capitalize' color='text.primary'>
              {info.getValue()}
            </Typography>
          )
        }
      ),
      columnHelper.accessor(
        row => {
          // Obtener el primer laboratorista asignado
          const laboratorista = row.asignados?.[0]?.user?.name || 'Sin Asignar'
          return laboratorista
        },
        {
          id: 'laboratorista',
          header: 'Laboratorista',
          cell: info => (
            <Typography className='capitalize' color='text.primary'>
              {info.getValue()}
            </Typography>
          )
        }
      ),
      columnHelper.accessor(
        row => ({
          cliente: row.cliente?.nombreCliente || 'Sin Cliente',
          numeroObra: row.obra?.numeroObra || 'Sin Obra',
          nombreObra: row.obra?.nombreObra || 'Sin Obra'
        }),
        {
          id: 'cliente',
          header: 'Cliente/Obra',
          cell: info => {
            const data = info.getValue()
            return (
              <Box
                onMouseEnter={(e) => handlePopoverOpen(e, data.nombreObra)}
                onMouseLeave={handlePopoverClose}
                sx={{ cursor: 'pointer' }}
              >
                <Typography className='capitalize' color='text.primary' variant='body2'>
                  {data.cliente}
                </Typography>
                <Typography className='capitalize' color='text.secondary' variant='caption'>
                  {data.numeroObra}
                </Typography>
              </Box>
            )
          }
        }
      ),
      columnHelper.accessor(
        row => row.comuna || row.obra?.comuna || 'Sin Comuna',
        {
          id: 'comuna',
          header: 'Comuna',
          cell: info => (
            <Typography className='capitalize' color='text.primary'>
              {info.getValue()}
            </Typography>
          )
        }
      ),
      // Nueva columna: Inicio / Fin
      columnHelper.accessor(
        row => ({
          horaLlegada: row.horaLlegada || '',
          horaSalida: row.horaSalida || ''
        }),
        {
          id: 'inicioFin',
          header: 'Inicio / Fin',
          cell: info => {
            const data = info.getValue()
            return (
              <Box>
                <Typography variant='body2' color='text.primary'>
                  {data.horaLlegada || '---'}
                </Typography>
                <Typography variant='caption' color='text.secondary'>
                  {data.horaSalida || '---'}
                </Typography>
              </Box>
            )
          }
        }
      ),
      // Nueva columna: Estado
      columnHelper.accessor('estado', {
        header: 'Estado',
        cell: info => {
          const estado = info.getValue()
          let color: 'info' | 'success' | 'warning' | 'error' | 'primary' = 'primary'

          switch (estado) {
            case 'CREADA':
              color = 'primary'
              break
            case 'ELIMINADA':
              color = 'error'
              break
            case 'AGENDADA':
              color = 'info'
              break
            case 'SUSPENDIDA':
              color = 'warning'
              break
            case 'SUSPENDIDA_TERRENO':
              color = 'warning'
              break
            case 'COMPLETADA':
              color = 'success'
              break
            case 'EN_REVISION':
              color = 'warning'
              break
            case 'ANULADA':
              color = 'error'
              break
            case 'RECIBIDA_OK':
              color = 'success'
              break
            case 'CODIFICADA':
              color = 'info'
              break
            default:
              color = 'primary'
          }

          // Para RECIBIDA_OK, usar un estilo personalizado con verde más oscuro
          if (estado === 'RECIBIDA_OK') {
            return (
              <Chip
                variant='tonal'
                label={estado.replace(/_/g, ' ')}
                size='small'
                sx={{
                  backgroundColor: '#2e7d32', // Verde más oscuro
                  color: 'white',
                  '& .MuiChip-label': {
                    color: 'white'
                  }
                }}
              />
            )
          }

          return <Chip variant='tonal' label={estado.replace(/_/g, ' ')} size='small' color={color} />
        }
      }),
      columnHelper.accessor(
        row => row.servicios || [],
        {
          id: 'servicios',
          header: 'Servicios',
          cell: info => {
            const servicios = info.getValue()

            if (!servicios || servicios.length === 0) {
              return (
                <Typography variant='body2' color='text.secondary'>
                  Sin servicios
                </Typography>
              )
            }
            const serviciosTotales = servicios.length

            return (
              <Box>
                {serviciosTotales > 0 && (
                  <Tooltip
                    title={
                      <Box sx={{ p: 1 }}>
                        <Typography variant='subtitle2' sx={{ mb: 1, color: 'white' }}>
                          Todos los servicios:
                        </Typography>
                        {servicios.map((servicio, index) => (
                          <Typography key={index} variant='body2' sx={{ color: 'white' }}>
                            • {servicio.servicio} (Cantidad: {servicio.cantidad})
                            {servicio.observacion && (
                              <Typography variant='caption' sx={{ display: 'block', ml: 2, color: '#e0e0e0' }}>
                                {servicio.observacion}
                              </Typography>
                            )}
                          </Typography>
                        ))}
                      </Box>
                    }
                    componentsProps={{
                      tooltip: {
                        sx: {
                          backgroundColor: '#424242',
                          color: 'white',
                          maxWidth: 300,
                          '& .MuiTooltip-arrow': {
                            color: '#424242'
                          }
                        }
                      }
                    }}
                    arrow
                  >
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        cursor: 'pointer',
                        color: 'primary.main',
                        '&:hover': {
                          color: 'primary.dark'
                        }
                      }}
                    >
                      <Typography variant='caption'>
                        Ver {serviciosTotales} {serviciosTotales > 1 ? 'servicios' : 'servicio'}
                      </Typography>
                    </Box>
                  </Tooltip>
                )}
              </Box>
            )
          }
        }
      ),
      columnHelper.accessor('id', {
        header: 'Acc',
        cell: ({ row }) => (
          <div className='flex items-center'>
            <OptionMenu
              disabled={soloLectura}
              iconButtonProps={{ size: 'medium' }}
              iconClassName='text-textSecondary'
              options={[
                {
                  text: 'Ver Comprobante',
                  icon: 'ri-file-pdf-line',
                  menuItemProps: {
                    className: 'flex items-center gap-2',
                    onClick: () => {
                      onVisitSelect(row.original)
                      handleVerComprobante()
                    }
                  }
                },
                /* {
                  text: 'Cambiar Estado',
                  icon: 'ri-exchange-line',
                  menuItemProps: {
                    className: 'flex items-center gap-2',
                    onClick: () => {
                      setSelectedVisitForStatus(row.original)
                      setNewStatus(row.original.estado)
                      setIsChangeStatusOpen(true)
                    }
                  }
                } */
              ]}
            />
          </div>
        )
      })
    ],
    [selectedVisit, selectedVisits, filteredData]
  )

  const table = useReactTable({
    data: filteredData,
    columns,
    filterFns: {
      fuzzy: fuzzyFilter,
      global: globalFilter
    },
    state: {
      globalFilter: globalFilterValue
    },
    initialState: {
      pagination: {
        pageSize: 10 // Aumentamos el tamaño de página para ver más registros
      },
      sorting: [
        {
          id: 'fecha',
          desc: false // false = ascendente (más antigua a más reciente)
        }
      ]
    },
    onGlobalFilterChange: setGlobalFilterValue,
    globalFilterFn: 'global',
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel()
  })

  // Debugging
  useEffect(() => {
    console.log('Data:', data)
    console.log('Table Rows:', table.getRowModel().rows)
  }, [data, table])

  const getAvatar = (params: { avatar?: string; fullName?: string }) => {
    const { avatar, fullName } = params

    if (avatar) {
      return <CustomAvatar src={avatar} skin='light' size={34} />
    } else {
      return (
        <CustomAvatar skin='light' size={34}>
          {getInitials(fullName || 'U')}
        </CustomAvatar>
      )
    }
  }

  const handleAlertClose = () => {
    setAlertOpen(false)
  }

  return (
    <Grid container spacing={0}>
      <Grid item xs={12}>
        <Card>
          <CardHeader title='Gestión de Visitas' />
          <Divider />

          {/* Tarjetas KPI y Filtros en una fila */}
          <Box className='p-4'>
            <Box sx={{ mb: 2.5 }}>
              <VisitSummaryCards
                stats={summaryStats}
                activeFilter={activeKpiFilter}
                onToggleFilter={handleToggleKpiFilter}
              />
            </Box>
            <Box
              data-testid='visitas-filters-row'
              sx={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: 0.85,
                flexWrap: { xs: 'wrap', lg: 'nowrap' }
              }}
            >
              {/* Desde */}
              <Box sx={{ flex: '0 0 136px', minWidth: 132 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                  Desde
                </Typography>
                <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es}>
                  <DatePicker
                    value={fechaInicio ? new Date(fechaInicio + 'T00:00:00') : null}
                    onChange={handleFechaChange}
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        size: 'small',
                        inputProps: { 'aria-label': 'Desde' },
                        sx: {
                          '& .MuiOutlinedInput-root': {
                            height: 36,
                            borderRadius: '8px',
                            fontSize: '0.8125rem',
                            pr: 1
                          },
                          '& .MuiOutlinedInput-input': {
                            py: 0.5,
                            pl: 1,
                            pr: 0.25
                          },
                          '& .MuiInputAdornment-root': {
                            ml: 0
                          },
                          '& .MuiIconButton-root': {
                            p: 0.35,
                            mr: 0
                          },
                          '& .MuiSvgIcon-root': {
                            fontSize: '1.05rem'
                          }
                        }
                      }
                    }}
                  />
                </LocalizationProvider>
              </Box>
              {/* Hasta */}
              <Box sx={{ flex: '0 0 136px', minWidth: 132 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                  Hasta
                </Typography>
                <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es}>
                  <DatePicker
                    value={fechaFin ? new Date(fechaFin + 'T00:00:00') : null}
                    onChange={handleFechaFinChange}
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        size: 'small',
                        inputProps: { 'aria-label': 'Hasta' },
                        sx: {
                          '& .MuiOutlinedInput-root': {
                            height: 36,
                            borderRadius: '8px',
                            fontSize: '0.8125rem',
                            pr: 1
                          },
                          '& .MuiOutlinedInput-input': {
                            py: 0.5,
                            pl: 1,
                            pr: 0.25
                          },
                          '& .MuiInputAdornment-root': {
                            ml: 0
                          },
                          '& .MuiIconButton-root': {
                            p: 0.35,
                            mr: 0
                          },
                          '& .MuiSvgIcon-root': {
                            fontSize: '1.05rem'
                          }
                        }
                      }
                    }}
                  />
                </LocalizationProvider>
              </Box>
              {/* Cliente */}
              <Box sx={{ flex: '1 1 110px', minWidth: 96 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                  Cliente
                </Typography>
                <Autocomplete
                  fullWidth
                  size='small'
                  open={clienteAutocompleteOpen}
                  onOpen={() => setClienteAutocompleteOpen(true)}
                  onClose={() => setClienteAutocompleteOpen(false)}
                  options={clientesOptions}
                  getOptionLabel={option => option.nombreCliente || ''}
                  isOptionEqualToValue={(option, value) => option.clienteId === value.clienteId}
                  value={selectedCliente}
                  onChange={(_, newValue) => handleClienteChange(newValue)}
                  onInputChange={(_, newInputValue, reason) => {
                    if (reason === 'input') setClienteSearchValue(newInputValue)
                    if (reason === 'clear') setClienteSearchValue('')
                  }}
                  loading={loadingClientes}
                  filterOptions={x => x}
                  noOptionsText='Sin clientes'
                  renderInput={params => (
                    <TextField
                      {...params}
                      placeholder='Todos'
                      inputProps={{
                        ...params.inputProps,
                        'aria-label': 'Cliente'
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          height: 36,
                          borderRadius: '8px',
                          fontSize: '0.8125rem',
                          py: '0 !important'
                        }
                      }}
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {loadingClientes ? <CircularProgress color='inherit' size={14} /> : null}
                            {params.InputProps.endAdornment}
                          </>
                        )
                      }}
                    />
                  )}
                  renderOption={(props, option) => (
                    <Box component='li' {...props} key={option.clienteId}>
                      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                        <Typography variant='body2' sx={{ fontWeight: 500, lineHeight: 1.25 }}>
                          {option.nombreCliente}
                        </Typography>
                        {option.rut && (
                          <Typography variant='caption' color='text.secondary'>
                            {option.rut}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  )}
                />
              </Box>
              {/* Obra */}
              <Box sx={{ flex: '1 1 105px', minWidth: 92 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                  Obra
                </Typography>
                <Autocomplete
                  fullWidth
                  size='small'
                  open={obraAutocompleteOpen}
                  onOpen={() => setObraAutocompleteOpen(true)}
                  onClose={() => setObraAutocompleteOpen(false)}
                  options={obrasOptions}
                  getOptionLabel={option => (option.numeroObra ? `${option.numeroObra} - ${option.nombreObra}` : option.nombreObra)}
                  isOptionEqualToValue={(option, value) => option.obraId === value.obraId}
                  value={selectedObra}
                  onChange={(_, newValue) => {
                    void handleObraChange(newValue)
                  }}
                  onInputChange={(_, newInputValue, reason) => {
                    if (reason === 'input') setObraSearchValue(newInputValue)
                    if (reason === 'clear') setObraSearchValue('')
                  }}
                  loading={loadingObras}
                  filterOptions={x => x}
                  noOptionsText='Sin obras activas'
                  renderInput={params => (
                    <TextField
                      {...params}
                      placeholder='Todos'
                      inputProps={{
                        ...params.inputProps,
                        'aria-label': 'Obra'
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          height: 36,
                          borderRadius: '8px',
                          fontSize: '0.8125rem',
                          py: '0 !important'
                        }
                      }}
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {loadingObras ? <CircularProgress color='inherit' size={14} /> : null}
                            {params.InputProps.endAdornment}
                          </>
                        )
                      }}
                    />
                  )}
                  renderOption={(props, option) => (
                    <Box component='li' {...props} key={option.obraId}>
                      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                        <Typography variant='body2' sx={{ fontWeight: 500, lineHeight: 1.25 }}>
                          {option.numeroObra} - {option.nombreObra}
                        </Typography>
                        {option.nombreCliente && (
                          <Typography variant='caption' color='text.secondary'>
                            {option.nombreCliente}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  )}
                />
              </Box>
              {/* Laboratorista */}
              <Box sx={{ flex: '1 1 110px', minWidth: 96 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                  Laboratorista
                </Typography>
                <Autocomplete
                  fullWidth
                  size='small'
                  options={laboratoristas}
                  getOptionLabel={option => option.name}
                  isOptionEqualToValue={(option, value) => option.id === value.id}
                  value={laboratoristas.find(lab => lab.name === selectedLaboratorista) || null}
                  onChange={(_, newValue) => setSelectedLaboratorista(newValue?.name || '')}
                  loading={loadingLaboratoristas}
                  noOptionsText='Sin laboratoristas'
                  renderInput={params => (
                    <TextField
                      {...params}
                      placeholder='Todos'
                      inputProps={{
                        ...params.inputProps,
                        'aria-label': 'Laboratorista'
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          height: 36,
                          borderRadius: '8px',
                          fontSize: '0.8125rem',
                          py: '0 !important'
                        }
                      }}
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {loadingLaboratoristas ? <CircularProgress color='inherit' size={14} /> : null}
                            {params.InputProps.endAdornment}
                          </>
                        )
                      }}
                    />
                  )}
                  renderOption={(props, option) => (
                    <Box component='li' {...props} key={option.id}>
                      <Typography variant='body2'>{option.name}</Typography>
                    </Box>
                  )}
                />
              </Box>
              {/* Sector comercial */}
              <Box sx={{ flex: '1 1 115px', minWidth: 100 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                  Sector comercial
                </Typography>
                <Autocomplete
                  fullWidth
                  size='small'
                  options={OPCIONES_SECTORES_COMERCIALES}
                  value={selectedSectorComercial || null}
                  onChange={(_, newValue) => setSelectedSectorComercial(newValue || '')}
                  noOptionsText='Sin sectores'
                  renderInput={params => (
                    <TextField
                      {...params}
                      placeholder='Todos'
                      inputProps={{
                        ...params.inputProps,
                        'aria-label': 'Sector comercial'
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          height: 36,
                          borderRadius: '8px',
                          fontSize: '0.8125rem',
                          py: '0 !important'
                        }
                      }}
                    />
                  )}
                />
              </Box>
              {/* Comuna */}
              <Box sx={{ flex: '1 1 105px', minWidth: 92 }}>
                <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                  Comuna
                </Typography>
                <Autocomplete
                  fullWidth
                  size='small'
                  options={TODAS_LAS_COMUNAS}
                  value={selectedComuna || null}
                  onChange={(_, newValue) => setSelectedComuna(newValue || '')}
                  noOptionsText='Sin comunas'
                  renderInput={params => (
                    <TextField
                      {...params}
                      placeholder='Todos'
                      inputProps={{
                        ...params.inputProps,
                        'aria-label': 'Comuna'
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          height: 36,
                          borderRadius: '8px',
                          fontSize: '0.8125rem',
                          py: '0 !important'
                        }
                      }}
                    />
                  )}
                />
              </Box>
              {/* Estado visita */}
              <Box sx={{ flex: '0 0 162px', minWidth: 156 }}>
                <Select
                  multiple
                  value={activeKpiFilter === null ? selectedEstado : []}
                  onChange={handleEstadoChange}
                  displayEmpty
                  fullWidth
                  size='small'
                  inputProps={{ 'aria-label': 'Estado visita' }}
                  sx={{
                    height: 36,
                    borderRadius: '8px',
                    fontSize: '0.8125rem',
                    '& .MuiSelect-select': {
                      py: 0.75,
                      pl: 1,
                      pr: '30px !important'
                    }
                  }}
                  renderValue={selected => {
                    if (activeKpiFilter !== null) {
                      return 'Estado visita'
                    }
                    if (selected.length === 0) {
                      return 'Estado visita: Ninguno'
                    }
                    if (isTodosActive) {
                      return 'Estado visita: Todos'
                    }
                    if (selected.length === 1) {
                      return `Estado: ${ESTADO_LABELS[selected[0]] || selected[0]}`
                    }
                    return `Estado visita: ${selected.length} sel.`
                  }}
                >
                  {ESTADOS_UNIVERSO_P2.map(estado => (
                    <MenuItem key={estado} value={estado} dense>
                      <Checkbox size='small' checked={activeKpiFilter === null && selectedEstado.indexOf(estado) > -1} />
                      <Typography variant='body2'>{ESTADO_LABELS[estado] || estado}</Typography>
                    </MenuItem>
                  ))}
                </Select>
              </Box>
              {/* Filtro rápido: Todos */}
              <Button
                data-testid='visitas-quick-todos'
                variant='outlined'
                size='small'
                onClick={handleSelectTodos}
                sx={theme => ({
                  height: 36,
                  minWidth: 'auto',
                  px: 1.5,
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: isTodosActive ? 600 : 500,
                  textTransform: 'none',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  borderColor: isTodosActive ? theme.palette.primary.main : theme.palette.divider,
                  color: isTodosActive ? theme.palette.primary.main : theme.palette.text.secondary,
                  bgcolor: isTodosActive ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
                  '&:hover': {
                    borderColor: theme.palette.primary.main,
                    bgcolor: alpha(theme.palette.primary.main, 0.12)
                  }
                })}
              >
                Todos
              </Button>
              {/* Filtro rápido: Por recibir */}
              <Button
                data-testid='visitas-quick-por-recibir'
                variant='outlined'
                size='small'
                onClick={handleSelectPorRecibir}
                sx={theme => ({
                  height: 36,
                  minWidth: 'auto',
                  px: 1.5,
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: isPorRecibirActive ? 600 : 500,
                  textTransform: 'none',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  borderColor: isPorRecibirActive ? theme.palette.primary.main : theme.palette.divider,
                  color: isPorRecibirActive ? theme.palette.primary.main : theme.palette.text.secondary,
                  bgcolor: isPorRecibirActive ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
                  '&:hover': {
                    borderColor: theme.palette.primary.main,
                    bgcolor: alpha(theme.palette.primary.main, 0.12)
                  }
                })}
              >
                Por recibir
              </Button>
              {/* Limpiar */}
              <Button
                data-testid='visitas-clear-filters'
                disabled={soloLectura}
                variant='text'
                size='small'
                onClick={handleLimpiarFiltros}
                sx={{
                  height: 36,
                  minWidth: 'auto',
                  px: 1.25,
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: 500,
                  textTransform: 'none',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  color: 'text.secondary',
                  '&:hover': {
                    color: 'text.primary'
                  }
                }}
              >
                Limpiar
              </Button>
            </Box>
          </Box>

          <Divider />

          {/* Barra superior de la tabla: título + contador a la izquierda, buscador + acciones a la derecha */}
          <Box
            data-testid='visitas-table-toolbar'
            sx={{
              px: 4,
              py: 2,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1.5
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Typography variant='subtitle1' sx={{ fontWeight: 700, color: 'text.primary' }}>
                Visitas
              </Typography>
              <Typography variant='caption' color='text.secondary' data-testid='visitas-count-label'>
                {table.getFilteredRowModel().rows.length} {table.getFilteredRowModel().rows.length === 1 ? 'registro' : 'registros'}
              </Typography>
              {selectedVisits.length > 0 && (
                <Tooltip
                  title={
                    !allSelectedHaveSameStatus
                      ? 'Todas las visitas seleccionadas deben tener el mismo estado'
                      : !isAllowedStatusForBulkChange
                        ? 'Solo se pueden cambiar visitas que estén en estado: En Revisión, Anulada o Recibida OK'
                        : !hasAvailableStatesForBulkEdit
                          ? 'No hay estados disponibles para cambiar desde el estado actual'
                          : 'Editar estado de las visitas seleccionadas'
                  }
                >
                  <span>
                    <Button
                      variant='contained'
                      color='warning'
                      size='small'
                      onClick={() => setIsBulkEditOpen(true)}
                      disabled={soloLectura || !allSelectedHaveSameStatus || !isAllowedStatusForBulkChange || !hasAvailableStatesForBulkEdit}
                      sx={{ height: 34, borderRadius: '8px', textTransform: 'none', fontSize: '0.8rem' }}
                    >
                      Editar Seleccionadas ({selectedVisits.length})
                    </Button>
                  </span>
                </Tooltip>
              )}
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <TextField
                size='small'
                placeholder='Buscar visitas...'
                value={globalFilterValue}
                onChange={e => setGlobalFilterValue(e.target.value)}
                sx={{
                  width: { xs: '100%', sm: 220 },
                  '& .MuiOutlinedInput-root': {
                    height: 36,
                    borderRadius: '8px',
                    fontSize: '0.8125rem'
                  }
                }}
                InputProps={{
                  endAdornment: globalFilterValue ? (
                    <InputAdornment position='end'>
                      <IconButton
                        disabled={soloLectura}
                        size='small'
                        onClick={() => setGlobalFilterValue('')}
                        edge='end'
                      >
                        <i className='ri-close-line' style={{ fontSize: '16px' }} />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined
                }}
              />
              <Button
                variant='outlined'
                color='secondary'
                size='small'
                onClick={() => {
                  setSelectedVisits([])
                  onVisitSelect(null)
                }}
                disabled={soloLectura || selectedVisits.length === 0}
                sx={{
                  height: 36,
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontSize: '0.8rem',
                  whiteSpace: 'nowrap',
                  borderColor: 'divider'
                }}
              >
                Limpiar selección
              </Button>
              <Button
                variant='outlined'
                color='primary'
                size='small'
                onClick={handleExportToExcel}
                disabled={soloLectura || (selectedVisits.length === 0 && filteredData.length === 0)}
                sx={{
                  height: 36,
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap'
                }}
              >
                {selectedVisits.length > 0 ? `Exportar CSV (Excel) (${selectedVisits.length})` : 'Exportar CSV (Excel)'}
              </Button>
            </Box>
          </Box>

          {/* Contenedor Principal */}
          <Box sx={{ height: '500px', overflowY: 'auto' }}>
            {/* Tabla */}
            <Box sx={{ width: '100%' }}>
              {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '300px' }}>
                  <Typography>Cargando visitas...</Typography>
                </Box>
              ) : (
                <div className='overflow-x-auto'>
                  <table className={tableStyles.table}>
                    <thead>
                      {table.getHeaderGroups().map(headerGroup => (
                        <tr key={headerGroup.id}>
                          {headerGroup.headers.map(header => (
                            <th key={header.id}>
                              {header.isPlaceholder ? null : (
                                <div
                                  className={`select-none ${header.column.getCanSort() ? 'cursor-pointer' : ''}`}
                                  onClick={header.column.getToggleSortingHandler()}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    userSelect: 'none'
                                  }}
                                >
                                  {flexRender(header.column.columnDef.header, header.getContext())}
                                  {header.column.getCanSort() && (
                                    <span style={{ fontSize: '12px', color: '#666' }}>
                                      {{
                                        asc: ' ↑',
                                        desc: ' ↓',
                                      }[header.column.getIsSorted() as string] ?? ' ↕'}
                                    </span>
                                  )}
                                </div>
                              )}
                            </th>
                          ))}
                        </tr>
                      ))}
                    </thead>
                    <tbody>
                      {table.getRowModel().rows.length === 0 ? (
                        <tr>
                          <td colSpan={table.getAllColumns().length} style={{ textAlign: 'center', padding: '20px' }}>
                            No se encontraron visitas con los filtros aplicados
                          </td>
                        </tr>
                      ) : (
                        table.getRowModel().rows.map(row => (
                          <tr key={row.id} style={{ cursor: 'pointer' }}>
                            {row.getVisibleCells().map(cell => (
                              <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {!loading && (
                <TablePagination
                  rowsPerPageOptions={[6, 10, 25, 50]}
                  component='div'
                  count={table.getFilteredRowModel().rows.length}
                  rowsPerPage={table.getState().pagination.pageSize}
                  page={table.getState().pagination.pageIndex}
                  onPageChange={(_, page) => table.setPageIndex(page)}
                  onRowsPerPageChange={e => table.setPageSize(Number(e.target.value))}
                />
              )}
            </Box>
          </Box>
        </Card>
      </Grid>

      {/* Modal del PDF */}
      <PDFModal open={pdfModalOpen} onClose={() => setPdfModalOpen(false)} ot={selectedOT || undefined}>
        {selectedOT && <AceptacionVisitaPDF ot={selectedOT} />}
      </PDFModal>

      {/* Modal de Comprobante de Visita */}
      <Dialog
        open={detallesModalOpen}
        onClose={handleCloseComprobante}
        maxWidth='md'
        fullWidth
      >
        <DialogTitle>
          Comprobante de Visita
          <IconButton
            disabled={soloLectura}
            aria-label="close"
            onClick={handleCloseComprobante}
            sx={{
              position: 'absolute',
              right: 8,
              top: 8,
              color: (theme) => theme.palette.grey[500],
            }}
          >
            <i className='ri-close-line' />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {selectedVisit ? (
            <Box sx={{ mt: 2 }}>
              {/* Encabezado con botones */}
              <Grid container spacing={1} sx={{ mb: 2 }}>
                {isEditing ? (
                  <>
                    <Grid item xs={6} />
                    <Grid item xs={3}>
                      <Button
                        disabled={soloLectura}
                        variant='contained'
                        color='success'
                        size='small'
                        fullWidth
                        onClick={handleSaveChanges}
                      >
                        Guardar
                      </Button>
                    </Grid>
                    <Grid item xs={3}>
                      <Button
                        disabled={soloLectura}
                        variant='contained'
                        color='error'
                        size='small'
                        fullWidth
                        onClick={() => {
                          setIsEditing(false)
                          setEditedVisit({})
                        }}
                      >
                        Cancelar
                      </Button>
                    </Grid>
                  </>
                ) : (
                  <>
                    <Grid item xs={9} />
                    <Grid item xs={3} sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                      <Button
                        disabled={soloLectura}
                        variant='outlined'
                        color='primary'
                        size='small'
                        onClick={handleStartEditing}
                      >
                        Editar
                      </Button>
                    </Grid>
                  </>
                )}
              </Grid>

              <Divider sx={{ my: 2 }} />

              {/* Información de la visita - Layout similar a la captura */}
              <Grid container spacing={3}>
                {/* Columna izquierda - Información de la visita */}
                <Grid item xs={6}>
                  <Box>
                    <Typography variant='body2' sx={{ mb: 1 }}>
                      Cliente - N° Obra: <strong>{selectedVisit.cliente?.nombreCliente || '---'} - {selectedVisit.obra?.numeroObra || '---'}</strong>
                    </Typography>
                    <Typography variant='body2' sx={{ mb: 1 }}>
                      Fecha Visita: <strong>{selectedVisit.fechaInicio ? (() => {
                        const fechaInicio = parseDateFromBackend(selectedVisit.fechaInicio.toString())
                        const fechaFin = selectedVisit.fechaFin ? parseDateFromBackend(selectedVisit.fechaFin.toString()) : null
                        const fecha = fechaInicio.toLocaleDateString('es-ES')
                        const horaInicio = `${fechaInicio.getHours().toString().padStart(2, '0')}:${fechaInicio.getMinutes().toString().padStart(2, '0')}`
                        const horaFin = fechaFin ? `${fechaFin.getHours().toString().padStart(2, '0')}:${fechaFin.getMinutes().toString().padStart(2, '0')}` : '---'
                        return `${fecha} - ${horaInicio} ${horaFin}`
                      })() : '---'}</strong>
                    </Typography>
                    <Typography variant='body2' sx={{ mb: 1 }}>
                      Laboratorista: <strong>{selectedVisit.asignados?.[0]?.user?.name || '---'}</strong>
                    </Typography>
                  </Box>
                </Grid>

                {/* Columna derecha - Estado */}
                <Grid item xs={6}>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Chip
                      label={selectedVisit.estado.replace(/_/g, ' ')}
                      color={
                        selectedVisit.estado === 'COMPLETADA' ? 'success' :
                          selectedVisit.estado === 'EN_REVISION' ? 'warning' :
                            selectedVisit.estado === 'AGENDADA' ? 'info' :
                              'primary'
                      }
                      variant='outlined'
                    />
                  </Box>
                </Grid>

                {/* Información de horarios */}
                <Grid item xs={6}>
                  <Box>
                    {isEditing ? (
                      <>
                        <Box sx={{ mb: 2 }}>
                          <Typography variant='body2' sx={{ mb: 1 }}>
                            Hora Llegada:
                          </Typography>
                          <TextField
                            fullWidth
                            size='small'
                            value={editedVisit.horaLlegada || ''}
                            onChange={(e) => handleFieldChange('horaLlegada', e.target.value)}
                            placeholder='HH:MM'
                          />
                        </Box>
                        <Box sx={{ mb: 2 }}>
                          <Typography variant='body2' sx={{ mb: 1 }}>
                            Hora Salida:
                          </Typography>
                          <TextField
                            fullWidth
                            size='small'
                            value={editedVisit.horaSalida || ''}
                            onChange={(e) => handleFieldChange('horaSalida', e.target.value)}
                            placeholder='HH:MM'
                          />
                        </Box>
                      </>
                    ) : (
                      <>
                        <Typography variant='body2' sx={{ mb: 1 }}>
                          Hora Llegada: <strong>{selectedVisit.horaLlegada || '---'}</strong>
                        </Typography>
                        <Typography variant='body2' sx={{ mb: 1 }}>
                          Hora Salida: <strong>{selectedVisit.horaSalida || '---'}</strong>
                        </Typography>
                      </>
                    )}
                  </Box>
                </Grid>

                {/* Información de movilización */}
                <Grid item xs={6}>
                  <Box>
                    {isEditing ? (
                      <>
                        <Box sx={{ mb: 2 }}>
                          <Typography variant='body2' sx={{ mb: 1 }}>
                            Movilización:
                          </Typography>
                          <TextField
                            fullWidth
                            size='small'
                            value={editedVisit.movilizacion || ''}
                            onChange={(e) => handleFieldChange('movilizacion', e.target.value)}
                            placeholder='Ingrese movilización'
                          />
                        </Box>
                        <Box sx={{ mb: 2 }}>
                          <Typography variant='body2' sx={{ mb: 1 }}>
                            Km. Adic:
                          </Typography>
                          <TextField
                            fullWidth
                            size='small'
                            value={editedVisit.kmAdicionales || ''}
                            onChange={(e) => handleFieldChange('kmAdicionales', e.target.value)}
                            placeholder='Ingrese km adicionales'
                          />
                        </Box>
                      </>
                    ) : (
                      <>
                        <Typography variant='body2' sx={{ mb: 1 }}>
                          Movilización: <strong>{selectedVisit.movilizacion || '---'}</strong>
                        </Typography>
                        <Typography variant='body2'>
                          Km. Adic: <strong>{selectedVisit.kmAdicionales || '---'}</strong>
                        </Typography>
                      </>
                    )}
                  </Box>
                </Grid>
              </Grid>

              <Divider sx={{ my: 3 }} />

              {/* Tabla de servicios */}
              <Box sx={{ mb: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Button
                    disabled={soloLectura}
                    variant='contained'
                    size='small'
                    onClick={(e) => handleOpenServiciosBuscador(e.currentTarget)}
                  >
                    +
                  </Button>
                </Box>

                <Box sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: 1,
                  overflow: 'hidden'
                }}>
                  <Grid container sx={{
                    backgroundColor: '#f5f5f5',
                    borderBottom: '1px solid #e0e0e0',
                    fontWeight: 'bold'
                  }}>
                    <Grid item xs={2} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                      <Typography variant='body2'>SKU</Typography>
                    </Grid>
                    <Grid item xs={4} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                      <Typography variant='body2'>Servicio</Typography>
                    </Grid>
                    <Grid item xs={2} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                      <Typography variant='body2'>Cantidad</Typography>
                    </Grid>
                    <Grid item xs={2} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                      <Typography variant='body2'>Obs</Typography>
                    </Grid>
                    <Grid item xs={2} sx={{ p: 1 }}>
                      <Typography variant='body2'>Acciones</Typography>
                    </Grid>
                  </Grid>

                  {serviciosFiltradosModal && serviciosFiltradosModal.length > 0 ? (
                    serviciosFiltradosModal.map((servicio, index) => (
                      <Grid container key={index} sx={{ borderBottom: '1px solid #e0e0e0' }}>
                        <Grid item xs={2} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                          <Typography variant='body2'>{servicio.codigo}</Typography>
                        </Grid>
                        <Grid item xs={4} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                          <Typography variant='body2'>{servicio.servicio}</Typography>
                        </Grid>
                        <Grid item xs={2} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                          {editingServiceId === servicio.id ? (
                            <TextField
                              fullWidth
                              size='small'
                              type='number'
                              value={editedServiceData.cantidad}
                              onChange={(e) => setEditedServiceData(prev => ({
                                ...prev,
                                cantidad: parseInt(e.target.value) || 0
                              }))}
                              inputProps={{ min: 0 }}
                            />
                          ) : (
                            <Typography variant='body2'>{servicio.cantidad}</Typography>
                          )}
                        </Grid>
                        <Grid item xs={2} sx={{ p: 1, borderRight: '1px solid #e0e0e0' }}>
                          {editingServiceId === servicio.id ? (
                            <TextField
                              fullWidth
                              size='small'
                              multiline
                              minRows={2}
                              maxRows={6}
                              value={editedServiceData.observacion}
                              onChange={(e) => setEditedServiceData(prev => ({
                                ...prev,
                                observacion: e.target.value
                              }))}
                              placeholder='Observaciones...'
                              sx={{
                                '& .MuiInputBase-input': {
                                  whiteSpace: 'pre-wrap'
                                }
                              }}
                            />
                          ) : (
                            <Typography
                              variant='body2'
                              color='text.secondary'
                              sx={{
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word'
                              }}
                            >
                              {servicio.observacion || '---'}
                            </Typography>
                          )}
                        </Grid>
                        <Grid item xs={2} sx={{ p: 1 }}>
                          <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center', alignItems: 'center' }}>
                            {editingServiceId === servicio.id ? (
                              <>
                                <Tooltip title="Guardar cambios">
                                  <IconButton
                                    disabled={soloLectura}
                                    size='small'
                                    color='success'
                                    onClick={handleSaveServiceChanges}
                                  >
                                    <i className='ri-check-line' style={{ fontSize: '16px' }} />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Cancelar edición">
                                  <IconButton
                                    disabled={soloLectura}
                                    size='small'
                                    color='error'
                                    onClick={handleCancelEditingService}
                                  >
                                    <i className='ri-close-line' style={{ fontSize: '16px' }} />
                                  </IconButton>
                                </Tooltip>
                              </>
                            ) : (
                              <>
                                <Tooltip title="Editar servicio">
                                  <IconButton
                                    disabled={soloLectura}
                                    size='small'
                                    color='primary'
                                    onClick={() => handleStartEditingService(servicio)}
                                  >
                                    <i className='ri-edit-line' style={{ fontSize: '16px' }} />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Eliminar servicio">
                                  <IconButton
                                    disabled={soloLectura}
                                    size='small'
                                    color='error'
                                    onClick={() => handleDeleteService(servicio.id)}
                                  >
                                    <i className='ri-delete-bin-line' style={{ fontSize: '16px' }} />
                                  </IconButton>
                                </Tooltip>
                              </>
                            )}
                          </Box>
                        </Grid>
                      </Grid>
                    ))
                  ) : (
                    <Grid container sx={{ p: 2 }}>
                      <Grid item xs={12}>
                      </Grid>
                    </Grid>
                  )}
                </Box>
              </Box>

              {/* Observaciones */}
              <Box sx={{ mb: 3 }}>
                <Typography variant='subtitle1' fontWeight='bold' sx={{ mb: 1 }}>
                  Observaciones
                </Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  placeholder='Campo texto abierto'
                  variant='outlined'
                  size='small'
                />
              </Box>

              {/* Botones de acción */}
              <Grid container spacing={2}>
                <Grid item xs={2}>
                  <Button
                    variant='outlined'
                    color='primary'
                    fullWidth
                    size='small'
                    onClick={handlePDFClick}
                    startIcon={<i className='ri-file-pdf-line' />}
                    disabled={!selectedVisit?.comprobanteVisitaJSON || soloLectura}
                  >
                    PDF
                  </Button>
                </Grid>
                <Grid item xs={7} />
                <Grid item xs={2}>
                  <Button
                    variant='contained'
                    color='success'
                    fullWidth
                    size='small'
                    onClick={handleRecepcionarClick}
                    disabled={!selectedVisit || selectedVisit.estado !== 'EN_REVISION' || soloLectura}
                  >
                    Recepcionar
                  </Button>
                </Grid>
                {/* <Grid item xs={3}>
                  <Button
                    variant='outlined'
                    color='warning'
                    fullWidth
                    size='small'
                    onClick={handleRevisionClick}
                    disabled={!selectedVisit?.ordenesTrabajo?.length}
                  >
                    Revisión
                  </Button>
                </Grid> */}

                <Grid item xs={1}>
                  <Button
                  disabled={soloLectura}
                    variant='outlined'
                    color='info'
                    fullWidth
                    size='small'
                    onClick={() => {
                      handleCloseSpecialStatusModal() // Limpiar primero
                      setIsSpecialStatusOpen(true)
                    }}
                  >
                    !
                  </Button>
                </Grid>
              </Grid>
            </Box>
          ) : (
            <Typography variant='body2' color='text.secondary' textAlign='center'>
              No hay visita seleccionada
            </Typography>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal de Cambio de Estado */}
      <Dialog
        open={isChangeStatusOpen}
        onClose={() => {
          setIsChangeStatusOpen(false)
          setSelectedVisitForStatus(null)
          setNewStatus('')
        }}
        maxWidth='xs'
        fullWidth
      >
        <DialogTitle>Cambiar Estado de la Visita</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <FormControl fullWidth>
              <InputLabel id='estado-select-label'>Estado</InputLabel>
              <Select
                labelId='estado-select-label'
                value={newStatus}
                label='Estado'
                onChange={e => setNewStatus(e.target.value)}
                size='small'
              >
                <MenuItem value='CREADA'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='CREADA' size='small' color='primary' />
                  </Box>
                </MenuItem>
                <MenuItem value='ELIMINADA'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='ELIMINADA' size='small' color='error' />
                  </Box>
                </MenuItem>
                <MenuItem value='AGENDADA'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='AGENDADA' size='small' color='info' />
                  </Box>
                </MenuItem>
                <MenuItem value='SUSPENDIDA'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='SUSPENDIDA' size='small' color='warning' />
                  </Box>
                </MenuItem>
                <MenuItem value='SUSPENDIDA_TERRENO'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='SUSPENDIDA TERRENO' size='small' color='warning' />
                  </Box>
                </MenuItem>
                <MenuItem value='COMPLETADA'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='COMPLETADA' size='small' color='success' />
                  </Box>
                </MenuItem>
                <MenuItem value='EN_REVISION'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='EN REVISION' size='small' color='warning' />
                  </Box>
                </MenuItem>
                <MenuItem value='ANULADA'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='ANULADA' size='small' color='error' />
                  </Box>
                </MenuItem>
                <MenuItem value='RECIBIDA_OK'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='RECIBIDA OK' size='small' color='success' />
                  </Box>
                </MenuItem>

                <MenuItem value='CODIFICADA'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label='CODIFICADA' size='small' color='info' />
                  </Box>
                </MenuItem>
              </Select>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button
            disabled={soloLectura}
            onClick={() => {
              setIsChangeStatusOpen(false)
              setSelectedVisitForStatus(null)
              setNewStatus('')
            }}
          >
            Cancelar
          </Button>
          <Button
            variant='contained'
            onClick={handleChangeStatus}
            disabled={!newStatus || newStatus === selectedVisitForStatus?.estado || soloLectura}
          >
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal de Cambio de Estado Masivo */}
      <Dialog
        open={isBulkEditOpen}
        onClose={handleCloseBulkEditModal}
        maxWidth='sm'
        fullWidth
      >
        <DialogTitle>Cambiar Estado de {selectedVisits.length} Visitas</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            {/* Información del estado actual */}
            {selectedVisits.length > 0 && commonSelectedStatus && (
              <Box sx={{
                p: 2,
                backgroundColor: '#f5f5f5',
                borderRadius: 1,
                border: '1px solid #e0e0e0',
                mb: 3
              }}>
                <Typography variant='body2' color='text.secondary'>
                  Estado actual de las {selectedVisits.length} visitas: <strong>{commonSelectedStatus.replace(/_/g, ' ')}</strong>
                </Typography>
              </Box>
            )}

            {/* Selector de Estado */}
            <FormControl fullWidth sx={{ mb: 3 }}>
              <InputLabel id='bulk-estado-select-label'>Estado</InputLabel>
              <Select
                labelId='bulk-estado-select-label'
                value={bulkNewStatus}
                label='Estado'
                onChange={e => setBulkNewStatus(e.target.value)}
                size='small'
              >
                {selectedVisits.length > 0 && commonSelectedStatus && availableStatesForBulkEdit.map(estado => (
                  <MenuItem key={estado} value={estado}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Chip
                        label={estado.replace(/_/g, ' ')}
                        size='small'
                        color={
                          estado === 'ELIMINADA' ? 'error' :
                            estado === 'AGENDADA' ? 'info' :
                              estado === 'SUSPENDIDA' ? 'warning' :
                                estado === 'EN_REVISION' ? 'warning' :
                                  estado === 'ANULADA' ? 'error' :
                                    estado === 'RECIBIDA_OK' ? 'success' :
                                      'primary'
                        }
                      />
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Campo de Observaciones Principal (para estados que lo requieren) */}
            {(bulkNewStatus === 'ELIMINADA' || bulkNewStatus === 'EN_REVISION' || bulkNewStatus === 'ANULADA' || bulkNewStatus === 'RECIBIDA_OK') && (
              <TextField
                fullWidth
                multiline
                rows={3}
                label={
                  bulkNewStatus === 'ELIMINADA' ? 'Observaciones de Eliminación' :
                    bulkNewStatus === 'EN_REVISION' ? 'Observaciones de Revisión' :
                      bulkNewStatus === 'ANULADA' ? 'Observaciones de Anulación' :
                        bulkNewStatus === 'RECIBIDA_OK' ? 'Observaciones de Recepción' :
                          'Observaciones'
                }
                value={bulkSpecialObservaciones}
                onChange={e => setBulkSpecialObservaciones(e.target.value)}
                placeholder="Ingrese las observaciones..."
                sx={{ mb: 3 }}
                required
              />
            )}

            {/* Motivo de Suspensión (solo para Suspendida) */}
            {bulkNewStatus === 'SUSPENDIDA' && (
              <>
                <FormControl fullWidth sx={{ mb: 3 }}>
                  <InputLabel id='bulk-motivo-suspension-label'>Motivo de Suspensión</InputLabel>
                  <Select
                    labelId='bulk-motivo-suspension-label'
                    value={bulkMotivoSuspension}
                    label='Motivo de Suspensión'
                    onChange={e => setBulkMotivoSuspension(e.target.value)}
                    size='small'
                    required
                  >
                    <MenuItem value='CLIMA'>Clima</MenuItem>
                    <MenuItem value='TERRENO_NO_PREPARADO'>Terreno no preparado</MenuItem>
                    <MenuItem value='PROBLEMA_PLANTA'>Problema Planta</MenuItem>
                    <MenuItem value='PROBLEMA_INTERNO_PA'>Problema Interno PA</MenuItem>
                    <MenuItem value='ACREDITACION_PERSONAL'>Acreditación Personal</MenuItem>
                    <MenuItem value='OTRO'>Otro (especificar)</MenuItem>
                  </Select>
                </FormControl>

                {/* Campo adicional cuando se selecciona "Otro" */}
                {bulkMotivoSuspension === 'OTRO' && (
                  <TextField
                    fullWidth
                    multiline
                    rows={2}
                    label='Especificar Motivo'
                    value={bulkObservacionSuspendida}
                    onChange={e => setBulkObservacionSuspendida(e.target.value)}
                    placeholder="Especifique el motivo..."
                    sx={{ mb: 3 }}
                    required
                  />
                )}
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseBulkEditModal} disabled={soloLectura}>
            Cancelar
          </Button>
          <Button
            variant='contained'
            onClick={handleBulkStatusChange}
            disabled={
              !bulkNewStatus ||
              (bulkNewStatus === 'ELIMINADA' && !bulkSpecialObservaciones) ||
              (bulkNewStatus === 'SUSPENDIDA' && !bulkMotivoSuspension) ||
              (bulkNewStatus === 'SUSPENDIDA' && bulkMotivoSuspension === 'OTRO' && !bulkObservacionSuspendida) ||
              ((bulkNewStatus === 'EN_REVISION' || bulkNewStatus === 'ANULADA' || bulkNewStatus === 'RECIBIDA_OK') && !bulkSpecialObservaciones)
              || soloLectura
            }
          >
            Cambiar Estado
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal de Cambio de Estado Especial (Botón !) */}
      <Dialog
        open={isSpecialStatusOpen}
        onClose={handleCloseSpecialStatusModal}
        maxWidth='sm'
        fullWidth
      >
        <DialogTitle>Cambiar Estado de la Visita</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            {/* Información del estado actual */}
            {selectedVisit && (
              <Box sx={{
                p: 2,
                backgroundColor: '#f5f5f5',
                borderRadius: 1,
                border: '1px solid #e0e0e0',
                mb: 3
              }}>
                <Typography variant='body2' color='text.secondary'>
                  Estado actual: <strong>{selectedVisit.estado.replace(/_/g, ' ')}</strong>
                </Typography>
              </Box>
            )}

            {/* Selector de Estado */}
            <FormControl fullWidth sx={{ mb: 3 }}>
              <InputLabel id='special-estado-select-label'>Estado</InputLabel>
              <Select
                labelId='special-estado-select-label'
                value={specialStatus}
                label='Estado'
                onChange={e => setSpecialStatus(e.target.value)}
                size='small'
              >
                {selectedVisit && getAvailableStates(selectedVisit.estado).map(estado => (
                  <MenuItem key={estado} value={estado}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Chip
                        label={estado.replace(/_/g, ' ')}
                        size='small'
                        color={
                          estado === 'ELIMINADA' ? 'error' :
                            estado === 'AGENDADA' ? 'info' :
                              estado === 'SUSPENDIDA' ? 'warning' :
                                estado === 'EN_REVISION' ? 'warning' :
                                  estado === 'ANULADA' ? 'error' :
                                    estado === 'RECIBIDA_OK' ? 'success' :
                                      'primary'
                        }
                      />
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Campo de Observaciones Principal (para estados que lo requieren) */}
            {(specialStatus === 'ELIMINADA' || specialStatus === 'EN_REVISION' || specialStatus === 'ANULADA' || specialStatus === 'RECIBIDA_OK') && (
              <TextField
                fullWidth
                multiline
                rows={3}
                label={
                  specialStatus === 'ELIMINADA' ? 'Observaciones de Eliminación' :
                    specialStatus === 'EN_REVISION' ? 'Observaciones de Revisión' :
                      specialStatus === 'ANULADA' ? 'Observaciones de Anulación' :
                        specialStatus === 'RECIBIDA_OK' ? 'Observaciones de Recepción' :
                          'Observaciones'
                }
                value={specialObservaciones}
                onChange={e => setSpecialObservaciones(e.target.value)}
                placeholder="Ingrese las observaciones..."
                sx={{ mb: 3 }}
                required
              />
            )}

            {/* Motivo de Suspensión (solo para Suspendida) */}
            {specialStatus === 'SUSPENDIDA' && (
              <>
                <FormControl fullWidth sx={{ mb: 3 }}>
                  <InputLabel id='motivo-suspension-label'>Motivo de Suspensión</InputLabel>
                  <Select
                    labelId='motivo-suspension-label'
                    value={motivoSuspension}
                    label='Motivo de Suspensión'
                    onChange={e => setMotivoSuspension(e.target.value)}
                    size='small'
                    required
                  >
                    <MenuItem value='CLIMA'>Clima</MenuItem>
                    <MenuItem value='TERRENO_NO_PREPARADO'>Terreno no preparado</MenuItem>
                    <MenuItem value='PROBLEMA_PLANTA'>Problema Planta</MenuItem>
                    <MenuItem value='PROBLEMA_INTERNO_PA'>Problema Interno PA</MenuItem>
                    <MenuItem value='ACREDITACION_PERSONAL'>Acreditación Personal</MenuItem>
                    <MenuItem value='OTRO'>Otro (especificar)</MenuItem>
                  </Select>
                </FormControl>

                {/* Campo adicional cuando se selecciona "Otro" */}
                {motivoSuspension === 'OTRO' && (
                  <TextField
                    fullWidth
                    multiline
                    rows={2}
                    label='Especificar Motivo'
                    value={observacionSuspendida}
                    onChange={e => setObservacionSuspendida(e.target.value)}
                    placeholder="Especifique el motivo..."
                    sx={{ mb: 3 }}
                    required
                  />
                )}
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button disabled={soloLectura} onClick={handleCloseSpecialStatusModal}>
            Cancelar
          </Button>
          <Button
            variant='contained'
            onClick={handleSpecialStatusChange}
            disabled={
              !specialStatus ||
              (specialStatus === 'ELIMINADA' && !specialObservaciones) ||
              (specialStatus === 'SUSPENDIDA' && !motivoSuspension) ||
              (specialStatus === 'SUSPENDIDA' && motivoSuspension === 'OTRO' && !observacionSuspendida) ||
              ((specialStatus === 'EN_REVISION' || specialStatus === 'ANULADA' || specialStatus === 'RECIBIDA_OK') && !specialObservaciones)
              || soloLectura
            }
          >
            Cambiar Estado
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal de Recepcionar Visita */}
      <Dialog
        open={isRecepcionarModalOpen}
        onClose={handleCloseRecepcionarModal}
        maxWidth='sm'
        fullWidth
      >
        <DialogTitle>Recepcionar Visita</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <TextField
              fullWidth
              multiline
              rows={4}
              label='Observaciones de Recepción'
              value={observacionesRecepcion}
              onChange={e => setObservacionesRecepcion(e.target.value)}
              placeholder="Ingrese observaciones sobre la recepción de la visita..."
              variant='outlined'
              sx={{ mb: 2 }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button disabled={soloLectura} onClick={handleCloseRecepcionarModal}>
            Cancelar
          </Button>
          <Button
            disabled={soloLectura}
            variant='contained'
            color='success'
            onClick={handleConfirmarRecepcion}
          >
            Confirmar Recepción
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar para notificaciones */}
      <Snackbar
        open={alertOpen}
        autoHideDuration={6000}
        onClose={handleAlertClose}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert onClose={handleAlertClose} severity={alertSeverity} sx={{ width: '100%' }}>
          {alertMessage}
        </Alert>
      </Snackbar>

      {/* Popover del buscador de servicios */}
      <Popover
        open={Boolean(serviciosBuscadorAnchorEl)}
        anchorEl={serviciosBuscadorAnchorEl}
        onClose={handleCloseServiciosBuscador}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        PaperProps={{
          sx: {
            width: '100%',
            maxWidth: '500px',
            maxHeight: '400px',
            overflow: 'auto',
            zIndex: 1
          }
        }}
      >
        <Box sx={{ p: 2 }}>
          <TextField
            fullWidth
            size='small'
            placeholder='Buscar por nombre, descripción o código...'
            value={searchTerm}
            onChange={handleSearchChange}
            InputProps={{
              startAdornment: (
                <InputAdornment position='start'>
                  <SearchIcon />
                </InputAdornment>
              )
            }}
          />

          <Grid container spacing={2} sx={{ mt: 2 }}>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size='small'>
                <InputLabel>Área</InputLabel>
                <Select
                  value={selectedArea}
                  label='Área'
                  onChange={handleAreaChange}
                  disabled={true} // Deshabilitar el selector de área
                >
                  <MenuItem value='Servicios'>Servicios</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size='small'>
                <InputLabel>Tipo</InputLabel>
                <Select
                  value={selectedTipo}
                  label='Tipo'
                  onChange={handleTipoChange}
                >
                  <MenuItem value=''>Todos</MenuItem>
                  {tipos.map(tipo => (
                    <MenuItem key={tipo} value={tipo}>
                      {tipo}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={4}>
              <FormControl size='small' fullWidth>
                <InputLabel shrink>Familia</InputLabel>
                <Select
                  value={selectedFamilia}
                  label='Familia'
                  onChange={handleFamiliaChange}
                  displayEmpty
                  renderValue={selected => selected === '' ? 'Todas' : selected}
                  disabled={!selectedAreaId}
                >
                  <MenuItem value=''>Todas</MenuItem>
                  {familias.map(familia => (
                    <MenuItem key={familia.id} value={familia.nombre}>
                      {familia.nombre}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>

          <FormControlLabel
            control={
              <Switch
                checked={showOnlyPaquetes}
                onChange={handleShowOnlyPaquetesChange}
                size='small'
              />
            }
            label='Solo paquetes'
            sx={{ mt: 2 }}
          />

          <List sx={{ pt: 2 }}>
            {filteredProductos.map(producto => (
              <ListItem
                key={producto.id}
                onClick={() => handleSelectProduct(producto)}
                sx={{
                  cursor: 'pointer',
                  '&:hover': {
                    backgroundColor: 'action.hover'
                  },
                  flexDirection: 'column',
                  alignItems: 'flex-start'
                }}
              >
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant='body1'>
                        {producto.nombre}
                        {producto.norma && (
                          <Typography component='span' color='text.secondary'>
                            {' '}- {producto.norma}
                          </Typography>
                        )}
                      </Typography>
                      {producto.esPaquete && (
                        <Typography
                          variant='caption'
                          sx={{
                            backgroundColor: 'primary.main',
                            color: 'white',
                            px: 1,
                            py: 0.5,
                            borderRadius: 1,
                            ml: 1
                          }}
                        >
                          Paquete
                        </Typography>
                      )}
                    </Box>
                  }
                  secondary={
                    <Box>
                      <Typography variant='caption' color='text.secondary'>
                        {producto.area} - {producto.tipo} - {producto.familia}
                      </Typography>
                    </Box>
                  }
                />
              </ListItem>
            ))}
          </List>
          {totalProductos > ITEMS_PER_PAGE && (
            <Box sx={{ p: 1, borderTop: '1px solid #e0e0e0', display: 'flex', justifyContent: 'center', gap: 1 }}>
              <Button
                size='small'
                onClick={() => setProductsPage(prev => Math.max(0, prev - 1))}
                disabled={productsPage === 0 || soloLectura}
              >
                Anterior
              </Button>
              <Typography variant='body2' sx={{ alignSelf: 'center' }}>
                Página {productsPage + 1} de {Math.max(1, Math.ceil(totalProductos / ITEMS_PER_PAGE))}
              </Typography>
              <Button
                size='small'
                onClick={() =>
                  setProductsPage(prev => Math.min(Math.ceil(totalProductos / ITEMS_PER_PAGE) - 1, prev + 1))
                }
                disabled={productsPage >= Math.ceil(totalProductos / ITEMS_PER_PAGE) - 1 || soloLectura}
              >
                Siguiente
              </Button>
            </Box>
          )}
        </Box>
      </Popover>

      {/* Popover para mostrar el nombre completo de la obra */}
      <Popover
        id="obra-popover"
        open={isPopoverOpen}
        anchorEl={popoverAnchor}
        onClose={handlePopoverClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'left',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'left',
        }}
        sx={{
          pointerEvents: 'none',
        }}
        PaperProps={{
          sx: {
            backgroundColor: 'rgba(97, 97, 97, 0.92)',
            color: 'white',
            borderRadius: 1,
            boxShadow: '0px 4px 20px rgba(0, 0, 0, 0.15)',
            '& .MuiTypography-root': {
              color: 'white'
            }
          }
        }}
      >
        <Box sx={{ p: 1.5, maxWidth: 300 }}>
          <Typography variant="body2" sx={{ color: 'white', fontSize: '0.875rem' }}>
            {popoverContent}
          </Typography>
        </Box>
      </Popover>
    </Grid>
  )
}

export default VisitListTable
