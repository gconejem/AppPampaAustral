'use client'

import { useEffect, useMemo, useState } from 'react'

import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import IconButton from '@mui/material/IconButton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import CloseIcon from '@mui/icons-material/Close'

export interface SoilResultRow {
  procedencia: string
  item: string
  fechaDisplay: string
  fechaSort: number
  comunaSector: string
  rcm: string
  proctor: number | null
  humedad: number | null
  densidadMin: number | null
  densidadMax: number | null
}

export interface ObraHeaderFallback {
  numeroObra?: string
  nombreObra?: string
  comuna?: string
  clienteNombre?: string
}

interface ResultadosSueloResponse {
  obra: {
    obraId: number
    numeroObra: string
    nombreObra: string
    comuna: string
    sector: string
    clienteNombre: string
  }
  resultados: SoilResultRow[]
  totalCount: number
  recentCount: number
  cutoffTimestamp: number
  periodLabel: string
}

interface ResultadosSueloObraModalProps {
  open: boolean
  onClose: () => void
  obraId?: number | null
  obraFallback?: ObraHeaderFallback
}

const formatMetricValue = (value?: number | null, preserveDecimalForHumidity = false): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  if (value === 0) return '0'
  const rounded = Math.round(value * 100) / 100
  if (preserveDecimalForHumidity && Number.isInteger(rounded)) {
    return `${rounded}.0`
  }
  return String(rounded)
}

const ResultadosSueloObraModal = ({ open, onClose, obraId, obraFallback }: ResultadosSueloObraModalProps) => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<ResultadosSueloResponse | null>(null)
  const [showAllHistory, setShowAllHistory] = useState(false)

  useEffect(() => {
    if (!open) return
    if (!obraId) {
      setData(null)
      setError('Debe seleccionar una obra para consultar los resultados de suelo.')
      setLoading(false)
      return
    }

    let cancelled = false
    const loadResults = async () => {
      setData(null)
      setLoading(true)
      setError(null)
      setShowAllHistory(false)
      try {
        const response = await fetch(`/api/obras/${obraId}/resultados-suelo`, { cache: 'no-store' })
        const payload = await response.json()
        if (!response.ok) {
          throw new Error(payload?.error || 'No se pudieron cargar los resultados de suelo de la obra.')
        }
        if (cancelled) return
        setData(payload)
        // Si no existen registros en los últimos 12 meses pero sí historial anterior, mostrar el historial automáticamente
        if (payload.recentCount === 0 && payload.totalCount > 0) {
          setShowAllHistory(true)
        }
      } catch (err: any) {
        if (!cancelled) {
          setData(null)
          setError(err?.message || 'Error al cargar los resultados de suelo de la obra.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadResults()
    return () => {
      cancelled = true
    }
  }, [open, obraId])

  const hasOlderHistory = Boolean(data && data.totalCount > data.recentCount)
  const hasRecentRows = Boolean(data && data.recentCount > 0)

  const visibleRows = useMemo(() => {
    if (!data) return []
    if (showAllHistory || !hasRecentRows) return data.resultados
    return data.resultados.filter(row => row.fechaSort >= data.cutoffTimestamp)
  }, [data, showAllHistory, hasRecentRows])

  const numeroObra = data?.obra.numeroObra || obraFallback?.numeroObra || ''
  const comuna = data?.obra.comuna || obraFallback?.comuna || ''
  const nombreObra = data?.obra.nombreObra || obraFallback?.nombreObra || ''
  const clienteNombre = data?.obra.clienteNombre || obraFallback?.clienteNombre || ''

  const obraMetaParts = [numeroObra ? `Obra ${numeroObra}` : '', comuna, nombreObra].filter(Boolean)

  const periodoText = useMemo(() => {
    if (!data) return 'Período: últimos 12 meses'
    if (showAllHistory) {
      return data.periodLabel ? `${data.periodLabel} (historial completo)` : 'Período: historial completo'
    }
    return 'Período: últimos 12 meses'
  }, [data, showAllHistory])

  const countLabel = `${visibleRows.length} ${visibleRows.length === 1 ? 'registro' : 'registros'}`

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth='lg'
      fullWidth
      PaperProps={{
        sx: theme => ({
          borderRadius: '12px',
          overflow: 'hidden',
          backgroundColor: theme.palette.background.paper
        })
      }}
    >
      {/* Encabezado */}
      <Box
        sx={theme => ({
          px: 3,
          py: 2.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 2
        })}
      >
        <Box>
          <Typography variant='h5' sx={{ fontWeight: 700, mb: 0.75, lineHeight: 1.25 }}>
            Resultados de suelo de la obra
          </Typography>
          {obraMetaParts.length > 0 && (
            <Typography variant='body2' color='text.secondary' sx={{ mb: 0.25 }}>
              {obraMetaParts.map((part, idx) => (
                <Box component='span' key={`${part}-${idx}`}>
                  {idx > 0 && ' · '}
                  <Box component='span' sx={{ fontWeight: 600, color: 'text.primary' }}>
                    {part}
                  </Box>
                </Box>
              ))}
            </Typography>
          )}
          {clienteNombre && (
            <Typography variant='body2' color='text.secondary' sx={{ mb: 0.25 }}>
              Cliente:{' '}
              <Box component='span' sx={{ fontWeight: 600, color: 'text.primary' }}>
                {clienteNombre}
              </Box>
            </Typography>
          )}
          <Typography variant='body2' color='text.secondary'>
            {periodoText}
          </Typography>
        </Box>
        <IconButton
          onClick={onClose}
          size='small'
          aria-label='Cerrar'
          sx={theme => ({
            borderRadius: '8px',
            backgroundColor: theme.palette.action.hover,
            '&:hover': {
              backgroundColor: theme.palette.action.selected
            }
          })}
        >
          <CloseIcon fontSize='small' />
        </IconButton>
      </Box>

      {/* Contenido */}
      <DialogContent sx={{ px: 3, py: 2.5 }}>
        {loading ? (
          <Box sx={{ py: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <CircularProgress size={32} />
            <Typography variant='body2' color='text.secondary'>
              Cargando resultados de suelo...
            </Typography>
          </Box>
        ) : error ? (
          <Alert severity='error'>{error}</Alert>
        ) : (
          <>
            <Typography variant='body2' sx={{ fontWeight: 600, mb: 1.5 }}>
              {countLabel}
            </Typography>
            <TableContainer
              sx={theme => ({
                border: `1px solid ${theme.palette.divider}`,
                borderRadius: '8px',
                maxHeight: '52vh',
                backgroundColor: theme.palette.background.paper
              })}
            >
              <Table
                stickyHeader
                size='small'
                sx={theme => ({
                  '& .MuiTableHead-root .MuiTableCell-root': {
                    backgroundColor: theme.palette.mode === 'dark' ? theme.palette.background.default : '#f8f9fb',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: theme.palette.text.secondary,
                    borderBottom: `1px solid ${theme.palette.divider}`,
                    py: 1.5,
                    whiteSpace: 'nowrap'
                  },
                  '& .MuiTableBody-root .MuiTableCell-root': {
                    borderBottom: `1px solid ${theme.palette.divider}`,
                    py: 1.5,
                    fontSize: '0.875rem'
                  },
                  '& .MuiTableBody-root .MuiTableRow-root:last-child .MuiTableCell-root': {
                    borderBottom: 0
                  }
                })}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>Fecha ensayo</TableCell>
                    <TableCell>Procedencia</TableCell>
                    <TableCell>Ítem</TableCell>
                    <TableCell>Comuna / sector</TableCell>
                    <TableCell>RCM</TableCell>
                    <TableCell>PROC</TableCell>
                    <TableCell>HUME</TableCell>
                    <TableCell>D-MIN</TableCell>
                    <TableCell>D-MAX</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                        No se registran resultados de suelo para esta obra.
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleRows.map((row, index) => (
                      <TableRow key={`${row.rcm}-${row.fechaSort}-${index}`} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{row.fechaDisplay}</TableCell>
                        <TableCell>{row.procedencia}</TableCell>
                        <TableCell>{row.item}</TableCell>
                        <TableCell>{row.comunaSector}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{row.rcm}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatMetricValue(row.proctor)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatMetricValue(row.humedad, true)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatMetricValue(row.densidadMin)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatMetricValue(row.densidadMax)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </DialogContent>

      {/* Pie del modal */}
      <DialogActions
        sx={theme => ({
          px: 3,
          py: 2,
          borderTop: `1px solid ${theme.palette.divider}`,
          gap: 1.5
        })}
      >
        <Button
          variant='outlined'
          color='secondary'
          disabled={loading || !hasOlderHistory || !hasRecentRows}
          onClick={() => setShowAllHistory(prev => !prev)}
        >
          {showAllHistory && hasRecentRows ? 'Ver últimos 12 meses' : 'Ver historial completo'}
        </Button>
        <Button variant='contained' color='primary' onClick={onClose}>
          Cerrar
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default ResultadosSueloObraModal
