'use client'

// React Imports
import { useState, useMemo, useEffect } from 'react'

// MUI Imports
import Card from '@mui/material/Card'
import Divider from '@mui/material/Divider'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'
import TablePagination from '@mui/material/TablePagination'
import Box from '@mui/material/Box'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import Tooltip from '@mui/material/Tooltip'
import LinearProgress from '@mui/material/LinearProgress'
import InputAdornment from '@mui/material/InputAdornment'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import { alpha } from '@mui/material/styles'
import type { SelectChangeEvent } from '@mui/material/Select'

// Third-party Imports
import { toast } from 'react-hot-toast'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  getPaginationRowModel,
  getFilteredRowModel,
  type FilterFn
} from '@tanstack/react-table'
import { rankItem } from '@tanstack/match-sorter-utils'

// Components Imports
import OptionMenu from '@core/components/option-menu'
import JsonEditorModal from './components/JsonEditorModal'
import type { OrdenTrabajo as BaseOrdenTrabajo } from '@/types/otTypes'

// Extender el tipo para incluir el campo estadoOriginal que viene de la API
interface OrdenTrabajo extends BaseOrdenTrabajo {
  estadoOriginal?: string
}

// Utils Imports
import { parseDateFromBackend } from '@/utils/dateUtils'
import { VISIT_STATUS_LABELS } from '@/lib/visit-status-transitions'
import { ESTADO_RETIRO_PROBETA_OPTIONS, type EstadoRetiroProbeta } from '@/lib/ot-retiro-probeta'


// Imports para permisos - NUEVO
import { usePermissions } from '@/hooks/usePermissions'
import { permisos } from '@/permisos/permisos'


interface Agenda {
  id: number
  titulo: string
  fechaInicio: Date | string
  cliente?: {
    nombreCliente: string
    rut?: string
  }
  obra?: {
    nombreObra: string
    numeroObra?: string
  }
  ordenesTrabajo?: OrdenTrabajo[] // Opcional ya que no lo usamos más
}

// Table Styles
import tableStyles from '@core/styles/table.module.css'

const columnHelper = createColumnHelper<OrdenTrabajo>()
const ALL_FILTER_VALUE = '__TODOS__'

const OT_ESTADO_LABELS: Record<string, string> = {
  AGENDADA: 'Agendada',
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  COMPLETADA: 'Completada',
  DISPONIBLE: 'Disponible',
  EN_REVISION: 'En revisión',
  CODIFICADA: 'Codificada',
  CODIFICADA_PARCIAL: 'Codificada parcial',
  ANULADA: 'Anulada',
  CANCELADA: 'Cancelada'
}

const OT_ESTADOS_OPCIONES = [
  'COMPLETADA',
  'DISPONIBLE',
  'EN_REVISION',
  'CODIFICADA',
  'ANULADA',
  'CANCELADA'
] as const

const getOtStatusChipColor = (estado: string): 'warning' | 'success' | 'info' | 'error' | 'default' => {
  if (estado === 'EN_REVISION' || estado === 'EN_PROCESO') return 'warning'
  if (estado === 'DISPONIBLE' || estado === 'COMPLETADA') return 'success'
  if (estado === 'CANCELADA' || estado === 'ANULADA') return 'error'
  if (estado === 'AGENDADA' || estado === 'CODIFICADA' || estado === 'CODIFICADA_PARCIAL') return 'info'
  return 'info'
}

const formatOtEstadoLabel = (estado?: string | null) => {
  if (!estado) return ''
  const upper = estado.trim().toUpperCase()
  if (OT_ESTADO_LABELS[upper]) return OT_ESTADO_LABELS[upper]
  const clean = estado.replace(/_/g, ' ').toLowerCase()
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

const formatVisitEstadoLabel = (estado?: string | null) => {
  if (!estado) return ''
  const upper = estado.trim().toUpperCase()
  if (VISIT_STATUS_LABELS[upper]) return VISIT_STATUS_LABELS[upper]
  const clean = estado.replace(/_/g, ' ').toLowerCase()
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

const escapeCsvCell = (value: unknown) => {
  const str = value == null ? '' : String(value)
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

// Función de filtro fuzzy
const fuzzyFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  const itemRank = rankItem(row.getValue(columnId), value)

  addMeta({ itemRank })

  return itemRank.passed
}

// Función de filtro global
const globalFilterFn: FilterFn<any> = (row, columnId, value, addMeta) => {
  const itemRank = rankItem(row.getValue(columnId), value)

  addMeta({ itemRank })

  return itemRank.passed
}

// Función para obtener el nombre del servicio desde el objeto tipoOT
const getServiceName = (tipoOT: any) => {
  if (typeof tipoOT === 'object' && tipoOT?.descripcion) {
    return tipoOT.descripcion
  }
  return 'Servicio no definido'
}

// Función para obtener el código de OT desde el objeto tipoOT
const getOTCode = (tipoOT: any) => {
  if (typeof tipoOT === 'object' && tipoOT?.codigo) {
    return tipoOT.codigo
  }
  return 'Sin código'
}

const getOTNumber = (ot: OrdenTrabajo) => {
  if (ot.numeroCorrelativo != null) {
    return String(ot.numeroCorrelativo).padStart(6, '0')
  }

  return getOTCode(ot.tipoOT)
}

const OtListTable = ({
  selectedVisit,
  selectedVisits,
  fechaInicio,
  fechaFin,
  clienteId,
  obraId,
  laboratorista,
  sectorComercial,
  comuna,
  refreshTrigger
}: {
  selectedVisit: Agenda | null
  selectedVisits: Agenda[]
  fechaInicio?: string
  fechaFin?: string
  clienteId?: string
  obraId?: string
  laboratorista?: string
  sectorComercial?: string
  comuna?: string
  refreshTrigger?: number
}) => {
  // States
  const [pageSize, setPageSize] = useState(6)
  const [pageIndex, setPageIndex] = useState(0)
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({})
  const [selectedOT, setSelectedOT] = useState<OrdenTrabajo | null>(null)
  const [jsonModalOpen, setJsonModalOpen] = useState(false)
  const [otStatusDialogOpen, setOtStatusDialogOpen] = useState(false)
  const [selectedOtForStatus, setSelectedOtForStatus] = useState<OrdenTrabajo | null>(null)
  const [newOtStatus, setNewOtStatus] = useState('')
  const [updatingOtStatus, setUpdatingOtStatus] = useState(false)
  const [globalFilter, setGlobalFilter] = useState('')
  const [filteredData, setFilteredData] = useState<OrdenTrabajo[]>([])
  // Estados disponibles para las órdenes de trabajo (se cargan todos desde la base de datos)
  const [estadosDisponibles, setEstadosDisponibles] = useState<string[]>([])


  // Hook de permisos
  const { hasPermission } = usePermissions()

  // Verificar si el usuario solo tiene permisos de lectura
  const soloLectura =
    hasPermission(permisos.empresa.ver) &&
    !hasPermission(permisos.empresa.crear) &&
    !hasPermission(permisos.empresa.editar) &&
    !hasPermission(permisos.empresa.eliminar)


  const [filters, setFilters] = useState({
    serviciosSeleccionados: [] as string[],
    estadosSeleccionados: [] as string[],
    retiroProbeta: '' as '' | EstadoRetiroProbeta,
    porCodificar: false
  })
  const [allOTs, setAllOTs] = useState<OrdenTrabajo[]>([])
  const [loading, setLoading] = useState(true)
  // Estado para los tipos de orden de trabajo desde la base de datos
  const [tiposOrdenTrabajo, setTiposOrdenTrabajo] = useState<Array<{ value: number, label: string }>>([])

  // Cargar tipos de orden de trabajo
  useEffect(() => {
    const fetchTiposOT = async () => {
      try {
        const response = await fetch('/api/tipos-orden-trabajo')
        if (response.ok) {
          const tipos = await response.json()
          const tiposFormatted = tipos.map((tipo: any) => ({
            value: tipo.id,
            label: tipo.descripcion || 'Sin descripción'
          }))
          setTiposOrdenTrabajo(tiposFormatted)
        }
      } catch (error) {
        console.error('Error al cargar tipos de OT:', error)
      }
    }

    fetchTiposOT()
  }, [])

  // Cargar todos los estados de OT desde la base de datos
  useEffect(() => {
    const fetchEstadosOT = async () => {
      try {
        const response = await fetch('/api/estados-ot')
        if (response.ok) {
          const estados = await response.json()
          // Usar los estados mapeados (palabras completas) en lugar de los códigos
          const estadosFormatted = estados
            .map((estado: any) => estado.estado)
            .filter(Boolean)
            .sort() // Ordenar alfabéticamente para mejor UX
          setEstadosDisponibles(estadosFormatted)
        }
      } catch (error) {
        console.error('Error al cargar estados de OT:', error)
        // Fallback a estados por defecto en caso de error
        setEstadosDisponibles([
          'AGENDADA',
          'CANCELADA',
          'CODIFICADA',
          'COMPLETADA',
          'DISPONIBLE',
          'EN_PROCESO',
          'EN_REVISION'
        ])
      }
    }

    fetchEstadosOT()
  }, [])
  const [agendas, setAgendas] = useState<Agenda[]>([])

  // Ya no necesitamos el estado del popover, el Tooltip se maneja automáticamente

  // Función helper para obtener información de cliente y obra desde la agenda incluida en la OT
  const getClienteObraFromOT = (ot: OrdenTrabajo) => {
    // Usar la información de la agenda que viene incluida en la respuesta de la API
    if (ot.agenda?.cliente && ot.agenda?.obra) {
      return {
        cliente: ot.agenda.cliente.nombreCliente || 'Sin cliente',
        numeroObra: ot.agenda.obra.numeroObra || 'Sin obra',
        nombreObra: ot.agenda.obra.nombreObra || 'Sin obra'
      }
    }

    return { cliente: 'Sin cliente', numeroObra: 'Sin obra', nombreObra: 'Sin obra' }
  }

  // Cargar todas las agendas
  useEffect(() => {
    const fetchAgendas = async () => {
      try {
        const response = await fetch('/api/agenda')
        if (!response.ok) throw new Error('Error al cargar agendas')
        const data = await response.json()
        setAgendas(data)
      } catch (error) {
        console.error('Error al cargar agendas:', error)
      }
    }

    fetchAgendas()
  }, [])

  // Construir URL de consulta para OTs respetando selección de visitas o filtros generales
  const buildOtQueryUrl = () => {
    const params = new URLSearchParams()

    // Si hay visitas seleccionadas, restringir el universo de OTs a las visitas seleccionadas
    if (selectedVisits && selectedVisits.length > 0) {
      const agendaIds = selectedVisits.map(visit => visit.id.toString())
      params.append('agendaIds', agendaIds.join(','))
      console.log('Cargando OTs para visitas:', agendaIds)
    } else {
      // Si no hay visitas seleccionadas, aplicar todos los filtros generales
      if (fechaInicio) params.append('fechaInicio', fechaInicio)
      if (fechaFin) params.append('fechaFin', fechaFin)
      if (clienteId) params.append('clienteId', clienteId)
      if (obraId) params.append('obraId', obraId)
      if (laboratorista) params.append('laboratorista', laboratorista)
      if (sectorComercial) params.append('sectorComercial', sectorComercial)
      if (comuna) params.append('comuna', comuna)
    }

    return params.toString() ? `/api/ot?${params.toString()}` : '/api/ot'
  }

  // Cargar OTs basadas en visitas seleccionadas o filtros generales
  useEffect(() => {
    const hasSelectedVisits = Boolean(selectedVisits && selectedVisits.length > 0)
    const hasDateFilter = Boolean(fechaInicio || fechaFin)
    if (!hasSelectedVisits && !hasDateFilter) {
      return
    }
    const controller = new AbortController()
    const fetchOTs = async () => {
      try {
        setLoading(true)

        const url = buildOtQueryUrl()
        console.log('Fetching OTs from:', url)
        const response = await fetch(url, { signal: controller.signal })

        if (!response.ok) throw new Error('Error al cargar OTs')
        const data = await response.json()

        if (controller.signal.aborted) return
        console.log('OTs cargadas:', data.length)
        setAllOTs(data)
        setFilteredData(data)
        setRowSelection({})
        setPageIndex(0)
      } catch (error: any) {
        if (error?.name === 'AbortError') return
        console.error('Error al cargar OTs:', error)
        setAllOTs([])
        setFilteredData([])
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    fetchOTs()
    return () => controller.abort()
  }, [selectedVisits, fechaInicio, fechaFin, clienteId, obraId, laboratorista, sectorComercial, comuna, refreshTrigger])

  // Effect para manejar los filtros
  useEffect(() => {
    // Si no hay OTs, no hacer nada
    if (allOTs.length === 0) return

    console.log('OtListTable - Aplicando filtros locales')
    console.log('OtListTable - allOTs count:', allOTs.length)
    console.log('OtListTable - globalFilter:', globalFilter)

    let result = [...allOTs]

    // Filtrar por servicios seleccionados (múltiples)
    if (filters.serviciosSeleccionados.length > 0) {
      result = result.filter(ot => filters.serviciosSeleccionados.includes(String(ot.tipoOrdenTrabajoId)))
    }

    // Filtrar por estados seleccionados (múltiples)
    if (filters.estadosSeleccionados.length > 0) {
      result = result.filter(ot => {
        // Comparar tanto con el estado mapeado como con el estado original
        return filters.estadosSeleccionados.includes(ot.estado) ||
          (ot.estadoOriginal && filters.estadosSeleccionados.includes(ot.estadoOriginal))
      })
    }

    // Filtrar por estado de retiro de probetas de hormigón
    if (filters.retiroProbeta) {
      result = result.filter(ot => (ot.estadoRetiroProbeta || 'NO_APLICA') === filters.retiroProbeta)
    }

    // Filtro "Por codificar" - mostrar OTs con estado distinto a CODIFICADA
    // Este filtro se aplica después de los filtros de servicio y estados
    // para mostrar solo las OTs que necesitan ser codificadas
    if (filters.porCodificar) {
      const beforeCount = result.length
      result = result.filter(ot => ot.estado !== 'CODIFICADA')
      console.log(`Filtro "Por codificar": ${beforeCount} -> ${result.length} OTs (excluyendo CODIFICADA)`)
    }

    // Búsqueda global - busca en todos los campos relevantes
    if (globalFilter) {
      const searchTerm = globalFilter.toLowerCase().trim()

      result = result.filter(ot => {
        // Crear array con todos los valores para buscar
        const searchableValues = [
          // Campos directos de la OT
          ot.estado, // Ahora ya viene mapeado desde la API
          ot.estadoOriginal, // También buscar en el estado original (código)
          ...ot.numeroTarjeta,
          ot.numeroCorrelativo != null ? String(ot.numeroCorrelativo).padStart(6, '0') : undefined,
          ot.numeroCorrelativo != null ? String(ot.numeroCorrelativo) : undefined,
          ot.clave,
          ot.correlativ,
          ot.fklbdocver,
          ot.fklbrutser,
          ot.id,
          // Usuario
          ot.user?.name,
          ot.user?.email,
          // Tipo de OT (campos que se muestran en la tabla)
          ot.tipoOT?.codigo,
          ot.tipoOT?.descripcion
        ]

        // Agregar información de cliente y obra
        try {
          const clienteObraInfo = getClienteObraFromOT(ot)
          searchableValues.push(
            clienteObraInfo.cliente,
            clienteObraInfo.numeroObra,
            clienteObraInfo.nombreObra
          )
        } catch (error) {
          // Silencioso - continuar sin info de cliente/obra
        }

        // Agregar fecha formateada (usando tanto createdAt como la fecha de la agenda relacionada)
        // La fecha de creación de la OT
        if (ot.createdAt) {
          try {
            const dateValue = ot.createdAt
            const dateString = dateValue instanceof Date ? dateValue.toISOString() : dateValue
            const date = parseDateFromBackend(dateString)
            const day = String(date.getDate()).padStart(2, '0')
            const month = String(date.getMonth() + 1).padStart(2, '0')
            const year = date.getFullYear()

            // Agregar ambos formatos para búsqueda
            const fechaFormateadaVista = `${day}-${month}-${year}` // Para mostrar en tabla
            const fechaFormateadaFiltro = `${year}-${month}-${day}` // Para filtrar por rango

            searchableValues.push(fechaFormateadaVista, fechaFormateadaFiltro)
          } catch (error) {
            // Silencioso - continuar sin fecha formateada
          }
        }

        // También agregar la fecha de la agenda relacionada (incluida en la OT)
        try {
          const agenda = ot.agenda as any // Casting temporal para evitar problemas de tipo
          if (agenda?.fechaInicio) {
            const dateString = agenda.fechaInicio instanceof Date ? agenda.fechaInicio.toISOString() : agenda.fechaInicio
            const date = parseDateFromBackend(dateString.toString())
            const day = String(date.getDate()).padStart(2, '0')
            const month = String(date.getMonth() + 1).padStart(2, '0')
            const year = date.getFullYear()

            const fechaAgendaVista = `${day}-${month}-${year}`
            const fechaAgendaFiltro = `${year}-${month}-${day}`

            searchableValues.push(fechaAgendaVista, fechaAgendaFiltro)
          }
        } catch (error) {
          // Silencioso - continuar sin fecha de agenda
        }

        // Filtrar valores válidos y convertir a string
        const validValues = searchableValues
          .filter(value => value != null && value !== '')
          .map(value => String(value).toLowerCase())

        // Buscar el término en cualquiera de los valores
        return validValues.some(value => value.includes(searchTerm))
      })
    }

    console.log('OtListTable - result count after all filters:', result.length)
    setFilteredData(result)
    setRowSelection({})
    setPageIndex(0)
  }, [allOTs, filters, globalFilter])

  // Handler para limpiar filtros
  const handleClearFilters = () => {
    setFilters({ serviciosSeleccionados: [], estadosSeleccionados: [], retiroProbeta: '', porCodificar: false })
    setGlobalFilter('')
    console.log('Todos los filtros han sido limpiados')
  }

  // Handler para manejar el cambio del Select de retiro de probetas
  const handleRetiroProbetaChange = (e: SelectChangeEvent<string>) => {
    setFilters(prev => ({ ...prev, retiroProbeta: e.target.value as '' | EstadoRetiroProbeta }))
  }

  // Handler para manejar el cambio del Select de servicios múltiples
  const handleServiciosChange = (e: SelectChangeEvent<string[]>) => {
    const value = e.target.value as string[]
    if (value.includes(ALL_FILTER_VALUE)) {
      setFilters(prev => ({ ...prev, serviciosSeleccionados: [] }))
      return
    }
    setFilters(prev => ({ ...prev, serviciosSeleccionados: value }))
  }

  // Handler para manejar el cambio del Select de estados múltiples
  const handleEstadosChange = (e: SelectChangeEvent<string[]>) => {
    const value = e.target.value as string[]
    if (value.includes(ALL_FILTER_VALUE)) {
      setFilters(prev => ({ ...prev, estadosSeleccionados: [] }))
      return
    }
    setFilters(prev => ({ ...prev, estadosSeleccionados: value }))
  }

  // Handler para alternar el filtro rápido "Por codificar"
  const handleTogglePorCodificar = () => {
    setFilters(prev => ({ ...prev, porCodificar: !prev.porCodificar }))
  }

  const handlePDFClick = async (ot: OrdenTrabajo) => {
    console.log('OT seleccionada para PDF:', ot) // Para debug

    try {
      // Llamar al endpoint del backend para generar y descargar el PDF
      const response = await fetch(`/api/ot/${ot.id}/pdf`)

      if (!response.ok) {
        throw new Error('Error al generar el PDF')
      }

      // Obtener el blob del PDF
      const blob = await response.blob()

      // Crear URL temporal para el blob
      const url = window.URL.createObjectURL(blob)

      // Crear elemento <a> para forzar la descarga
      const link = document.createElement('a')
      link.href = url

      // Generar nombre del archivo
      const tipoCode = ot.tipoOT?.codigo || 'OT'
      const fileName = `${tipoCode}_${getOTNumber(ot)}.pdf`
      link.download = fileName

      // Simular click para iniciar descarga
      document.body.appendChild(link)
      link.click()

      // Limpiar
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)

      toast.success('PDF generado y descargado exitosamente')
    } catch (error) {
      console.error('Error al descargar PDF:', error)
      toast.error('Error al generar el PDF')
    }
  }

  const handleEditClick = async (ot: OrdenTrabajo) => {
    console.log('Editar OT JSON:', ot.id)

    try {
      // Cargar datos actualizados desde el backend
      const response = await fetch(`/api/ot/${ot.id}`)
      if (!response.ok) {
        throw new Error('Error al cargar los datos de la OT')
      }

      const otUpdated = await response.json()
      setSelectedOT(otUpdated)
      setJsonModalOpen(true)
    } catch (error) {
      console.error('Error al cargar la OT:', error)
      toast.error('Error al cargar los datos de la OT')
    }
  }

  const handleJsonSave = async () => {
    // Mostrar mensaje de éxito sin recargar la página
    toast.success('JSON guardado exitosamente')

    // Recargar los datos de las OTs para reflejar los cambios
    try {
      setLoading(true)

      const url = buildOtQueryUrl()
      const response = await fetch(url)

      if (!response.ok) throw new Error('Error al cargar OTs')
      const data = await response.json()

      setAllOTs(data)
      setFilteredData(data)
    } catch (error) {
      console.error('Error al recargar OTs:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleOpenOtStatusDialog = (ot: OrdenTrabajo) => {
    setSelectedOtForStatus(ot)
    setNewOtStatus(OT_ESTADOS_OPCIONES.includes(ot.estado as (typeof OT_ESTADOS_OPCIONES)[number]) ? ot.estado : '')
    setOtStatusDialogOpen(true)
  }

  const handleConfirmOtStatusChange = async () => {
    if (!selectedOtForStatus || !newOtStatus) return
    try {
      setUpdatingOtStatus(true)
      const res = await fetch(`/api/ot/${selectedOtForStatus.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: newOtStatus })
      })
      if (!res.ok) {
        throw new Error('No se pudo actualizar el estado de la OT')
      }
      setAllOTs(prev =>
        prev.map(item =>
          item.id === selectedOtForStatus.id ? { ...item, estado: newOtStatus, estadoOriginal: newOtStatus } : item
        )
      )
      setOtStatusDialogOpen(false)
      setSelectedOtForStatus(null)
      setNewOtStatus('')
      toast.success(
        `Estado de la OT ${getOTNumber(selectedOtForStatus)} actualizado a ${formatOtEstadoLabel(newOtStatus)}`
      )
    } catch (error) {
      console.error('Error al actualizar estado de OT:', error)
      toast.error('Error al actualizar el estado de la OT')
    } finally {
      setUpdatingOtStatus(false)
    }
  }

  // Columns Definition
  const columns = useMemo(
    () => [
      {
        id: 'select',
        header: ({ table }: any) => (
          <Checkbox
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
            indeterminate={table.getIsSomeRowsSelected()}
          />
        ),
        cell: ({ row }: any) => <Checkbox checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />,
        size: 50
      },
      columnHelper.accessor('numeroCorrelativo', {
        header: 'OT',
        cell: info => {
          const n = info.getValue() as number | null | undefined
          return (
            <Typography>
              {n != null ? String(n).padStart(6, '0') : getOTCode(info.row.original.tipoOT)}
            </Typography>
          )
        }
      }),
      columnHelper.accessor('createdAt', {
        header: 'FECHA',
        cell: info => {
          const dateValue = info.getValue()
          // Si ya es una fecha, convertir a string primero
          const dateString = dateValue instanceof Date ? dateValue.toISOString() : dateValue
          const date = parseDateFromBackend(dateString)
          const day = String(date.getDate()).padStart(2, '0')
          const month = String(date.getMonth() + 1).padStart(2, '0')
          const year = date.getFullYear()
          const formattedDate = `${day}-${month}-${year}`
          return <Typography>{formattedDate}</Typography>
        }
      }),
      columnHelper.accessor(row => row.user?.name || 'Sin asignar', {
        id: 'laboratorista',
        header: 'LABORATORISTA',
        cell: info => <Typography>{info.getValue()}</Typography>
      }),
      columnHelper.accessor(
        row => {
          // Usar la información de la agenda incluida en la OT
          return getClienteObraFromOT(row)
        },
        {
          id: 'cliente',
          header: 'CLIENTE/OBRA',
          cell: info => {
            const data = info.getValue()
            return (
              <Tooltip title={`Nombre Obra: ${data.nombreObra}`} arrow>
                <Box sx={{ cursor: 'pointer' }}>
                  <Typography className='capitalize' color='text.primary' variant='body2'>
                    {data.cliente}
                  </Typography>
                  <Typography className='capitalize' color='text.secondary' variant='caption'>
                    {data.numeroObra}
                  </Typography>
                </Box>
              </Tooltip>
            )
          }
        }
      ),
      columnHelper.accessor('tipoOT', {
        id: 'servicio',
        header: 'SERVICIO',
        cell: info => <Typography>{getServiceName(info.getValue())}</Typography>
      }),
      columnHelper.accessor(row => row.numeroTarjeta, {
        id: 'numeroTarjeta',
        header: 'N° TARJETA',
        cell: info => {
          const tarjetas = info.getValue()
          if (tarjetas.length === 0) return <Typography>-</Typography>

          if (tarjetas.length <= 2) {
            return (
              <Box>
                {tarjetas.map((tarjeta, index) => (
                  <Typography key={index} variant='body2'>
                    {tarjeta}
                  </Typography>
                ))}
              </Box>
            )
          }

          // Si hay más de 2 tarjetas, mostrar las primeras 2 y "...ver más"
          return (
            <Box>
              <Typography variant='body2'>{tarjetas[0]}</Typography>
              <Typography variant='body2'>{tarjetas[1]}</Typography>
              <Tooltip title={
                <Box>
                  <Typography variant='subtitle2' sx={{ fontWeight: 'bold', mb: 1, color: 'white' }}>
                    Números de Tarjeta:
                  </Typography>
                  {tarjetas.map((tarjeta, index) => (
                    <Typography key={index} variant='body2' sx={{ color: 'white' }}>
                      • {tarjeta}
                    </Typography>
                  ))}
                </Box>
              } arrow>
                <Typography
                  variant='caption'
                  sx={{
                    cursor: 'pointer',
                    color: 'primary.main',
                    '&:hover': {
                      textDecoration: 'underline'
                    }
                  }}
                >
                  ...ver más
                </Typography>
              </Tooltip>
            </Box>
          )
        }
      }),
      columnHelper.accessor('estado', {
        header: 'ESTADO',
        cell: info => {
          const estado = info.getValue()
          const estadoFormateado = estado.replace(/_/g, ' ')

          // Determinar el color basado en el estado completo
          let color: 'warning' | 'success' | 'info' | 'error' | 'default' = 'info'
          if (estado === 'EN_REVISION') {
            color = 'warning'
          } else if (estado === 'DISPONIBLE') {
            color = 'success'
          } else if (estado === 'COMPLETADA') {
            color = 'success'
          } else if (estado === 'CANCELADA') {
            color = 'error'
          } else if (estado === 'AGENDADA') {
            color = 'info'
          } else if (estado === 'EN_PROCESO') {
            color = 'warning'
          }

          return (
            <Chip
              label={estadoFormateado}
              size='small'
              color={color}
              className='capitalize'
            />
          )
        }
      }),
      columnHelper.accessor('id', {
        header: 'ACCIONES',
        cell: ({ row }) => {
          const ot = row.original

          return (
            <div className='flex items-center gap-1'>
              <Tooltip title='Ver PDF'>
                <span>
                  <IconButton size='small' disabled={soloLectura} onClick={() => handlePDFClick(ot)} aria-label='Ver PDF'>
                    <i className='ri-file-pdf-line' style={{ fontSize: '1.2rem', color: '#FF0000' }} />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title='Codificar'>
                <span>
                  <IconButton
                    size='small'
                    disabled={soloLectura}
                    aria-label='Codificar'
                    onClick={() => {
                      window.location.href = `${window.location.origin}/en/apps/internalcontrol?otId=${ot.id}`
                    }}
                  >
                    <i className='ri-code-s-slash-line' style={{ fontSize: '1.2rem' }} />
                  </IconButton>
                </span>
              </Tooltip>
              <OptionMenu
                iconButtonProps={{ size: 'small', disabled: soloLectura, 'aria-label': 'Más acciones' }}
                iconClassName='text-textSecondary'
                options={[
                  {
                    text: 'Editar',
                    icon: 'ri-edit-line',
                    menuItemProps: {
                      className: 'flex items-center gap-2',
                      disabled: soloLectura,
                      onClick: () => handleEditClick(ot)
                    }
                  },
                  {
                    text: 'Cambiar estado',
                    icon: 'ri-exchange-line',
                    menuItemProps: {
                      className: 'flex items-center gap-2',
                      disabled: soloLectura,
                      onClick: () => handleOpenOtStatusDialog(ot)
                    }
                  }
                ]}
              />
            </div>
          )
        }
      })
    ],
    [selectedVisit, agendas, soloLectura]
  )

  const table = useReactTable({
    data: filteredData,
    columns,
    filterFns: {
      fuzzy: fuzzyFilter,
      global: globalFilterFn
    },
    state: {
      pagination: { pageSize, pageIndex },
      rowSelection
    },
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel()
  })

  const selectedRows = table.getSelectedRowModel().rows
  const selectedOTsCount = selectedRows.length

  const handleExportToExcel = () => {
    const otsToExport = selectedOTsCount > 0 ? selectedRows.map(row => row.original) : filteredData
    if (otsToExport.length === 0) {
      toast.error('No hay órdenes de trabajo para exportar')
      return
    }
    try {
      const headers = [
        'N° OT',
        'ID Visita',
        'ID Solicitud',
        'Fecha OT',
        'Laboratorista',
        'Cliente',
        'N° Obra',
        'Nombre Obra',
        'Servicio',
        'Tarjetas',
        'Estado App Terreno',
        'Estado OT',
        'Estado Visita'
      ]
      const rows = otsToExport.map(ot => {
        const dateString = ot.createdAt instanceof Date ? ot.createdAt.toISOString() : ot.createdAt
        const date = parseDateFromBackend(dateString)
        const fechaOt = `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`
        const clienteObraInfo = getClienteObraFromOT(ot)
        const visitaId = ot.agenda?.id ?? ot.agendaId
        const idVisita = visitaId != null ? `V-${visitaId}` : ''
        const solicitudNumero = ot.agenda?.solicitud?.numeroSolicitud ?? ot.agenda?.solicitudId
        const idSolicitud = solicitudNumero != null ? `SS-${solicitudNumero}` : ''
        const tarjetas = ot.numeroTarjeta?.length ? ot.numeroTarjeta.join(', ') : ''
        const estadoAppTerreno = formatOtEstadoLabel(ot.estadoAppTerreno)
        const estadoOt = formatOtEstadoLabel(ot.estado)
        const estadoVisita = formatVisitEstadoLabel(ot.agenda?.estado)
        return [
          getOTNumber(ot),
          idVisita,
          idSolicitud,
          fechaOt,
          ot.user?.name || 'Sin asignar',
          clienteObraInfo.cliente,
          clienteObraInfo.numeroObra,
          clienteObraInfo.nombreObra,
          getServiceName(ot.tipoOT),
          tarjetas,
          estadoAppTerreno,
          estadoOt,
          estadoVisita
        ].map(escapeCsvCell).join(';')
      })
      const csvContent = `\uFEFF${[headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n')}`
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      const now = new Date()
      const dateStr = now.toISOString().split('T')[0]
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-')
      link.href = url
      link.download = `ordenes_trabajo_${dateStr}_${timeStr}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      toast.success(`Se exportaron ${otsToExport.length} órdenes de trabajo a CSV`)
    } catch (error) {
      console.error('Error al exportar OTs a CSV:', error)
      toast.error('Error al exportar a CSV')
    }
  }

  const hasSelectedVisits = Boolean(selectedVisits && selectedVisits.length > 0)
  const contextBadgeLabel = hasSelectedVisits
    ? `${selectedVisits.length} visita${selectedVisits.length > 1 ? 's' : ''} seleccionada${selectedVisits.length > 1 ? 's' : ''}`
    : 'Período y filtros generales (todos los estados de visita)'
  const contextBadgeTooltip = hasSelectedVisits
    ? 'Mostrando solo las OTs pertenecientes a las visitas seleccionadas en la tabla superior.'
    : 'Sin visitas seleccionadas se muestran todas las OTs del período y filtros generales, independientemente del estado de su visita. Selecciona visitas arriba para acotar la tabla.'

  return (
    <>
      <Card>
        {/* Encabezado de la sección */}
        <Box
          data-testid='ots-section-header'
          sx={{
            px: 4,
            py: 2.25,
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            flexWrap: 'wrap'
          }}
        >
          <Typography variant='h6' sx={{ fontWeight: 700, color: 'text.primary', fontSize: '1.1rem', lineHeight: 1.3 }}>
            Órdenes de Trabajo
          </Typography>
          <Typography variant='body2' color='text.secondary' data-testid='ots-count-label' sx={{ fontSize: '0.8125rem' }}>
            {filteredData.length} {filteredData.length === 1 ? 'registro' : 'registros'}
          </Typography>
          <Tooltip title={contextBadgeTooltip} arrow>
            <Box
              data-testid='ots-context-badge'
              sx={theme => ({
                px: 1.25,
                py: 0.35,
                borderRadius: '6px',
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                color: theme.palette.primary.main,
                fontSize: '0.75rem',
                fontWeight: 600,
                lineHeight: 1.4,
                cursor: 'default'
              })}
            >
              {contextBadgeLabel}
            </Box>
          </Tooltip>
        </Box>
        <Divider />
        <Box sx={{ height: 3 }}>{loading && <LinearProgress sx={{ height: 3 }} />}</Box>

        {/* Barra de filtros y acciones */}
        <Box
          data-testid='ots-filters-toolbar'
          sx={{
            px: 4,
            pt: 1.5,
            pb: 2.25,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1.5, flexWrap: 'wrap' }}>
            {/* Servicio */}
            <Box sx={{ width: { xs: '100%', sm: 210 } }}>
              <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                Servicio
              </Typography>
              <Select
                fullWidth
                size='small'
                multiple
                displayEmpty
                value={filters.serviciosSeleccionados}
                onChange={handleServiciosChange}
                inputProps={{ 'aria-label': 'Servicio' }}
                sx={{
                  height: 36,
                  borderRadius: '8px',
                  fontSize: '0.8125rem',
                  '& .MuiSelect-select': {
                    py: 0.75,
                    pl: 1.25,
                    pr: '30px !important'
                  }
                }}
                renderValue={selected => {
                  if (selected.length === 0) {
                    return 'Todos'
                  }
                  if (selected.length === 1) {
                    const matched = tiposOrdenTrabajo.find(tipo => String(tipo.value) === selected[0])
                    return matched ? matched.label : selected[0]
                  }
                  return `${selected.length} seleccionados`
                }}
              >
                <MenuItem value={ALL_FILTER_VALUE} dense>
                  <Checkbox size='small' checked={filters.serviciosSeleccionados.length === 0} />
                  <Typography variant='body2' sx={{ fontWeight: 500 }}>
                    Todos
                  </Typography>
                </MenuItem>
                {tiposOrdenTrabajo.map(tipo => {
                  const tipoId = String(tipo.value)
                  return (
                    <MenuItem key={tipo.value} value={tipoId} dense>
                      <Checkbox size='small' checked={filters.serviciosSeleccionados.indexOf(tipoId) > -1} />
                      <Typography variant='body2'>{tipo.label}</Typography>
                    </MenuItem>
                  )
                })}
              </Select>
            </Box>

            {/* Estado OT */}
            <Box sx={{ width: { xs: '100%', sm: 195 } }}>
              <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                Estado OT
              </Typography>
              <Select
                fullWidth
                size='small'
                multiple
                displayEmpty
                value={filters.estadosSeleccionados}
                onChange={handleEstadosChange}
                inputProps={{ 'aria-label': 'Estado OT' }}
                sx={{
                  height: 36,
                  borderRadius: '8px',
                  fontSize: '0.8125rem',
                  '& .MuiSelect-select': {
                    py: 0.75,
                    pl: 1.25,
                    pr: '30px !important'
                  }
                }}
                renderValue={selected => {
                  if (selected.length === 0) {
                    return 'Todos'
                  }
                  if (selected.length === 1) {
                    return selected[0].replace(/_/g, ' ')
                  }
                  return `${selected.length} seleccionados`
                }}
              >
                <MenuItem value={ALL_FILTER_VALUE} dense>
                  <Checkbox size='small' checked={filters.estadosSeleccionados.length === 0} />
                  <Typography variant='body2' sx={{ fontWeight: 500 }}>
                    Todos
                  </Typography>
                </MenuItem>
                {estadosDisponibles.map(estado => (
                  <MenuItem key={estado} value={estado} dense>
                    <Checkbox size='small' checked={filters.estadosSeleccionados.indexOf(estado) > -1} />
                    <Typography variant='body2'>{estado.replace(/_/g, ' ')}</Typography>
                  </MenuItem>
                ))}
              </Select>
            </Box>

            {/* Retiro de probetas de hormigón */}
            <Box sx={{ width: { xs: '100%', sm: 205 } }}>
              <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.secondary', mb: 0.4, lineHeight: 1.2 }}>
                Retiro de probetas de hormigón
              </Typography>
              <Select
                data-testid='ots-filter-retiro-probeta'
                fullWidth
                size='small'
                displayEmpty
                value={filters.retiroProbeta}
                onChange={handleRetiroProbetaChange}
                inputProps={{ 'aria-label': 'Retiro de probetas de hormigón' }}
                sx={{
                  height: 36,
                  borderRadius: '8px',
                  fontSize: '0.8125rem',
                  '& .MuiSelect-select': {
                    py: 0.75,
                    pl: 1.25,
                    pr: '30px !important'
                  }
                }}
              >
                {ESTADO_RETIRO_PROBETA_OPTIONS.map(option => (
                  <MenuItem key={option.value || 'TODOS'} value={option.value} dense>
                    <Typography variant='body2'>{option.label}</Typography>
                  </MenuItem>
                ))}
              </Select>
            </Box>

            {/* Filtro rápido: Por codificar */}
            <Button
              data-testid='ots-quick-por-codificar'
              variant='outlined'
              size='small'
              onClick={handleTogglePorCodificar}
              sx={theme => ({
                height: 36,
                minWidth: 'auto',
                px: 1.5,
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: filters.porCodificar ? 600 : 500,
                textTransform: 'none',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                borderColor: filters.porCodificar ? theme.palette.primary.main : theme.palette.divider,
                color: filters.porCodificar ? theme.palette.primary.main : theme.palette.text.secondary,
                bgcolor: filters.porCodificar ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
                '&:hover': {
                  borderColor: theme.palette.primary.main,
                  bgcolor: alpha(theme.palette.primary.main, 0.12)
                }
              })}
            >
              Por codificar
            </Button>

            {/* Limpiar */}
            <Button
              data-testid='ots-clear-filters'
              disabled={soloLectura}
              variant='text'
              size='small'
              onClick={handleClearFilters}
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

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap', ml: 'auto' }}>
            <TextField
              data-testid='ots-search-input'
              size='small'
              placeholder='N° OT, tarjeta, obra, visita...'
              value={globalFilter}
              onChange={e => setGlobalFilter(e.target.value)}
              sx={{
                width: { xs: '100%', sm: 250 },
                '& .MuiOutlinedInput-root': {
                  height: 36,
                  borderRadius: '8px',
                  fontSize: '0.8125rem'
                }
              }}
              InputProps={{
                endAdornment: globalFilter ? (
                  <InputAdornment position='end'>
                    <IconButton
                      disabled={soloLectura}
                      size='small'
                      onClick={() => setGlobalFilter('')}
                      edge='end'
                    >
                      <i className='ri-close-line' style={{ fontSize: '16px' }} />
                    </IconButton>
                  </InputAdornment>
                ) : undefined
              }}
            />
            <Button
              data-testid='ots-export-excel'
              variant='outlined'
              color='primary'
              size='small'
              onClick={handleExportToExcel}
              disabled={soloLectura || filteredData.length === 0}
              sx={{
                height: 36,
                borderRadius: '8px',
                textTransform: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                whiteSpace: 'nowrap'
              }}
            >
              {selectedOTsCount > 0 ? `Exportar Excel (${selectedOTsCount})` : 'Exportar Excel'}
            </Button>
          </Box>
        </Box>

        {/* Tabla */}
        <Box
          className='overflow-x-auto'
          sx={{
            minHeight: 360,
            opacity: loading ? 0.55 : 1,
            transition: 'opacity 0.15s ease'
          }}
        >
          <table className={tableStyles.table}>
            <thead>
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map(header => (
                    <th key={header.id}>{flexRender(header.column.columnDef.header, header.getContext())}</th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.length > 0 ? (
                table.getRowModel().rows.map(row => (
                  <tr key={row.id}>
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length} style={{ textAlign: 'center', padding: '1rem' }}>
                    {loading ? 'Cargando órdenes de trabajo...' : 'No se encontraron órdenes de trabajo'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Box>

        {/* Paginación */}
        <TablePagination
          component='div'
          count={filteredData.length}
          rowsPerPage={pageSize}
          page={pageIndex}
          onPageChange={(_, page) => setPageIndex(page)}
          onRowsPerPageChange={e => setPageSize(Number(e.target.value))}
          rowsPerPageOptions={[6, 10, 25, 50]}
        />
      </Card>

      {/* Modal de edición JSON */}
      {selectedOT && (
        <JsonEditorModal
          open={jsonModalOpen}
          onClose={() => setJsonModalOpen(false)}
          ot={selectedOT}
          onSave={handleJsonSave}
        />
      )}

      {/* Modal de cambio de estado de OT */}
      <Dialog
        open={otStatusDialogOpen}
        onClose={() => {
          if (!updatingOtStatus) {
            setOtStatusDialogOpen(false)
            setSelectedOtForStatus(null)
            setNewOtStatus('')
          }
        }}
        maxWidth='xs'
        fullWidth
      >
        <DialogTitle>Cambiar estado de OT</DialogTitle>
        <DialogContent>
          {selectedOtForStatus && (
            <Box sx={{ mt: 1.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant='body2' color='text.secondary'>
                OT <strong>{getOTNumber(selectedOtForStatus)}</strong> — {getServiceName(selectedOtForStatus.tipoOT)}
              </Typography>
              <FormControl fullWidth size='small'>
                <InputLabel id='ot-table-status-label'>Estado</InputLabel>
                <Select
                  labelId='ot-table-status-label'
                  value={newOtStatus}
                  label='Estado'
                  onChange={e => setNewOtStatus(e.target.value)}
                >
                  {OT_ESTADOS_OPCIONES.map(est => (
                    <MenuItem key={est} value={est}>
                      <Chip
                        size='small'
                        color={getOtStatusChipColor(est)}
                        label={formatOtEstadoLabel(est)}
                      />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setOtStatusDialogOpen(false)
              setSelectedOtForStatus(null)
              setNewOtStatus('')
            }}
            disabled={updatingOtStatus}
          >
            Cancelar
          </Button>
          <Button
            variant='contained'
            onClick={handleConfirmOtStatusChange}
            disabled={updatingOtStatus || !newOtStatus || newOtStatus === selectedOtForStatus?.estado}
          >
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

    </>
  )
}

export default OtListTable
