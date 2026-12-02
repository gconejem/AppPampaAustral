// React Imports
import { useState, useEffect, useMemo } from 'react'

// MUI Imports
import Button from '@mui/material/Button'
import Drawer from '@mui/material/Drawer'
import Divider from '@mui/material/Divider'
import Typography from '@mui/material/Typography'
import FormControl from '@mui/material/FormControl'
import SearchIcon from '@mui/icons-material/Search'
import ClearIcon from '@mui/icons-material/Clear'
import { TextField, InputAdornment, Autocomplete, IconButton, Chip, Popover, Tooltip } from '@mui/material'
import { alpha } from '@mui/material/styles'
import Box from '@mui/material/Box'

// Third-party imports
import classnames from 'classnames'

// Types Imports
import type { SidebarLeftProps, ServicioTerreno } from '@/types/apps/calendarTypes'
import { SIN_ASIGNAR_LABORATORISTA, SIN_ASIGNAR_LABORATORISTA_ID } from '@/types/apps/calendarTypes'

// Component Imports

import PickersRange from './RangeCalendar'

// Slice Imports
import { filterCalendarLabel, selectedEvent } from '@/redux-store/slices/calendar'
import { SECTORES_COMERCIALES } from '@/constants/sectoresComerciales'
import { REGIONES_CHILE } from '@/data/clientData'

// Imports para permisos - NUEVO
import { usePermissions } from '@/hooks/usePermissions'
import { permisos } from '@/permisos/permisos'


// Interfaces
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

// Normaliza un RUT para comparación (sin puntos, guiones ni espacios)
const normalizarRut = (rut?: string | null) => (rut || '').replace(/[.\-\s]/g, '').toUpperCase()

// Mapa comuna -> región a partir del listado oficial
const REGIONES_MAP = REGIONES_CHILE as Record<string, { comunas: string[] }>

const COMUNA_A_REGION: Record<string, string> = Object.entries(REGIONES_MAP).reduce(
  (acc, [region, { comunas }]) => {
    comunas.forEach(comuna => {
      if (!acc[comuna]) acc[comuna] = region
    })

    return acc
  },
  {} as Record<string, string>
)

const TODAS_LAS_COMUNAS = Object.keys(COMUNA_A_REGION).sort((a, b) => a.localeCompare(b, 'es'))

interface Laboratorista {
  id: string
  name: string
  email: string
}

interface SectorComercial {
  id: string
  nombre: string
}

interface SelectedFilterChipsProps<T> {
  items: T[]
  getKey: (item: T) => string | number
  getLabel: (item: T) => string
  getTooltip?: (item: T) => string
  onRemove: (item: T) => void
  maxVisible?: number
}

function SelectedFilterChips<T>({
  items,
  getKey,
  getLabel,
  getTooltip,
  onRemove,
  maxVisible = 2
}: SelectedFilterChipsProps<T>) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)

  const visibleItems = items.slice(0, maxVisible)
  const hiddenItems = items.slice(maxVisible)

  useEffect(() => {
    if (hiddenItems.length === 0 && anchorEl) {
      setAnchorEl(null)
    }
  }, [hiddenItems.length, anchorEl])

  if (items.length === 0) return null

  const chipSx = (theme: any) => ({
    maxWidth: '100%',
    height: 26,
    borderRadius: '6px',
    fontSize: '0.75rem',
    fontWeight: 500,
    backgroundColor: alpha(theme.palette.primary.main, 0.1),
    color: theme.palette.primary.main,
    border: `1px solid ${alpha(theme.palette.primary.main, 0.25)}`,
    '& .MuiChip-label': {
      pl: 2,
      pr: 1,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap'
    },
    '& .MuiChip-deleteIcon': {
      color: theme.palette.primary.main,
      fontSize: '0.95rem',
      ml: 0.75,
      mr: 1,
      '&:hover': {
        color: theme.palette.primary.dark
      }
    }
  })

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
      {visibleItems.map(item => {
        const label = getLabel(item)
        const tooltip = getTooltip ? getTooltip(item) : label

        return (
          <Tooltip key={getKey(item)} title={tooltip} arrow enterDelay={400}>
            <Chip
              size='small'
              label={label}
              onDelete={() => onRemove(item)}
              deleteIcon={<ClearIcon />}
              sx={chipSx}
            />
          </Tooltip>
        )
      })}

      {hiddenItems.length > 0 && (
        <>
          <Tooltip title={`Ver ${hiddenItems.length} más`} arrow enterDelay={300}>
            <Chip
              size='small'
              label={`+${hiddenItems.length}`}
              onClick={e => setAnchorEl(e.currentTarget)}
              sx={theme => ({
                height: 26,
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                backgroundColor: alpha(theme.palette.primary.main, 0.16),
                color: theme.palette.primary.main,
                border: `1px solid ${alpha(theme.palette.primary.main, 0.35)}`,
                '& .MuiChip-label': { px: 1.25 },
                '&:hover': {
                  backgroundColor: alpha(theme.palette.primary.main, 0.24)
                }
              })}
            />
          </Tooltip>

          <Popover
            open={Boolean(anchorEl)}
            anchorEl={anchorEl}
            onClose={() => setAnchorEl(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            PaperProps={{
              sx: {
                p: 1.5,
                mt: 0.5,
                maxWidth: 280,
                maxHeight: 240,
                overflowY: 'auto'
              }
            }}
          >
            <Typography variant='caption' color='textSecondary' sx={{ display: 'block', mb: 1, fontWeight: 600 }}>
              {hiddenItems.length} seleccionado{hiddenItems.length !== 1 ? 's' : ''} adicional{hiddenItems.length !== 1 ? 'es' : ''}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {hiddenItems.map(item => {
                const label = getLabel(item)
                const tooltip = getTooltip ? getTooltip(item) : label

                return (
                  <Tooltip key={getKey(item)} title={tooltip} arrow enterDelay={400}>
                    <Chip
                      size='small'
                      label={label}
                      onDelete={() => onRemove(item)}
                      deleteIcon={<ClearIcon />}
                      sx={chipSx}
                    />
                  </Tooltip>
                )
              })}
            </Box>
          </Popover>
        </>
      )}
    </Box>
  )
}

const SidebarLeft = (props: SidebarLeftProps) => {
  // Props
  const {
    mdAbove,
    leftSidebarOpen,
    calendarStore,
    calendarApi,
    dispatch,
    handleLeftSidebarToggle,
    handleAddEventSidebarToggle,
    onDateSelect,
    onRangeSelect,
    selectedDateRange,
    filters,
    onFilterChange,
    onClearAllFilters
  } = props

    // Hook de permisos
  const { hasPermission } = usePermissions()
  
  // Verificar si el usuario solo tiene permisos de lectura
  const soloLectura =
    hasPermission(permisos.empresa.ver) &&
    !hasPermission(permisos.empresa.crear) &&
    !hasPermission(permisos.empresa.editar) &&
    !hasPermission(permisos.empresa.eliminar)

  // Estado para la lista de clientes y obras
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [laboratoristas, setLaboratoristas] = useState<Laboratorista[]>([])
  const [loadingClientes, setLoadingClientes] = useState(true)
  const [loadingObras, setLoadingObras] = useState(true)
  const [loadingLaboratoristas, setLoadingLaboratoristas] = useState(true)
  const [serviciosTerreno, setServiciosTerreno] = useState<ServicioTerreno[]>([])
  const [loadingServiciosTerreno, setLoadingServiciosTerreno] = useState(true)
  // Distingue si el usuario filtró manualmente por cliente/región (para restringir obras/comunas)
  // vs si se prellenaron automáticamente al elegir obras/comunas
  const [clienteFiltroManual, setClienteFiltroManual] = useState(false)
  const [regionFiltroManual, setRegionFiltroManual] = useState(false)

  // Cargar servicios de terreno (productos del maestro con tipo «Terreno»)
  useEffect(() => {
    const fetchServiciosTerreno = async () => {
      try {
        const response = await fetch('/api/productos?tipo=Terreno&limit=5000')

        if (!response.ok) throw new Error('Error al cargar servicios de terreno')
        const data = await response.json()
        const productos: ServicioTerreno[] = (data.productos || [])
          .filter((p: any) => p?.sku)
          .map((p: any) => ({
            productoId: p.productoId,
            sku: String(p.sku),
            nombre: p.nombre,
            descripcion: p.descripcion,
            area: p.area,
            familia: p.familia
          }))
          .sort((a: ServicioTerreno, b: ServicioTerreno) => a.nombre.localeCompare(b.nombre, 'es'))

        setServiciosTerreno(productos)
      } catch (error) {
        console.error('Error cargando servicios de terreno:', error)
      } finally {
        setLoadingServiciosTerreno(false)
      }
    }

    fetchServiciosTerreno()
  }, [])



  // Cargar clientes al montar el componente
  useEffect(() => {
    const fetchClientes = async () => {
      try {
        const response = await fetch('/api/clientes')

        if (!response.ok) throw new Error('Error al cargar clientes')
        const data = await response.json()

        setClientes(data)
      } catch (error) {
        console.error('Error cargando clientes:', error)
      } finally {
        setLoadingClientes(false)
      }
    }

    fetchClientes()
  }, [])

  // Cargar todas las obras al montar el componente (se filtran por cliente en memoria)
  useEffect(() => {
    const fetchObras = async () => {
      try {
        setLoadingObras(true)

        const response = await fetch('/api/obras')

        if (!response.ok) throw new Error('Error al cargar obras')
        const data = await response.json()

        setObras(Array.isArray(data) ? data : [])
      } catch (error) {
        console.error('Error cargando obras:', error)
      } finally {
        setLoadingObras(false)
      }
    }

    fetchObras()
  }, [])

  // Obras disponibles: si el usuario indicó cliente(s) manualmente, mostrar solo sus obras
  const obrasDisponibles = useMemo(() => {
    if (!clienteFiltroManual || filters.clientes.length === 0) return obras
    const rutsClientes = new Set(filters.clientes.map(c => normalizarRut(c.rut)))

    return obras.filter(obra => rutsClientes.has(normalizarRut(obra.rut)))
  }, [obras, filters.clientes, clienteFiltroManual])

  // Opciones de laboratorista, con "Sin Asignar" al inicio
  const opcionesLaboratoristas = useMemo(() => [SIN_ASIGNAR_LABORATORISTA, ...laboratoristas], [laboratoristas])

  // Cargar laboratoristas al montar el componente
  useEffect(() => {
    const fetchLaboratoristas = async () => {
      try {
        const response = await fetch('/api/users/laboratoristas')

        if (!response.ok) throw new Error('Error al cargar laboratoristas')
        const data = await response.json()

        setLaboratoristas(data)
      } catch (error) {
        console.error('Error cargando laboratoristas:', error)
      } finally {
        setLoadingLaboratoristas(false)
      }
    }

    fetchLaboratoristas()
  }, [])

  // Comunas disponibles: si el usuario indicó región(es) manualmente, mostrar solo sus comunas; si no, todas
  const comunasDisponibles = useMemo(() => {
    if (!regionFiltroManual || filters.regiones.length === 0) return TODAS_LAS_COMUNAS

    return filters.regiones.flatMap(region => REGIONES_MAP[region]?.comunas || [])
  }, [filters.regiones, regionFiltroManual])

  const handleFilterChange = (filterType: string, value: any) => {
    switch (filterType) {
      case 'TipoEvento':
        onFilterChange('TipoEvento', value)
        if (value && value.length > 0) {
          dispatch(filterCalendarLabel(value[0]))
        }
        break
      case 'Cliente': {
        const clientesSeleccionados: Cliente[] = value || []

        if (clientesSeleccionados.length === 0) {
          setClienteFiltroManual(false)
        } else if (clientesSeleccionados.length > filters.clientes.length) {
          setClienteFiltroManual(true)
        }

        onFilterChange('Cliente', clientesSeleccionados)
        if (clientesSeleccionados.length > 0) {
          dispatch(filterCalendarLabel(clientesSeleccionados[0].razonSocial))
        }
        break
      }
      case 'Obra': {
        const obrasSeleccionadas: Obra[] = value || []

        // Derivar los clientes únicos correspondientes a las obras seleccionadas
        const clientesDeObras: Cliente[] = []
        const seenClienteIds = new Set<number>()

        obrasSeleccionadas.forEach(obra => {
          const rutObra = normalizarRut(obra.rut)
          const clienteObra = clientes.find(c => normalizarRut(c.rut) === rutObra)

          if (clienteObra && !seenClienteIds.has(clienteObra.clienteId)) {
            seenClienteIds.add(clienteObra.clienteId)
            clientesDeObras.push(clienteObra)
          }
        })

        // Si el cliente se eligió manualmente, conservar los clientes ya seleccionados y agregar nuevos si aplica;
        // si fue prellenado desde obras, sincronizar directamente con los clientes de las obras activas
        const clientesActualizados = clienteFiltroManual
          ? [
              ...filters.clientes,
              ...clientesDeObras.filter(c => !filters.clientes.some(fc => fc.clienteId === c.clienteId))
            ]
          : clientesDeObras

        onFilterChange('ObraConCliente', { clientes: clientesActualizados, obras: obrasSeleccionadas })
        if (obrasSeleccionadas.length > 0) {
          dispatch(filterCalendarLabel(obrasSeleccionadas[0].nombreObra))
        }
        break
      }
      case 'Laboratorista':
        onFilterChange('Laboratorista', value)
        if (value && value.length > 0) {
          dispatch(filterCalendarLabel(value[0].name))
        }
        break
      case 'SectorComercial':
        onFilterChange('SectorComercial', value)
        if (value && value.length > 0) {
          dispatch(filterCalendarLabel(value[0]))
        }
        break
      case 'Region': {
        const regionesSeleccionadas: string[] = value || []

        if (regionesSeleccionadas.length === 0) {
          setRegionFiltroManual(false)
        } else if (regionesSeleccionadas.length > filters.regiones.length) {
          setRegionFiltroManual(true)
        }

        onFilterChange('Region', regionesSeleccionadas)
        break
      }
      case 'Comuna': {
        const comunasSeleccionadas: string[] = value || []

        // Derivar las regiones únicas correspondientes a las comunas elegidas
        const regionesDeComunas: string[] = []

        comunasSeleccionadas.forEach(comuna => {
          const region = COMUNA_A_REGION[comuna]

          if (region && !regionesDeComunas.includes(region)) regionesDeComunas.push(region)
        })

        const regionesActualizadas = regionFiltroManual
          ? [
              ...filters.regiones,
              ...regionesDeComunas.filter(r => !filters.regiones.includes(r))
            ]
          : regionesDeComunas

        onFilterChange('ComunaConRegion', { regiones: regionesActualizadas, comunas: comunasSeleccionadas })
        if (comunasSeleccionadas.length > 0) {
          dispatch(filterCalendarLabel(comunasSeleccionadas[0]))
        }
        break
      }
      case 'ServicioTerreno':
        onFilterChange('ServicioTerreno', value)
        break
      default:
        break
    }
  }

  const handleSidebarToggleSidebar = () => {
    dispatch(selectedEvent(null))
    handleAddEventSidebarToggle()
  }

  const handleClearAllFilters = () => {
    setClienteFiltroManual(false)
    setRegionFiltroManual(false)
    onClearAllFilters()
    dispatch(filterCalendarLabel(''))
  }

  const totalActiveFilters =
    filters.clientes.length +
    filters.obras.length +
    filters.laboratoristas.length +
    filters.sectoresComerciales.length +
    filters.regiones.length +
    filters.comunas.length +
    filters.tiposEvento.length +
    filters.serviciosTerreno.length

  return (
    <Drawer
      open={leftSidebarOpen}
      onClose={handleLeftSidebarToggle}
      variant={mdAbove ? 'permanent' : 'temporary'}
      ModalProps={{
        disablePortal: mdAbove,
        disableAutoFocus: true,
        disableScrollLock: mdAbove,
        keepMounted: true // Better open performance on mobile.
      }}
      className={classnames('block shrink-0', { static: mdAbove, absolute: !mdAbove })}
      PaperProps={{
        className: classnames('items-start shadow-none rounded rounded-se-none rounded-ee-none', {
          static: mdAbove
        })
      }}
      sx={{
        zIndex: mdAbove ? 3 : 1200,
        '& .MuiDrawer-paper': {
          width: { xs: 280, lg: 245, xl: 280 },
          maxWidth: '85vw',
          zIndex: mdAbove ? 2 : 'drawer',
          boxSizing: 'border-box',
          borderRight: mdAbove ? '1px solid var(--mui-palette-divider)' : 'none'
        },
        '& .MuiBackdrop-root': {
          borderRadius: mdAbove ? 1 : 0
        }
      }}
    >
      {/* Header para cerrar en móvil/tablet */}
      {!mdAbove && (
        <Box
          sx={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 4,
            pt: 3,
            pb: 1
          }}
        >
          <Typography variant='h6'>Filtros y Acciones</Typography>
          <IconButton size='small' onClick={handleLeftSidebarToggle} aria-label='Cerrar filtros'>
            <ClearIcon fontSize='small' />
          </IconButton>
        </Box>
      )}

      {/* Botón Añadir Cita */}
      <div className='is-full p-4 xl:p-5'>
        <Button
          disabled={soloLectura}
          fullWidth
          variant='contained'
          onClick={() => {
            if (!mdAbove) handleLeftSidebarToggle()
            handleSidebarToggleSidebar()
          }}
          startIcon={<i className='ri-add-line' />}
        >
          Añadir Cita
        </Button>
      </div>

      {/* Sección de Rango de Fechas */}
      <div className='flex flex-col px-4 xl:px-5 pb-4 is-full'>
        <PickersRange selectedRange={selectedDateRange} onRangeChange={onRangeSelect} />
      </div>

      <Divider className='is-full' />

      {/* Sección de Filtros */}
      <div className='flex flex-col p-4 xl:p-5 is-full'>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant='h6'>
            Filtros{totalActiveFilters > 0 ? ` (${totalActiveFilters})` : ''}
          </Typography>
          <Button
            disabled={soloLectura}
            variant='outlined'
            size='small'
            startIcon={<ClearIcon />}
            onClick={handleClearAllFilters}
            sx={{ minWidth: 'auto', px: 2 }}
          >
            Limpiar
          </Button>
        </Box>

        {/* Campo Sector Comercial con Autocomplete */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            multiple
            options={SECTORES_COMERCIALES.map(s => s.label)}
            value={filters.sectoresComerciales}
            onChange={(_, newValue) => handleFilterChange('SectorComercial', newValue)}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option => option.toLowerCase().includes(searchTerm))
            }}
            renderTags={() => null}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Sectores comerciales'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
          />
          <SelectedFilterChips
            items={filters.sectoresComerciales}
            getKey={sector => sector}
            getLabel={sector => sector}
            onRemove={sector =>
              handleFilterChange(
                'SectorComercial',
                filters.sectoresComerciales.filter(s => s !== sector)
              )
            }
          />
        </FormControl>

        {/* Campo Laboratorista con Autocomplete */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            multiple
            options={opcionesLaboratoristas}
            getOptionLabel={option => option.name}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            value={filters.laboratoristas}
            onChange={(_, newValue) => handleFilterChange('Laboratorista', newValue)}
            loading={loadingLaboratoristas}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option =>
                (option.name || '').toLowerCase().includes(searchTerm) ||
                (option.email || '').toLowerCase().includes(searchTerm)
              )
            }}
            renderTags={() => null}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Laboratoristas'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
            renderOption={(props, option) => (
              <li {...props} key={option.id}>
                <Box>
                  <Typography
                    variant='body1'
                    sx={option.id === SIN_ASIGNAR_LABORATORISTA_ID ? { fontStyle: 'italic' } : undefined}
                  >
                    {option.name}
                  </Typography>
                  <Typography variant='caption' color='textSecondary'>
                    {option.id === SIN_ASIGNAR_LABORATORISTA_ID ? 'Visitas sin laboratorista asociado' : option.email}
                  </Typography>
                </Box>
              </li>
            )}
          />
          <SelectedFilterChips
            items={filters.laboratoristas}
            getKey={lab => lab.id}
            getLabel={lab => lab.name}
            getTooltip={lab => (lab.email ? `${lab.name} (${lab.email})` : lab.name)}
            onRemove={lab =>
              handleFilterChange(
                'Laboratorista',
                filters.laboratoristas.filter(l => l.id !== lab.id)
              )
            }
          />
        </FormControl>

        {/* Campo Cliente con Autocomplete */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            multiple
            options={clientes}
            getOptionLabel={option => `${option.razonSocial} (${option.rut})`}
            isOptionEqualToValue={(option, value) => option.clienteId === value.clienteId}
            value={filters.clientes}
            onChange={(_, newValue) => handleFilterChange('Cliente', newValue)}
            loading={loadingClientes}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option =>
                (option.razonSocial || '').toLowerCase().includes(searchTerm) ||
                (option.rut || '').toLowerCase().includes(searchTerm) ||
                (option.nombreCliente || '').toLowerCase().includes(searchTerm)
              )
            }}
            renderTags={() => null}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Clientes'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
            renderOption={(props, option) => (
              <li {...props} key={option.clienteId}>
                <Box>
                  <Typography variant='body1'>{option.razonSocial}</Typography>
                  <Typography variant='caption' color='textSecondary'>
                    RUT: {option.rut}
                  </Typography>
                </Box>
              </li>
            )}
          />
          <SelectedFilterChips
            items={filters.clientes}
            getKey={cliente => cliente.clienteId}
            getLabel={cliente => cliente.razonSocial}
            getTooltip={cliente => `${cliente.razonSocial} (${cliente.rut})`}
            onRemove={cliente =>
              handleFilterChange(
                'Cliente',
                filters.clientes.filter(c => c.clienteId !== cliente.clienteId)
              )
            }
          />
        </FormControl>

        {/* Campo Obra con Autocomplete */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            multiple
            options={obrasDisponibles}
            getOptionLabel={option => `${option.numeroObra} - ${option.comuna} - ${option.nombreObra.length > 30 ? option.nombreObra.substring(0, 30) + '...' : option.nombreObra}`}
            isOptionEqualToValue={(option, value) => option.obraId === value.obraId}
            value={filters.obras}
            onChange={(_, newValue) => handleFilterChange('Obra', newValue)}
            loading={loadingObras}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option =>
                (option.nombreObra || '').toLowerCase().includes(searchTerm) ||
                (option.numeroObra || '').toLowerCase().includes(searchTerm) ||
                (option.direccion || '').toLowerCase().includes(searchTerm)
              )
            }}
            renderTags={() => null}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Obras'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
            renderOption={(props, option) => (
              <li {...props} key={option.obraId}>
                <Box>
                  <Typography variant='body1'>
                    {option.numeroObra} - {option.comuna} - {option.nombreObra.length > 30 ? option.nombreObra.substring(0, 30) + '...' : option.nombreObra}
                  </Typography>
                  {(!clienteFiltroManual || filters.clientes.length !== 1) && (option.razonSocial || option.nombreCliente) && (
                    <Typography variant='caption' color='textSecondary'>
                      {option.razonSocial || option.nombreCliente}
                    </Typography>
                  )}
                </Box>
              </li>
            )}
          />
          <SelectedFilterChips
            items={filters.obras}
            getKey={obra => obra.obraId}
            getLabel={obra => `${obra.numeroObra} - ${obra.nombreObra}`}
            getTooltip={obra => `${obra.numeroObra} - ${obra.comuna} - ${obra.nombreObra}`}
            onRemove={obra =>
              handleFilterChange(
                'Obra',
                filters.obras.filter(o => o.obraId !== obra.obraId)
              )
            }
          />
        </FormControl>

        {/* Campo Región con Autocomplete */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            multiple
            options={Object.keys(REGIONES_CHILE)}
            value={filters.regiones}
            onChange={(_, newValue) => handleFilterChange('Region', newValue)}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option => option.toLowerCase().includes(searchTerm))
            }}
            renderTags={() => null}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Regiones'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
          />
          <SelectedFilterChips
            items={filters.regiones}
            getKey={region => region}
            getLabel={region => region}
            onRemove={region =>
              handleFilterChange(
                'Region',
                filters.regiones.filter(r => r !== region)
              )
            }
          />
        </FormControl>

        {/* Campo Comuna con Autocomplete */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            multiple
            options={comunasDisponibles}
            value={filters.comunas}
            onChange={(_, newValue) => handleFilterChange('Comuna', newValue)}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option => option.toLowerCase().includes(searchTerm))
            }}
            renderOption={(props, option) => (
              <li {...props} key={option}>
                <Box>
                  <Typography variant='body1'>{option}</Typography>
                  {filters.regiones.length !== 1 && COMUNA_A_REGION[option] && (
                    <Typography variant='caption' color='textSecondary'>
                      {COMUNA_A_REGION[option]}
                    </Typography>
                  )}
                </Box>
              </li>
            )}
            renderTags={() => null}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Comunas'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
          />
          <SelectedFilterChips
            items={filters.comunas}
            getKey={comuna => comuna}
            getLabel={comuna => comuna}
            getTooltip={comuna => (COMUNA_A_REGION[comuna] ? `${comuna} (${COMUNA_A_REGION[comuna]})` : comuna)}
            onRemove={comuna =>
              handleFilterChange(
                'Comuna',
                filters.comunas.filter(c => c !== comuna)
              )
            }
          />
        </FormControl>

        {/* Campo Tipo de Evento con Autocomplete */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            options={['Evento', 'Recurrente']}
            value={filters.tiposEvento.length > 0 ? filters.tiposEvento[0] : null}
            onChange={(_, newValue) => handleFilterChange('TipoEvento', newValue ? [newValue] : [])}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option => option.toLowerCase().includes(searchTerm))
            }}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Tipo de visita'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
          />
          <SelectedFilterChips
            items={filters.tiposEvento}
            getKey={tipo => tipo}
            getLabel={tipo => tipo}
            onRemove={() => handleFilterChange('TipoEvento', [])}
          />
        </FormControl>

        {/* Campo Servicios de terreno con Autocomplete (productos del maestro tipo «Terreno») */}
        <FormControl fullWidth variant='outlined' sx={{ mb: 2 }}>
          <Autocomplete
            multiple
            options={serviciosTerreno}
            getOptionLabel={option => option.nombre}
            isOptionEqualToValue={(option, value) => option.productoId === value.productoId}
            value={filters.serviciosTerreno}
            onChange={(_, newValue) => handleFilterChange('ServicioTerreno', newValue)}
            loading={loadingServiciosTerreno}
            filterOptions={(options, { inputValue }) => {
              const searchTerm = inputValue.toLowerCase()
              return options.filter(option =>
                option.nombre?.toLowerCase().includes(searchTerm) ||
                option.descripcion?.toLowerCase().includes(searchTerm) ||
                option.sku?.toLowerCase().includes(searchTerm)
              )
            }}
            renderTags={() => null}
            renderInput={params => (
              <TextField
                {...params}
                variant='outlined'
                placeholder='Servicios de terreno'
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon />
                    </InputAdornment>
                  )
                }}
              />
            )}
            renderOption={(props, option) => (
              <li {...props} key={option.productoId}>
                <Box>
                  <Typography variant='body2'>{option.nombre}</Typography>
                  {(option.area || option.familia) && (
                    <Typography variant='caption' color='textSecondary'>
                      {[option.area, 'Terreno', option.familia].filter(Boolean).join(' - ')}
                    </Typography>
                  )}
                </Box>
              </li>
            )}
          />
          <SelectedFilterChips
            items={filters.serviciosTerreno}
            getKey={servicio => servicio.productoId}
            getLabel={servicio => servicio.nombre}
            getTooltip={servicio =>
              servicio.area ? `${servicio.nombre} (${servicio.area})` : servicio.nombre
            }
            onRemove={servicio =>
              handleFilterChange(
                'ServicioTerreno',
                filters.serviciosTerreno.filter(s => s.productoId !== servicio.productoId)
              )
            }
          />
        </FormControl>
      </div>
    </Drawer>
  )
}

export default SidebarLeft