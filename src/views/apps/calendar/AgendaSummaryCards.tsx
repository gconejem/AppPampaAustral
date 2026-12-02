import type { KeyboardEvent } from 'react'

import { alpha } from '@mui/material/styles'
import Box from '@mui/material/Box'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'

export type AgendaKpiFilter = 'AGENDADAS' | 'POR_ASIGNAR' | 'SIN_HORARIO' | 'SUSPENDIDAS' | null

export interface AgendaLabResumen {
  id: string
  name: string
  count: number
}

export interface AgendaSummaryStats {
  visitasAgendadas: number
  visitasPorAsignar: number
  sinHorario: number
  suspendidas: number
  labAsignados: number
  visitasPorLabPorDia: number
  laboratoristasDetalle: AgendaLabResumen[]
}

interface AgendaSummaryCardsProps {
  stats: AgendaSummaryStats
  activeFilter: AgendaKpiFilter
  onToggleFilter: (filter: Exclude<AgendaKpiFilter, null>) => void
}

interface KpiCardConfig {
  key: string
  testId: string
  label: string
  value: number
  iconClass: string
  filterKey?: Exclude<AgendaKpiFilter, null>
  subtext?: string
}

const AgendaSummaryCards = ({ stats, activeFilter, onToggleFilter }: AgendaSummaryCardsProps) => {
  const visitasPorLabFormatted = stats.visitasPorLabPorDia.toLocaleString('es-CL', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })
  const cards: KpiCardConfig[] = [
    {
      key: 'agendadas',
      testId: 'agenda-kpi-agendadas',
      label: 'Visitas agendadas',
      value: stats.visitasAgendadas,
      iconClass: 'ri-calendar-check-line',
      filterKey: 'AGENDADAS'
    },
    {
      key: 'por-asignar',
      testId: 'agenda-kpi-por-asignar',
      label: 'Visitas por asignar',
      value: stats.visitasPorAsignar,
      iconClass: 'ri-user-add-line',
      filterKey: 'POR_ASIGNAR'
    },
    {
      key: 'sin-horario',
      testId: 'agenda-kpi-sin-horario',
      label: 'Sin horario',
      value: stats.sinHorario,
      iconClass: 'ri-time-line',
      filterKey: 'SIN_HORARIO'
    },
    {
      key: 'suspendidas',
      testId: 'agenda-kpi-suspendidas',
      label: 'Suspendidas',
      value: stats.suspendidas,
      iconClass: 'ri-calendar-close-line',
      filterKey: 'SUSPENDIDAS'
    },
    {
      key: 'lab-asignados',
      testId: 'agenda-kpi-lab-asignados',
      label: 'Lab. asignados',
      value: stats.labAsignados,
      iconClass: 'ri-group-line',
      subtext: `${visitasPorLabFormatted} visitas/lab./día`
    }
  ]

  const renderLabTooltipContent = () => {
    if (stats.laboratoristasDetalle.length === 0) return ''

    return (
      <Box sx={{ py: 0.25 }}>
        <Typography variant='caption' sx={{ fontWeight: 700, display: 'block', mb: 0.5, color: 'inherit' }}>
          Laboratoristas asignados ({stats.labAsignados})
        </Typography>
        {stats.laboratoristasDetalle.map(lab => (
          <Typography key={lab.id} variant='caption' sx={{ display: 'block', color: 'inherit', lineHeight: 1.4 }}>
            • {lab.name}: {lab.count} visita{lab.count !== 1 ? 's' : ''}
          </Typography>
        ))}
      </Box>
    )
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, 1fr)',
          md: 'repeat(3, 1fr)',
          lg: 'repeat(5, minmax(0, 1fr))'
        },
        gap: { xs: 1.5, lg: 1.25, xl: 1.5 }
      }}
    >
      {cards.map(card => {
        const isInteractive = Boolean(card.filterKey)
        const isActive = Boolean(card.filterKey && activeFilter === card.filterKey)
        const handleActivate = () => {
          if (card.filterKey) {
            onToggleFilter(card.filterKey)
          }
        }
        const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
          if (!card.filterKey) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onToggleFilter(card.filterKey)
          }
        }
        const cardNode = (
          <Box
            key={card.key}
            data-testid={card.testId}
            role={isInteractive ? 'button' : undefined}
            tabIndex={isInteractive ? 0 : undefined}
            aria-pressed={isInteractive ? isActive : undefined}
            onClick={isInteractive ? handleActivate : undefined}
            onKeyDown={isInteractive ? handleKeyDown : undefined}
            sx={theme => ({
              bgcolor: isActive ? alpha(theme.palette.primary.main, 0.06) : theme.palette.background.paper,
              border: '1px solid',
              borderColor: isActive ? theme.palette.primary.main : theme.palette.divider,
              boxShadow: isActive ? `0 0 0 1px ${theme.palette.primary.main}` : 'none',
              borderRadius: '10px',
              px: { xs: 2, lg: 1.35, xl: 1.75 },
              py: 1.35,
              display: 'flex',
              alignItems: 'center',
              gap: { xs: 1.5, lg: 1.15, xl: 1.5 },
              minWidth: 0,
              transition: 'all 0.15s ease',
              cursor: isInteractive ? 'pointer' : 'default',
              userSelect: 'none',
              outline: 'none',
              ...(isInteractive && {
                '&:hover': {
                  borderColor: alpha(theme.palette.primary.main, 0.5),
                  bgcolor: isActive ? alpha(theme.palette.primary.main, 0.08) : alpha(theme.palette.primary.main, 0.02)
                },
                '&:focus-visible': {
                  borderColor: theme.palette.primary.main,
                  boxShadow: `0 0 0 2px ${alpha(theme.palette.primary.main, 0.25)}`
                }
              })
            })}
          >
            <Box
              sx={theme => ({
                width: { xs: 40, lg: 36, xl: 40 },
                height: { xs: 40, lg: 36, xl: 40 },
                minWidth: { xs: 40, lg: 36, xl: 40 },
                borderRadius: '8px',
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                color: theme.palette.primary.main,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              })}
            >
              <i className={card.iconClass} style={{ fontSize: '1.2rem' }} />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                sx={{
                  fontSize: { xs: '1.35rem', lg: '1.25rem', xl: '1.375rem' },
                  fontWeight: 700,
                  lineHeight: 1.15,
                  color: 'text.primary'
                }}
              >
                {card.value}
              </Typography>
              <Typography
                sx={{
                  fontSize: { xs: '0.78rem', lg: '0.71rem', xl: '0.76rem' },
                  color: 'text.secondary',
                  lineHeight: 1.25
                }}
              >
                {card.label}
              </Typography>
              {card.subtext && (
                <Typography
                  sx={{
                    fontSize: { xs: '0.72rem', lg: '0.66rem', xl: '0.71rem' },
                    fontWeight: 600,
                    color: 'primary.main',
                    mt: 0.25,
                    lineHeight: 1.2
                  }}
                >
                  {card.subtext}
                </Typography>
              )}
            </Box>
          </Box>
        )

        if (card.key === 'lab-asignados' && stats.laboratoristasDetalle.length > 0) {
          return (
            <Tooltip key={card.key} title={renderLabTooltipContent()} arrow placement='bottom'>
              {cardNode}
            </Tooltip>
          )
        }

        return cardNode
      })}
    </Box>
  )
}

export default AgendaSummaryCards
