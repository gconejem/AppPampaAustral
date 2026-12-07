import { useEffect, useMemo, useState } from 'react'

import { alpha } from '@mui/material/styles'
import Box from '@mui/material/Box'
import Checkbox from '@mui/material/Checkbox'
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'

import type { EventInput } from '@fullcalendar/core'

import { SECTORES_COMERCIALES } from '@/constants/sectoresComerciales'

export type AgendaListGroupBy = 'fechaHora' | 'sectorComercial' | 'laboratorista'

interface AgendaListViewProps {
  events: EventInput[]
  groupBy: AgendaListGroupBy
  onGroupByChange: (value: AgendaListGroupBy) => void
  selectedEventIds: Set<string>
  soloLectura: boolean
  statusColors: Record<string, string>
  onToggleEventSelection: (eventId: string) => void
  onToggleGroupSelection: (eventIds: string[], selectAllInGroup: boolean) => void
  onViewEvent: (eventId: string) => void
  onAssignLaboratorista: (eventId: string) => void
  onOpenEventMenu: (eventId: string, estado: string, anchorEl: HTMLElement) => void
}

interface AgendaEventGroup {
  key: string
  label: string
  sideLabel?: string
  dotColor?: string
  events: EventInput[]
}

const LAB_DOT_PALETTE = ['#7c4dff', '#1976d2', '#00897b', '#e65100', '#c2185b', '#5e35b1', '#0288d1', '#2e7d32']

const getLabDotColor = (key: string): string => {
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0
  }
  return LAB_DOT_PALETTE[Math.abs(hash) % LAB_DOT_PALETTE.length]
}

const toDate = (value: unknown): Date | null => {
  if (!value) return null
  const parsed = value instanceof Date ? value : new Date(value as string | number)
  return isNaN(parsed.getTime()) ? null : parsed
}

const toLocalDateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const isSinHorario = (event: EventInput): boolean => {
  const start = toDate(event.start)
  if (!start) return true
  return start.getHours() === 0 && start.getMinutes() === 0
}

const compareEventsChronologically = (a: EventInput, b: EventInput): number => {
  const startA = toDate(a.start)
  const startB = toDate(b.start)
  const keyA = startA ? toLocalDateKey(startA) : '9999-99-99'
  const keyB = startB ? toLocalDateKey(startB) : '9999-99-99'
  if (keyA !== keyB) return keyA.localeCompare(keyB)
  const sinHorarioA = isSinHorario(a)
  const sinHorarioB = isSinHorario(b)
  if (sinHorarioA !== sinHorarioB) return sinHorarioA ? 1 : -1
  const timeA = startA ? startA.getTime() : Number.MAX_SAFE_INTEGER
  const timeB = startB ? startB.getTime() : Number.MAX_SAFE_INTEGER
  if (timeA !== timeB) return timeA - timeB
  const endA = toDate(a.end)?.getTime() ?? Number.MAX_SAFE_INTEGER
  const endB = toDate(b.end)?.getTime() ?? Number.MAX_SAFE_INTEGER
  if (endA !== endB) return endA - endB
  return String(a.id ?? '').localeCompare(String(b.id ?? ''))
}

const normalizeSectorComercial = (raw: unknown): string => {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const match = SECTORES_COMERCIALES.find(s => s.value === trimmed || s.label.toLowerCase() === trimmed.toLowerCase())
  return match ? match.label : trimmed
}

const formatCompactDate = (date: Date | null): string => {
  if (!date) return 'Sin fecha'
  const weekday = date.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${weekday}, ${day}-${month}`
}

const formatGroupDateHeader = (date: Date): string => {
  const formatted = date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

const formatTimeRange = (event: EventInput): string => {
  if (isSinHorario(event)) return 'Sin horario'
  const start = toDate(event.start)
  const end = toDate(event.end)
  if (!start) return 'Sin horario'
  const startStr = start.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (!end) return startStr
  const endStr = end.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${startStr} – ${endStr}`
}

const formatStatusForDisplay = (status?: string): string => {
  if (!status) return 'AGENDADA'
  return status.replace(/_/g, ' ')
}

const getAsignadoName = (asignado: any): string => {
  return asignado?.user?.name || asignado?.user?.nombre || asignado?.nombre || asignado?.name || 'Laboratorista'
}

const getAsignadoId = (asignado: any): string => {
  return String(asignado?.user?.id || asignado?.userId || asignado?.id || asignado || '')
}

const getServicioLabel = (servicio: any): string => {
  if (typeof servicio === 'string') return servicio
  return servicio?.servicio || servicio?.nombre || servicio?.tipoServicio || servicio?.descripcion || 'Servicio'
}

const AgendaListView = ({
  events,
  groupBy,
  onGroupByChange,
  selectedEventIds,
  soloLectura,
  statusColors,
  onToggleEventSelection,
  onToggleGroupSelection,
  onViewEvent,
  onAssignLaboratorista,
  onOpenEventMenu
}: AgendaListViewProps) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    setCollapsedGroups(new Set())
  }, [groupBy])

  const toggleGroupCollapsed = (groupKey: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev)
      if (next.has(groupKey)) {
        next.delete(groupKey)
      } else {
        next.add(groupKey)
      }
      return next
    })
  }

  const groups = useMemo<AgendaEventGroup[]>(() => {
    if (events.length === 0) return []
    const map = new Map<string, AgendaEventGroup>()

    if (groupBy === 'fechaHora') {
      events.forEach(event => {
        const start = toDate(event.start)
        const key = start ? toLocalDateKey(start) : 'sin-fecha'
        const existing = map.get(key)
        if (existing) {
          existing.events.push(event)
        } else {
          map.set(key, {
            key,
            label: start ? formatGroupDateHeader(start) : 'Sin fecha',
            sideLabel: start ? String(start.getFullYear()) : undefined,
            events: [event]
          })
        }
      })
      return Array.from(map.values())
        .sort((a, b) => {
          if (a.key === 'sin-fecha') return 1
          if (b.key === 'sin-fecha') return -1
          return a.key.localeCompare(b.key)
        })
        .map(group => ({ ...group, events: [...group.events].sort(compareEventsChronologically) }))
    }

    if (groupBy === 'sectorComercial') {
      const sectorOrder = new Map<string, number>(SECTORES_COMERCIALES.map((s, idx) => [s.label, idx]))
      events.forEach(event => {
        const label = normalizeSectorComercial(event.extendedProps?.sectorComercial) || 'Sin sector comercial'
        const existing = map.get(label)
        if (existing) {
          existing.events.push(event)
        } else {
          map.set(label, { key: label, label, events: [event] })
        }
      })
      return Array.from(map.values())
        .sort((a, b) => {
          if (a.label === 'Sin sector comercial') return 1
          if (b.label === 'Sin sector comercial') return -1
          const idxA = sectorOrder.get(a.label)
          const idxB = sectorOrder.get(b.label)
          if (idxA !== undefined && idxB !== undefined) return idxA - idxB
          if (idxA !== undefined) return -1
          if (idxB !== undefined) return 1
          return a.label.localeCompare(b.label, 'es')
        })
        .map(group => ({ ...group, events: [...group.events].sort(compareEventsChronologically) }))
    }

    events.forEach(event => {
      const asignados: any[] = event.extendedProps?.asignados || []
      if (asignados.length === 0) {
        const existing = map.get('sin-asignar')
        if (existing) {
          existing.events.push(event)
        } else {
          map.set('sin-asignar', { key: 'sin-asignar', label: 'Sin asignar', events: [event] })
        }
        return
      }
      const seenKeys = new Set<string>()
      asignados.forEach(asignado => {
        const label = getAsignadoName(asignado)
        const id = getAsignadoId(asignado)
        const key = id || label
        if (seenKeys.has(key)) return
        seenKeys.add(key)
        const existing = map.get(key)
        if (existing) {
          existing.events.push(event)
        } else {
          map.set(key, {
            key,
            label,
            dotColor: getLabDotColor(key),
            events: [event]
          })
        }
      })
    })

    return Array.from(map.values())
      .sort((a, b) => {
        if (a.key === 'sin-asignar') return 1
        if (b.key === 'sin-asignar') return -1
        return a.label.localeCompare(b.label, 'es')
      })
      .map(group => ({ ...group, events: [...group.events].sort(compareEventsChronologically) }))
  }, [events, groupBy])

  return (
    <Box sx={{ width: '100%', mt: 1 }}>
      {/* Barra de agrupación y conteo total */}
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
            Agrupar por:
          </Typography>
          <Select
            size='small'
            value={groupBy}
            data-testid='agenda-list-group-by'
            inputProps={{ 'aria-label': 'Agrupar visitas por' }}
            onChange={e => onGroupByChange(e.target.value as AgendaListGroupBy)}
            sx={{
              minWidth: 175,
              fontSize: '0.8125rem',
              '& .MuiSelect-select': {
                py: 0.75,
                px: 1.5
              }
            }}
          >
            <MenuItem value='fechaHora'>Fecha / hora</MenuItem>
            <MenuItem value='sectorComercial'>Sector Comercial</MenuItem>
            <MenuItem value='laboratorista'>Laboratorista</MenuItem>
          </Select>
        </Box>
        <Typography
          variant='body2'
          color='text.secondary'
          data-testid='agenda-list-total-count'
          sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}
        >
          {events.length} {events.length === 1 ? 'visita' : 'visitas'}
        </Typography>
      </Box>
      {/* Tabla agrupada */}
      <Box
        sx={theme => ({
          border: `1px solid ${theme.palette.divider}`,
          borderRadius: '8px',
          maxHeight: 560,
          overflowX: 'hidden',
          overflowY: 'auto',
          backgroundColor: theme.palette.background.paper,
          containerType: 'inline-size',
          containerName: 'agenda-list',
          '& .agenda-list-header-grid, & .agenda-list-row-grid': {
            display: 'grid',
            gridTemplateColumns: '112px minmax(160px, 1.85fr) minmax(115px, 0.9fr) minmax(135px, 1.15fr) 108px 90px',
            columnGap: '10px',
            alignItems: 'center',
            width: '100%',
            boxSizing: 'border-box'
          },
          '& .agenda-list-row-grid': {
            gridTemplateAreas: '"date client lab services status actions"',
            rowGap: '2px'
          },
          '& .agenda-list-date-col': { gridArea: 'date' },
          '& .agenda-list-client-col': { gridArea: 'client' },
          '& .agenda-list-lab-col': { gridArea: 'lab' },
          '& .agenda-list-services-col': { gridArea: 'services' },
          '& .agenda-list-status-col': { gridArea: 'status' },
          '& .agenda-list-actions-col': { gridArea: 'actions' },
          '@container agenda-list (max-width: 839px)': {
            '& .agenda-list-header-grid': {
              gridTemplateColumns: '108px minmax(120px, 1.6fr) minmax(90px, 0.8fr) minmax(105px, 1.05fr) 92px 82px',
              columnGap: '8px',
              padding: '5px 8px'
            },
            '& .agenda-list-row': {
              padding: '5px 8px'
            },
            '& .agenda-list-row-grid': {
              gridTemplateColumns: '108px minmax(120px, 1.6fr) minmax(90px, 0.8fr) minmax(105px, 1.05fr) 92px 82px',
              columnGap: '8px'
            }
          },
          '@container agenda-list (max-width: 659px)': {
            '& .agenda-list-header': {
              display: 'none'
            },
            '& .agenda-list-row': {
              padding: '7px 8px'
            },
            '& .agenda-list-row-grid': {
              gridTemplateColumns: 'minmax(128px, 150px) minmax(0, 1fr) auto',
              gridTemplateAreas: '"date status actions" "client client client" "lab services services"',
              rowGap: '4px',
              columnGap: '8px'
            },
            '& .agenda-list-client-col, & .agenda-list-lab-col': {
              paddingLeft: '28px',
              boxSizing: 'border-box'
            },
            '& .agenda-list-status-col': {
              justifyContent: 'flex-end'
            }
          },
          '@container agenda-list (max-width: 419px)': {
            '& .agenda-list-row-grid': {
              gridTemplateColumns: 'minmax(0, 1fr) auto',
              gridTemplateAreas: '"date actions" "client client" "lab status" "services services"',
              rowGap: '4px',
              columnGap: '6px'
            },
            '& .agenda-list-services-col': {
              paddingLeft: '28px',
              boxSizing: 'border-box'
            }
          },
          '@media (max-width: 600px)': {
            '& .agenda-list-header': {
              display: 'none'
            },
            '& .agenda-list-row': {
              padding: '7px 8px'
            },
            '& .agenda-list-row-grid': {
              gridTemplateColumns: 'minmax(128px, 150px) minmax(0, 1fr) auto',
              gridTemplateAreas: '"date status actions" "client client client" "lab services services"',
              rowGap: '4px',
              columnGap: '8px'
            },
            '& .agenda-list-client-col, & .agenda-list-lab-col': {
              paddingLeft: '28px',
              boxSizing: 'border-box'
            },
            '& .agenda-list-status-col': {
              justifyContent: 'flex-end'
            }
          }
        })}
      >
        {events.length === 0 ? (
          <Box sx={{ py: 5, px: 2, textAlign: 'center' }}>
            <Typography variant='body2' color='text.secondary'>
              No hay eventos para mostrar
            </Typography>
          </Box>
        ) : (
          <>
            {/* Encabezado de columnas */}
            <Box
              className='agenda-list-header'
              sx={theme => ({
                position: 'sticky',
                top: 0,
                zIndex: 4,
                backgroundColor: theme.palette.background.paper,
                backgroundImage: `linear-gradient(${theme.palette.action.hover}, ${theme.palette.action.hover})`,
                borderBottom: `1px solid ${theme.palette.divider}`
              })}
            >
              <Box className='agenda-list-header-grid' sx={{ padding: '6px 10px' }}>
                <Typography
                  sx={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                    letterSpacing: '0.02em',
                    paddingLeft: '28px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Fecha / Hora
                </Typography>
                <Typography
                  sx={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                    letterSpacing: '0.02em',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Obra / Cliente
                </Typography>
                <Typography
                  sx={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                    letterSpacing: '0.02em',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Laboratorista
                </Typography>
                <Typography
                  sx={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                    letterSpacing: '0.02em',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Servicios
                </Typography>
                <Typography
                  sx={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                    letterSpacing: '0.02em',
                    textAlign: 'center',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Estado
                </Typography>
                <Typography
                  sx={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                    letterSpacing: '0.02em',
                    textAlign: 'right',
                    paddingRight: '6px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Acciones
                </Typography>
              </Box>
            </Box>
            {/* Grupos y filas */}
            {groups.map(group => {
              const groupEventIds = Array.from(new Set(group.events.map(e => String(e.id))))
              const selectedInGroupCount = groupEventIds.filter(id => selectedEventIds.has(id)).length
              const allInGroupSelected = groupEventIds.length > 0 && selectedInGroupCount === groupEventIds.length
              const someInGroupSelected = selectedInGroupCount > 0 && !allInGroupSelected
              const isCollapsed = collapsedGroups.has(group.key)

              return (
                <Box key={group.key}>
                  {/* Cabecera de grupo */}
                  <Box
                    data-testid='agenda-list-group-header'
                    onClick={() => toggleGroupCollapsed(group.key)}
                    sx={theme => ({
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      px: '10px',
                      py: '6px',
                      cursor: 'pointer',
                      userSelect: 'none',
                      backgroundColor: alpha(theme.palette.text.primary, 0.035),
                      borderBottom: `1px solid ${theme.palette.divider}`,
                      transition: 'background-color 0.12s ease',
                      '&:hover': {
                        backgroundColor: alpha(theme.palette.text.primary, 0.06)
                      }
                    })}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                      <Checkbox
                        size='small'
                        disabled={soloLectura}
                        checked={allInGroupSelected}
                        indeterminate={someInGroupSelected}
                        onClick={e => e.stopPropagation()}
                        onChange={() => onToggleGroupSelection(groupEventIds, !allInGroupSelected)}
                        inputProps={{ 'aria-label': `Seleccionar visitas de ${group.label}` }}
                        sx={{ p: 0, width: 20, height: 20 }}
                      />
                      <IconButton
                        size='small'
                        data-testid='agenda-list-group-toggle'
                        aria-expanded={!isCollapsed}
                        aria-label={isCollapsed ? `Expandir grupo ${group.label}` : `Contraer grupo ${group.label}`}
                        onClick={e => {
                          e.stopPropagation()
                          toggleGroupCollapsed(group.key)
                        }}
                        sx={{ width: 22, height: 22, p: 0, color: 'text.secondary' }}
                      >
                        <i
                          className='ri-arrow-down-s-line'
                          style={{
                            fontSize: '1.1rem',
                            transform: isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
                            transition: 'transform 0.15s ease'
                          }}
                        />
                      </IconButton>
                      {group.dotColor && (
                        <Box
                          component='span'
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: group.dotColor,
                            flexShrink: 0
                          }}
                        />
                      )}
                      <Typography
                        variant='body2'
                        sx={{
                          fontWeight: 600,
                          color: 'text.primary',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {group.label}
                      </Typography>
                      <Typography variant='caption' color='text.secondary' sx={{ whiteSpace: 'nowrap' }}>
                        {group.events.length} {group.events.length === 1 ? 'visita' : 'visitas'}
                      </Typography>
                    </Box>
                    {group.sideLabel && (
                      <Typography variant='caption' color='text.secondary' sx={{ fontWeight: 500, flexShrink: 0 }}>
                        {group.sideLabel}
                      </Typography>
                    )}
                  </Box>
                  {/* Filas de eventos */}
                  <Collapse in={!isCollapsed} unmountOnExit>
                    {group.events.map(event => {
                    const eventId = String(event.id)
                    const isSelected = selectedEventIds.has(eventId)
                    const start = toDate(event.start)
                    const sinHorario = isSinHorario(event)
                    const timeRange = formatTimeRange(event)
                    const estado = event.extendedProps?.estado || 'AGENDADA'
                    const canAssign = estado === 'CREADA' || estado === 'AGENDADA'
                    const statusColor = statusColors[estado] || statusColors.AGENDADA || '#4CAF50'
                    const cliente = event.extendedProps?.cliente?.nombreCliente || 'Sin Cliente'
                    const comuna = event.extendedProps?.comuna || 'Sin comuna'
                    const numeroObra = event.extendedProps?.obra?.numeroObra || ''
                    const obra =
                      event.extendedProps?.obra?.nombreObra || event.extendedProps?.direccion || 'Sin ubicación'
                    const clienteText = `${numeroObra ? `${numeroObra} - ` : ''}${comuna} - ${cliente}`
                    const asignados: any[] = event.extendedProps?.asignados || []
                    const servicios: any[] = event.extendedProps?.servicios || []
                    const todosLosServicios = servicios.map(getServicioLabel)

                    return (
                      <Box
                        key={`${group.key}-${eventId}`}
                        data-testid='agenda-list-row'
                        data-event-id={eventId}
                        className='agenda-list-row'
                        sx={theme => ({
                          padding: '6px 10px',
                          borderBottom: `1px solid ${theme.palette.divider}`,
                          transition: 'background-color 0.12s ease',
                          '&:hover': {
                            backgroundColor: theme.palette.action.hover
                          }
                        })}
                      >
                        <Box className='agenda-list-row-grid'>
                          {/* Col 1: Checkbox + Fecha / Hora */}
                          <Box
                            className='agenda-list-date-col'
                            sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}
                          >
                            <Checkbox
                              size='small'
                              disabled={soloLectura}
                              checked={isSelected}
                              onChange={() => onToggleEventSelection(eventId)}
                              inputProps={{ 'aria-label': `Seleccionar visita ${clienteText}` }}
                              sx={{ p: 0, width: 20, height: 20, flexShrink: 0 }}
                            />
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
                              <Typography
                                sx={{
                                  fontSize: '0.75rem',
                                  lineHeight: 1.2,
                                  color: 'text.secondary',
                                  fontWeight: 500,
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {formatCompactDate(start)}
                              </Typography>
                              <Typography
                                sx={{
                                  fontSize: '0.78rem',
                                  lineHeight: 1.25,
                                  color: sinHorario ? 'primary.main' : 'text.primary',
                                  fontWeight: 500,
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {timeRange}
                              </Typography>
                            </Box>
                          </Box>
                          {/* Col 2: Obra / Cliente */}
                          <Box
                            className='agenda-list-client-col'
                            sx={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0, overflow: 'hidden' }}
                          >
                            <Tooltip title={clienteText} placement='top-start' arrow enterDelay={350}>
                              <Typography
                                sx={{
                                  fontSize: '0.8125rem',
                                  lineHeight: 1.3,
                                  color: 'text.primary',
                                  fontWeight: 500,
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis'
                                }}
                              >
                                {clienteText}
                              </Typography>
                            </Tooltip>
                            <Tooltip title={obra} placement='top-start' arrow enterDelay={350}>
                              <Typography
                                sx={{
                                  fontSize: '0.75rem',
                                  lineHeight: 1.25,
                                  color: 'text.secondary',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis'
                                }}
                              >
                                {obra}
                              </Typography>
                            </Tooltip>
                          </Box>
                          {/* Col 3: Laboratorista */}
                          <Box
                            className='agenda-list-lab-col'
                            sx={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}
                          >
                            {asignados.length > 0 ? (
                              <>
                                <Box
                                  component='span'
                                  sx={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: '50%',
                                    flexShrink: 0,
                                    backgroundColor: getLabDotColor(
                                      getAsignadoId(asignados[0]) || getAsignadoName(asignados[0])
                                    )
                                  }}
                                />
                                <Tooltip
                                  title={getAsignadoName(asignados[0])}
                                  placement='top-start'
                                  arrow
                                  enterDelay={350}
                                >
                                  <Typography
                                    sx={{
                                      fontSize: '0.78rem',
                                      lineHeight: 1.3,
                                      color: 'text.primary',
                                      fontWeight: 500,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      minWidth: 0,
                                      flex: '0 1 auto'
                                    }}
                                  >
                                    {getAsignadoName(asignados[0])}
                                  </Typography>
                                </Tooltip>
                                {asignados.length > 1 && (
                                  <Tooltip
                                    arrow
                                    placement='top'
                                    title={
                                      <Box sx={{ py: 0.25, color: 'inherit' }}>
                                        <Typography
                                          variant='caption'
                                          color='inherit'
                                          sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}
                                        >
                                          Laboratoristas asignados:
                                        </Typography>
                                        {asignados.map((a, idx) => (
                                          <Typography key={idx} variant='caption' color='inherit' sx={{ display: 'block' }}>
                                            • {getAsignadoName(a)}
                                          </Typography>
                                        ))}
                                      </Box>
                                    }
                                  >
                                    <Box
                                      component='span'
                                      sx={{
                                        fontSize: '0.68rem',
                                        lineHeight: 1.1,
                                        fontWeight: 600,
                                        color: 'text.secondary',
                                        backgroundColor: 'action.selected',
                                        borderRadius: '10px',
                                        padding: '1px 5px',
                                        flexShrink: 0,
                                        cursor: 'help'
                                      }}
                                    >
                                      +{asignados.length - 1}
                                    </Box>
                                  </Tooltip>
                                )}
                              </>
                            ) : canAssign && !soloLectura ? (
                              <Typography
                                component='button'
                                type='button'
                                onClick={() => onAssignLaboratorista(eventId)}
                                sx={{
                                  background: 'none',
                                  border: 'none',
                                  p: 0,
                                  cursor: 'pointer',
                                  fontSize: '0.75rem',
                                  lineHeight: 1.3,
                                  color: 'primary.main',
                                  fontWeight: 500,
                                  whiteSpace: 'nowrap',
                                  textAlign: 'left',
                                  '&:hover': { textDecoration: 'underline' }
                                }}
                              >
                                Sin asignar
                              </Typography>
                            ) : (
                              <Typography
                                sx={{
                                  fontSize: '0.75rem',
                                  lineHeight: 1.3,
                                  color: 'text.disabled',
                                  fontStyle: 'italic',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                Sin asignar
                              </Typography>
                            )}
                          </Box>
                          {/* Col 4: Servicios */}
                          <Box
                            className='agenda-list-services-col'
                            sx={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '1px',
                              minWidth: 0,
                              overflow: 'hidden',
                              alignItems: 'flex-start',
                              justifyContent: 'center'
                            }}
                          >
                            {todosLosServicios.length > 0 ? (
                              <Tooltip
                                arrow
                                placement='top-start'
                                title={
                                  <Box sx={{ py: 0.25, color: 'inherit' }}>
                                    <Typography
                                      variant='caption'
                                      color='inherit'
                                      sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}
                                    >
                                      Servicios de la visita:
                                    </Typography>
                                    {todosLosServicios.map((serv, idx) => (
                                      <Typography key={idx} variant='caption' color='inherit' sx={{ display: 'block' }}>
                                        • {serv}
                                      </Typography>
                                    ))}
                                  </Box>
                                }
                              >
                                <Box sx={{ width: '100%', minWidth: 0, cursor: 'help' }}>
                                  <Typography
                                    sx={{
                                      fontSize: '0.75rem',
                                      lineHeight: 1.25,
                                      color: 'primary.main',
                                      fontWeight: 500,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      width: '100%'
                                    }}
                                  >
                                    {todosLosServicios[0]}
                                  </Typography>
                                  {todosLosServicios.length === 2 && (
                                    <Typography
                                      sx={{
                                        fontSize: '0.75rem',
                                        lineHeight: 1.25,
                                        color: 'primary.main',
                                        fontWeight: 500,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        width: '100%'
                                      }}
                                    >
                                      {todosLosServicios[1]}
                                    </Typography>
                                  )}
                                  {todosLosServicios.length > 2 && (
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '4px', width: '100%', minWidth: 0 }}>
                                      <Typography
                                        sx={{
                                          fontSize: '0.75rem',
                                          lineHeight: 1.25,
                                          color: 'primary.main',
                                          fontWeight: 500,
                                          whiteSpace: 'nowrap',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          flex: '1 1 auto'
                                        }}
                                      >
                                        {todosLosServicios[1]}
                                      </Typography>
                                      <Box
                                        component='span'
                                        sx={{
                                          fontSize: '0.68rem',
                                          lineHeight: 1.1,
                                          fontWeight: 600,
                                          color: 'text.secondary',
                                          backgroundColor: 'action.selected',
                                          borderRadius: '10px',
                                          padding: '1px 5px',
                                          flexShrink: 0
                                        }}
                                      >
                                        +{todosLosServicios.length - 2}
                                      </Box>
                                    </Box>
                                  )}
                                </Box>
                              </Tooltip>
                            ) : (
                              <Typography
                                sx={{
                                  fontSize: '0.75rem',
                                  lineHeight: 1.25,
                                  color: 'text.disabled',
                                  fontStyle: 'italic',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                Sin servicios
                              </Typography>
                            )}
                          </Box>
                          {/* Col 5: Estado */}
                          <Box
                            className='agenda-list-status-col'
                            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0 }}
                          >
                            <Box
                              component='span'
                              sx={{
                                display: 'inline-block',
                                padding: '3px 9px',
                                borderRadius: '12px',
                                fontSize: '0.6875rem',
                                fontWeight: 600,
                                lineHeight: 1.2,
                                textAlign: 'center',
                                backgroundColor: alpha(statusColor, 0.12),
                                color: statusColor,
                                maxWidth: '100%'
                              }}
                            >
                              {formatStatusForDisplay(estado)}
                            </Box>
                          </Box>
                          {/* Col 6: Acciones */}
                          <Box
                            className='agenda-list-actions-col'
                            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '2px' }}
                          >
                            <Tooltip title='Ver detalle' arrow>
                              <IconButton
                                size='small'
                                aria-label='Ver detalle'
                                onClick={() => onViewEvent(eventId)}
                                sx={{ width: 28, height: 28, color: 'text.secondary' }}
                              >
                                <i className='ri-eye-line' style={{ fontSize: '1.05rem' }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip
                              title={
                                canAssign
                                  ? 'Asignar laboratorista'
                                  : 'Asignar laboratorista solo está habilitado en estado Creada o Agendada'
                              }
                              arrow
                            >
                              <span>
                                <IconButton
                                  size='small'
                                  aria-label='Asignar laboratorista'
                                  disabled={!canAssign || soloLectura}
                                  onClick={() => onAssignLaboratorista(eventId)}
                                  sx={{ width: 28, height: 28, color: 'text.secondary' }}
                                >
                                  <i className='ri-user-star-line' style={{ fontSize: '1.05rem' }} />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title='Más opciones' arrow>
                              <IconButton
                                size='small'
                                aria-label='Más opciones'
                                onClick={e => onOpenEventMenu(eventId, estado, e.currentTarget)}
                                sx={{ width: 28, height: 28, color: 'text.secondary' }}
                              >
                                <i className='ri-more-2-fill' style={{ fontSize: '1.05rem' }} />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </Box>
                      </Box>
                    )
                  })}
                  </Collapse>
                </Box>
              )
            })}
          </>
        )}
      </Box>
    </Box>
  )
}

export default AgendaListView
