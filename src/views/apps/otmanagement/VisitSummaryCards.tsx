import type { KeyboardEvent } from 'react'

import { alpha } from '@mui/material/styles'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

export type VisitKpiFilter = 'POR_RECEPCIONAR' | 'EN_REVISION' | 'RECIBIDA_PARCIAL' | 'RECIBIDAS' | null

export interface VisitSummaryStats {
  porRecepcionar: number
  enRevision: number
  recibidaParcial: number
  recibidas: number
}

interface VisitSummaryCardsProps {
  stats: VisitSummaryStats
  activeFilter: VisitKpiFilter
  onToggleFilter: (filter: Exclude<VisitKpiFilter, null>) => void
}

interface KpiCardConfig {
  key: string
  testId: string
  label: string
  value: number
  iconClass: string
  filterKey: Exclude<VisitKpiFilter, null>
}

export const isVisitaPorRecepcionar = (estado?: string | null): boolean =>
  estado === 'COMPLETADA' || estado === 'SUSPENDIDA_TERRENO'

export const isVisitaEnRevision = (estado?: string | null): boolean => estado === 'EN_REVISION'

export const isVisitaRecibidaParcial = (estado?: string | null): boolean => estado === 'RECIBIDA_PARCIAL'

export const isVisitaRecibida = (estado?: string | null): boolean => estado === 'RECIBIDA_OK' || estado === 'CODIFICADA'

export const matchesVisitKpiFilter = (estado: string | null | undefined, filter: Exclude<VisitKpiFilter, null>): boolean => {
  switch (filter) {
    case 'POR_RECEPCIONAR':
      return isVisitaPorRecepcionar(estado)
    case 'EN_REVISION':
      return isVisitaEnRevision(estado)
    case 'RECIBIDA_PARCIAL':
      return isVisitaRecibidaParcial(estado)
    case 'RECIBIDAS':
      return isVisitaRecibida(estado)
    default:
      return true
  }
}

export const calculateVisitSummaryStats = (visits: Array<{ estado?: string | null }>): VisitSummaryStats => {
  let porRecepcionar = 0
  let enRevision = 0
  let recibidaParcial = 0
  let recibidas = 0

  visits.forEach(visit => {
    if (isVisitaPorRecepcionar(visit.estado)) porRecepcionar++
    if (isVisitaEnRevision(visit.estado)) enRevision++
    if (isVisitaRecibidaParcial(visit.estado)) recibidaParcial++
    if (isVisitaRecibida(visit.estado)) recibidas++
  })

  return {
    porRecepcionar,
    enRevision,
    recibidaParcial,
    recibidas
  }
}

const VisitSummaryCards = ({ stats, activeFilter, onToggleFilter }: VisitSummaryCardsProps) => {
  const cards: KpiCardConfig[] = [
    {
      key: 'por-recepcionar',
      testId: 'visitas-kpi-por-recepcionar',
      label: 'Por recepcionar',
      value: stats.porRecepcionar,
      iconClass: 'ri-task-line',
      filterKey: 'POR_RECEPCIONAR'
    },
    {
      key: 'en-revision',
      testId: 'visitas-kpi-en-revision',
      label: 'En revisión',
      value: stats.enRevision,
      iconClass: 'ri-error-warning-line',
      filterKey: 'EN_REVISION'
    },
    {
      key: 'recibida-parcial',
      testId: 'visitas-kpi-recibida-parcial',
      label: 'Recibida parcial',
      value: stats.recibidaParcial,
      iconClass: 'ri-layout-2-line',
      filterKey: 'RECIBIDA_PARCIAL'
    },
    {
      key: 'recibidas',
      testId: 'visitas-kpi-recibidas',
      label: 'Recibidas',
      value: stats.recibidas,
      iconClass: 'ri-check-line',
      filterKey: 'RECIBIDAS'
    }
  ]

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, minmax(0, 1fr))',
          lg: 'repeat(4, minmax(0, 1fr))'
        },
        gap: { xs: 1.5, lg: 1.25, xl: 1.5 }
      }}
    >
      {cards.map(card => {
        const isActive = activeFilter === card.filterKey
        const handleActivate = () => {
          onToggleFilter(card.filterKey)
        }
        const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onToggleFilter(card.filterKey)
          }
        }

        return (
          <Box
            key={card.key}
            data-testid={card.testId}
            role='button'
            tabIndex={0}
            aria-pressed={isActive}
            onClick={handleActivate}
            onKeyDown={handleKeyDown}
            sx={theme => ({
              bgcolor: isActive ? alpha(theme.palette.primary.main, 0.06) : theme.palette.background.paper,
              border: '1px solid',
              borderColor: isActive ? theme.palette.primary.main : theme.palette.divider,
              boxShadow: isActive ? `0 0 0 1px ${theme.palette.primary.main}` : 'none',
              borderRadius: '10px',
              px: { xs: 2, lg: 1.5, xl: 2 },
              py: 1.35,
              display: 'flex',
              alignItems: 'center',
              gap: { xs: 1.5, lg: 1.25, xl: 1.5 },
              minWidth: 0,
              transition: 'all 0.15s ease',
              cursor: 'pointer',
              userSelect: 'none',
              outline: 'none',
              '&:hover': {
                borderColor: alpha(theme.palette.primary.main, 0.5),
                bgcolor: isActive ? alpha(theme.palette.primary.main, 0.08) : alpha(theme.palette.primary.main, 0.02)
              },
              '&:focus-visible': {
                borderColor: theme.palette.primary.main,
                boxShadow: `0 0 0 2px ${alpha(theme.palette.primary.main, 0.25)}`
              }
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
                  fontSize: { xs: '0.78rem', lg: '0.74rem', xl: '0.78rem' },
                  color: 'text.secondary',
                  lineHeight: 1.25
                }}
              >
                {card.label}
              </Typography>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

export default VisitSummaryCards
