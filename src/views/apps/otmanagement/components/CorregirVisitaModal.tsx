'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import Alert from '@mui/material/Alert'
import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Divider from '@mui/material/Divider'
import Grid from '@mui/material/Grid'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { alpha } from '@mui/material/styles'

import {
  hasChargesLinkedToMinutaOrFactura,
  isBlockedCorrectionVisitState
} from '@/lib/visit-reception-rules'
import { normalizarRut } from '@/utils/rut-utils'

interface ClienteOption {
  clienteId: number
  nombreCliente: string
  razonSocial?: string
  rut: string
}

interface ObraOption {
  obraId: number
  numeroObra: string
  nombreObra: string
  rut?: string
  nombreCliente?: string
  comuna?: string
  estadoObra?: string
}

interface CorregirVisitaModalProps {
  open: boolean
  visit: any | null
  soloLectura: boolean
  onClose: () => void
  onCorrected: (updatedAgenda: any, message: string) => void
}

const CorregirVisitaModal = ({
  open,
  visit,
  soloLectura,
  onClose,
  onCorrected
}: CorregirVisitaModalProps) => {
  const [visitDetail, setVisitDetail] = useState<any | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [selectedCliente, setSelectedCliente] = useState<ClienteOption | null>(null)
  const [selectedObra, setSelectedObra] = useState<ObraOption | null>(null)
  const [clienteSearch, setClienteSearch] = useState('')
  const [obraSearch, setObraSearch] = useState('')
  const [clienteQuery, setClienteQuery] = useState('')
  const [obraQuery, setObraQuery] = useState('')
  const [clientes, setClientes] = useState<ClienteOption[]>([])
  const [obras, setObras] = useState<ObraOption[]>([])
  const [loadingClientes, setLoadingClientes] = useState(false)
  const [loadingObras, setLoadingObras] = useState(false)
  const [clienteOpen, setClienteOpen] = useState(false)
  const [obraOpen, setObraOpen] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const activeVisit = visitDetail || visit
  const currentClienteId: number | null = activeVisit?.clienteId ?? activeVisit?.cliente?.clienteId ?? null
  const currentObraId: number | null = activeVisit?.obraId ?? activeVisit?.obra?.obraId ?? null

  // Resetear estado y cargar detalle actualizado de la visita al abrir
  useEffect(() => {
    if (!open || !visit?.id) return
    const controller = new AbortController()
    setVisitDetail(visit)
    setMotivo('')
    setErrorMsg('')
    setSelectedObra(null)
    setObraSearch('')
    setObraQuery('')
    setClienteQuery('')
    setObras([])
    const initialCliente: ClienteOption | null =
      visit.cliente && (visit.cliente.clienteId || visit.clienteId)
        ? {
            clienteId: visit.cliente.clienteId || visit.clienteId,
            nombreCliente: visit.cliente.nombreCliente || visit.cliente.razonSocial || '',
            razonSocial: visit.cliente.razonSocial || '',
            rut: visit.cliente.rut || ''
          }
        : null
    setSelectedCliente(initialCliente)
    setClienteSearch(initialCliente ? initialCliente.nombreCliente : '')

    const loadDetail = async () => {
      try {
        setLoadingDetail(true)
        const res = await fetch(`/api/agenda/${visit.id}`, { signal: controller.signal })
        if (!res.ok) return
        const detail = await res.json()
        if (controller.signal.aborted) return
        setVisitDetail(detail)
        if (detail?.cliente?.clienteId) {
          const clienteActual: ClienteOption = {
            clienteId: detail.cliente.clienteId,
            nombreCliente: detail.cliente.nombreCliente || detail.cliente.razonSocial || '',
            razonSocial: detail.cliente.razonSocial || '',
            rut: detail.cliente.rut || ''
          }
          setSelectedCliente(prev => prev || clienteActual)
          setClienteSearch(prev => prev || clienteActual.nombreCliente)
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Error al cargar detalle de visita:', err)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDetail(false)
        }
      }
    }
    loadDetail()
    return () => controller.abort()
  }, [open, visit])

  // Búsqueda remota ligera de clientes
  useEffect(() => {
    if (!open) return
    const trimmed = clienteQuery.trim()
    if (!clienteOpen && !trimmed) return
    const controller = new AbortController()
    const delayMs = trimmed ? 250 : 0
    const timer = setTimeout(async () => {
      try {
        setLoadingClientes(true)
        const params = new URLSearchParams({ lite: 'true', limit: '30' })
        if (trimmed) params.set('search', trimmed)
        const res = await fetch(`/api/clientes?${params.toString()}`, { signal: controller.signal })
        if (!res.ok) {
          setClientes([])
          return
        }
        const rows = await res.json()
        const normalized: ClienteOption[] = (Array.isArray(rows) ? rows : [])
          .filter((c: any) => c.clienteId && (c.nombreCliente || c.razonSocial))
          .map((c: any) => ({
            clienteId: c.clienteId,
            nombreCliente: c.nombreCliente || c.razonSocial,
            razonSocial: c.razonSocial,
            rut: c.rut || ''
          }))
        setClientes(normalized)
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Error al buscar clientes:', err)
          setClientes([])
        }
      } finally {
        if (!controller.signal.aborted) setLoadingClientes(false)
      }
    }, delayMs)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, clienteOpen, clienteQuery])

  const clientesOptions = useMemo(() => {
    if (selectedCliente && !clientes.some(c => c.clienteId === selectedCliente.clienteId)) {
      return [selectedCliente, ...clientes]
    }
    return clientes
  }, [clientes, selectedCliente])

  // Búsqueda remota ligera de obras (todas las obras sin filtrar por estado)
  useEffect(() => {
    if (!open) return
    const trimmed = obraQuery.trim()
    if (!obraOpen && !selectedCliente && !trimmed) return
    const controller = new AbortController()
    const delayMs = trimmed ? 250 : 0
    const timer = setTimeout(async () => {
      try {
        setLoadingObras(true)
        const params = new URLSearchParams({ lite: 'true', limit: '50' })
        if (selectedCliente) {
          if (selectedCliente.rut) {
            params.set('rut', selectedCliente.rut)
          } else {
            params.set('clienteId', String(selectedCliente.clienteId))
          }
        }
        if (trimmed) params.set('search', trimmed)
        const res = await fetch(`/api/obras?${params.toString()}`, { signal: controller.signal })
        if (!res.ok) {
          setObras([])
          return
        }
        const rows = await res.json()
        const normalized: ObraOption[] = (Array.isArray(rows) ? rows : [])
          .filter((o: any) => o.obraId && (o.numeroObra || o.nombreObra))
          .map((o: any) => ({
            obraId: o.obraId,
            numeroObra: o.numeroObra || 'S/N',
            nombreObra: o.nombreObra || '',
            rut: o.rut || '',
            nombreCliente: o.nombreCliente || o.razonSocial || '',
            comuna: o.comuna || '',
            estadoObra: o.estadoObra || ''
          }))
          .sort((a, b) => (parseInt(b.numeroObra, 10) || 0) - (parseInt(a.numeroObra, 10) || 0))
        setObras(normalized)
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Error al buscar obras:', err)
          setObras([])
        }
      } finally {
        if (!controller.signal.aborted) setLoadingObras(false)
      }
    }, delayMs)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, obraOpen, obraQuery, selectedCliente])

  const obrasOptions = useMemo(() => {
    if (selectedObra && !obras.some(o => o.obraId === selectedObra.obraId)) {
      return [selectedObra, ...obras]
    }
    return obras
  }, [obras, selectedObra])

  const buscarClientePorObra = useCallback(
    async (obra: ObraOption): Promise<ClienteOption | null> => {
      if (!obra.rut) return null
      const rutNorm = normalizarRut(obra.rut)
      const localMatch = clientesOptions.find(c => c.rut && normalizarRut(c.rut) === rutNorm)
      if (localMatch) return localMatch
      try {
        const res = await fetch(`/api/clientes?lite=true&rut=${encodeURIComponent(obra.rut)}&limit=1`)
        if (res.ok) {
          const rows = await res.json()
          if (Array.isArray(rows) && rows.length > 0) {
            const c = rows[0]
            return {
              clienteId: c.clienteId,
              nombreCliente: c.nombreCliente || c.razonSocial,
              razonSocial: c.razonSocial,
              rut: c.rut || ''
            }
          }
        }
      } catch (err) {
        console.error('Error al buscar cliente de la obra:', err)
      }
      return null
    },
    [clientesOptions]
  )

  const handleClienteChange = (_: any, newValue: ClienteOption | null) => {
    setSelectedCliente(newValue)
    setErrorMsg('')
    if (!newValue) {
      setSelectedObra(null)
      setObraSearch('')
      setObraQuery('')
      return
    }
    if (selectedObra) {
      const rutCliente = newValue.rut ? normalizarRut(newValue.rut) : ''
      const rutObra = selectedObra.rut ? normalizarRut(selectedObra.rut) : ''
      if (!rutCliente || !rutObra || rutCliente !== rutObra) {
        setSelectedObra(null)
        setObraSearch('')
        setObraQuery('')
      }
    }
  }

  const handleObraChange = async (_: any, newValue: ObraOption | null) => {
    setSelectedObra(newValue)
    setErrorMsg('')
    if (!newValue) return
    const rutObra = newValue.rut ? normalizarRut(newValue.rut) : ''
    const rutClienteActual = selectedCliente?.rut ? normalizarRut(selectedCliente.rut) : ''
    if (!selectedCliente || (rutObra && rutClienteActual && rutObra !== rutClienteActual)) {
      const clienteEncontrado = await buscarClientePorObra(newValue)
      if (clienteEncontrado) {
        setSelectedCliente(clienteEncontrado)
        setClienteSearch(clienteEncontrado.nombreCliente)
      }
    }
  }

  const isEstadoBloqueado = isBlockedCorrectionVisitState(activeVisit?.estado)
  const cargosEnMinutaOFactura =
    Boolean(activeVisit?.cargosEnMinutaOFactura) || hasChargesLinkedToMinutaOrFactura(activeVisit || {})
  const isBlocked = isEstadoBloqueado || cargosEnMinutaOFactura

  const otsCount = Array.isArray(activeVisit?.ordenesTrabajo) ? activeVisit.ordenesTrabajo.length : 0
  const rcmsCount = useMemo(() => {
    if (!Array.isArray(activeVisit?.ordenesTrabajo)) return 0
    const ids = new Set<number>()
    activeVisit.ordenesTrabajo.forEach((ot: any) => {
      if (Array.isArray(ot.RCM)) {
        ot.RCM.forEach((r: any) => {
          if (r?.id) ids.add(r.id)
        })
      }
    })
    return ids.size
  }, [activeVisit])

  const isSameAssociation = Boolean(
    selectedCliente &&
      selectedObra &&
      selectedCliente.clienteId === currentClienteId &&
      selectedObra.obraId === currentObraId
  )

  const canConfirm = Boolean(
    !soloLectura &&
      !isBlocked &&
      !loadingDetail &&
      !saving &&
      selectedCliente &&
      selectedObra &&
      !isSameAssociation &&
      motivo.trim().length > 0
  )

  const handleSubmit = async () => {
    if (!activeVisit?.id || !selectedCliente || !selectedObra) return
    const motivoTrimmed = motivo.trim()
    if (!motivoTrimmed) {
      setErrorMsg('Debe ingresar el motivo de la corrección')
      return
    }
    if (isSameAssociation) {
      setErrorMsg('Debe seleccionar un cliente u obra diferente a la asociación actual')
      return
    }
    try {
      setSaving(true)
      setErrorMsg('')
      const response = await fetch(`/api/gestionvisita/${activeVisit.id}/corregir-visita`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clienteId: selectedCliente.clienteId,
          obraId: selectedObra.obraId,
          motivo: motivoTrimmed
        })
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(result.error || 'Error al corregir la visita')
      }
      onCorrected(result.visita, result.message || 'Visita corregida correctamente')
      onClose()
    } catch (err) {
      console.error('Error al corregir visita:', err)
      setErrorMsg(err instanceof Error ? err.message : 'Error desconocido al corregir la visita')
    } finally {
      setSaving(false)
    }
  }

  const clienteActualTexto =
    activeVisit?.cliente?.nombreCliente || activeVisit?.cliente?.razonSocial || 'Sin cliente'
  const obraActualTexto = activeVisit?.obra
    ? `${activeVisit.obra.numeroObra || 'S/N'} - ${activeVisit.obra.nombreObra || ''}`.trim()
    : 'Sin obra'

  return (
    <Dialog
      open={open}
      onClose={() => !saving && onClose()}
      maxWidth='sm'
      fullWidth
      PaperProps={{ 'data-testid': 'corregir-visita-dialog' } as any}
    >
      <DialogTitle sx={{ pb: 2, pr: 6 }}>
        <Typography variant='h5' component='span' sx={{ display: 'block', fontWeight: 600 }}>
          Corregir visita
        </Typography>
        {activeVisit?.id && (
          <Typography variant='caption' color='text.secondary' data-testid='corregir-visita-codigo'>
            V-{activeVisit.id}
          </Typography>
        )}
        <IconButton
          aria-label='Cerrar'
          size='small'
          onClick={onClose}
          disabled={saving}
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <i className='ri-close-line' />
        </IconButton>
      </DialogTitle>
      <Divider />
      <DialogContent sx={{ pt: 3 }}>
        {/* Bloque Asociación actual */}
        <Box
          data-testid='corregir-visita-asociacion-actual'
          sx={{
            p: 2.5,
            mb: 3,
            borderRadius: '8px',
            backgroundColor: 'var(--mui-palette-customColors-tableHeaderBg)',
            border: '1px solid',
            borderColor: 'divider'
          }}
        >
          <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 1.5, color: 'text.primary' }}>
            Asociación actual
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                Cliente
              </Typography>
              <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                {clienteActualTexto}
              </Typography>
              {activeVisit?.cliente?.rut && (
                <Typography variant='caption' color='text.secondary'>
                  {activeVisit.cliente.rut}
                </Typography>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                Obra
              </Typography>
              <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                {obraActualTexto}
              </Typography>
              {(activeVisit?.comuna || activeVisit?.obra?.comuna) && (
                <Typography variant='caption' color='text.secondary'>
                  {activeVisit?.comuna || activeVisit?.obra?.comuna}
                </Typography>
              )}
            </Grid>
          </Grid>
        </Box>

        {isBlocked && (
          <Alert severity='error' sx={{ mb: 2.5 }} data-testid='corregir-visita-bloqueo'>
            {isEstadoBloqueado
              ? 'No se permiten correcciones en visitas anuladas o eliminadas.'
              : 'No se puede corregir esta visita porque existen cargos asociados a una minuta o factura.'}
          </Alert>
        )}

        {/* Sección Nueva asociación */}
        <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 2, color: 'text.primary' }}>
          Nueva asociación
        </Typography>

        <Box sx={{ mb: 2.5 }}>
          <Typography
            component='label'
            htmlFor='corregir-visita-cliente'
            variant='body2'
            color='text.secondary'
            sx={{ display: 'block', mb: 0.75 }}
          >
            Cliente *
          </Typography>
          <Autocomplete
            id='corregir-visita-cliente'
            size='small'
            fullWidth
            open={clienteOpen}
            onOpen={() => setClienteOpen(true)}
            onClose={() => setClienteOpen(false)}
            disabled={isBlocked || saving || soloLectura}
            options={clientesOptions}
            value={selectedCliente}
            inputValue={clienteSearch}
            onInputChange={(_, newInputValue, reason) => {
              setClienteSearch(newInputValue)
              if (reason === 'input' || reason === 'clear') {
                setClienteQuery(newInputValue)
              } else if (reason === 'reset') {
                setClienteQuery('')
              }
            }}
            onChange={handleClienteChange}
            loading={loadingClientes}
            filterOptions={x => x}
            isOptionEqualToValue={(option, value) => option.clienteId === value.clienteId}
            getOptionLabel={option => option.nombreCliente || option.razonSocial || ''}
            noOptionsText={loadingClientes ? 'Buscando clientes...' : 'Sin resultados'}
            loadingText='Buscando clientes...'
            renderOption={(props, option) => (
              <li {...props} key={option.clienteId}>
                <Box>
                  <Typography variant='body2' sx={{ fontWeight: 500 }}>
                    {option.nombreCliente}
                  </Typography>
                  {option.rut && (
                    <Typography variant='caption' color='text.secondary'>
                      {option.rut}
                    </Typography>
                  )}
                </Box>
              </li>
            )}
            renderInput={params => (
              <TextField
                {...params}
                placeholder='Buscar cliente por nombre o RUT...'
                inputProps={{
                  ...params.inputProps,
                  'data-testid': 'corregir-visita-cliente-input'
                }}
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingClientes ? <CircularProgress color='inherit' size={16} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  )
                }}
              />
            )}
          />
        </Box>

        <Box sx={{ mb: 2.5 }}>
          <Typography
            component='label'
            htmlFor='corregir-visita-obra'
            variant='body2'
            color='text.secondary'
            sx={{ display: 'block', mb: 0.75 }}
          >
            Obra *
          </Typography>
          <Autocomplete
            id='corregir-visita-obra'
            size='small'
            fullWidth
            open={obraOpen}
            onOpen={() => setObraOpen(true)}
            onClose={() => setObraOpen(false)}
            disabled={isBlocked || saving || soloLectura}
            options={obrasOptions}
            value={selectedObra}
            inputValue={obraSearch}
            onInputChange={(_, newInputValue, reason) => {
              setObraSearch(newInputValue)
              if (reason === 'input' || reason === 'clear') {
                setObraQuery(newInputValue)
              } else if (reason === 'reset') {
                setObraQuery('')
              }
            }}
            onChange={handleObraChange}
            loading={loadingObras}
            filterOptions={x => x}
            isOptionEqualToValue={(option, value) => option.obraId === value.obraId}
            getOptionLabel={option =>
              option.nombreObra ? `${option.numeroObra} - ${option.nombreObra}` : option.numeroObra
            }
            noOptionsText={loadingObras ? 'Buscando obras...' : 'Sin obras encontradas'}
            loadingText='Buscando obras...'
            renderOption={(props, option) => {
              const estadoNormalizado = (option.estadoObra || '').trim()
              const mostrarEstado = estadoNormalizado && estadoNormalizado.toLowerCase() !== 'activa'
              const metaParts = [option.comuna, mostrarEstado ? estadoNormalizado : ''].filter(Boolean)
              return (
                <li {...props} key={option.obraId}>
                  <Box>
                    <Typography variant='body2' sx={{ fontWeight: 500 }}>
                      {option.numeroObra} - {option.nombreObra}
                    </Typography>
                    {metaParts.length > 0 && (
                      <Typography variant='caption' color='text.secondary'>
                        {metaParts.join(' · ')}
                      </Typography>
                    )}
                  </Box>
                </li>
              )
            }}
            renderInput={params => (
              <TextField
                {...params}
                placeholder='Buscar obra por número o nombre...'
                inputProps={{
                  ...params.inputProps,
                  'data-testid': 'corregir-visita-obra-input'
                }}
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingObras ? <CircularProgress color='inherit' size={16} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  )
                }}
              />
            )}
          />
          {isSameAssociation && (
            <Typography variant='caption' color='warning.main' sx={{ display: 'block', mt: 0.75 }}>
              La combinación seleccionada coincide con la asociación actual.
            </Typography>
          )}
        </Box>

        <Box sx={{ mb: 2.5 }}>
          <Typography
            component='label'
            htmlFor='corregir-visita-motivo'
            variant='body2'
            color='text.secondary'
            sx={{ display: 'block', mb: 0.75 }}
          >
            Motivo *
          </Typography>
          <TextField
            id='corregir-visita-motivo'
            fullWidth
            multiline
            minRows={3}
            disabled={isBlocked || saving || soloLectura}
            placeholder='Indique el motivo de la corrección de cliente y obra...'
            value={motivo}
            onChange={e => {
              setMotivo(e.target.value)
              setErrorMsg('')
            }}
            inputProps={{ 'data-testid': 'corregir-visita-motivo', maxLength: 1000 }}
          />
        </Box>

        <Box
          data-testid='corregir-visita-info'
          sx={{
            px: 2,
            py: 1.5,
            borderLeft: '3px solid',
            borderColor: 'primary.main',
            backgroundColor: theme => alpha(theme.palette.primary.main, 0.04),
            borderRadius: 1
          }}
        >
          <Typography variant='body2' color='text.primary'>
            Al confirmar se actualizará el cliente, la obra y la ubicación de la visita (comuna, región y dirección)
            {otsCount > 0 || rcmsCount > 0
              ? `, reflejándose en ${otsCount} OT(s)${rcmsCount > 0 ? ` y actualizando ${rcmsCount} RCM(s) asociado(s)` : ''}.`
              : '.'}{' '}
            El cambio quedará registrado en el historial de modificaciones.
          </Typography>
        </Box>

        {errorMsg && (
          <Alert severity='error' sx={{ mt: 2 }} data-testid='corregir-visita-error'>
            {errorMsg}
          </Alert>
        )}
      </DialogContent>
      <Divider />
      <DialogActions sx={{ pt: 2.5 }}>
        <Button variant='outlined' color='secondary' disabled={saving} onClick={onClose}>
          Cancelar
        </Button>
        <Button
          variant='contained'
          color='primary'
          data-testid='corregir-visita-confirmar'
          onClick={handleSubmit}
          disabled={!canConfirm}
          startIcon={saving ? <CircularProgress size={16} color='inherit' /> : undefined}
        >
          Confirmar corrección
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default CorregirVisitaModal
