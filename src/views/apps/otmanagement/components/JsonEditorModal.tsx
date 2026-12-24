'use client'

import { useState, useEffect, useMemo } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Alert,
  CircularProgress,
  TextField,
  IconButton,
  Snackbar,
  Divider,
  Chip
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import CloseIcon from '@mui/icons-material/Close'
import JsonView from 'react18-json-view'
import { detectModifiedJsonFields, extractOtEditAudit } from '@/lib/ot-edit-audit'
import type { OtEditAuditMetadata } from '@/lib/ot-edit-audit'
import { formatDateForBackend, parseDateFromBackend } from '@/utils/dateUtils'

interface JsonEditorModalProps {
  open: boolean
  onClose: () => void
  ot: {
    id: string
    numeroCorrelativo?: number | null
    createdAt?: Date | string | null
    jsonOT?: any
    tipoOT?: {
      codigo?: string | null
      descripcion?: string | null
    }
    agenda?: {
      cliente?: {
        nombreCliente?: string | null
      }
      obra?: {
        numeroObra?: string | null
        nombreObra?: string | null
      }
    }
  }
  onSave?: () => void
}

const pad2 = (n: number) => String(n).padStart(2, '0')

const splitDateAndTimeInputs = (dateValue?: Date | string | null): { fecha: string; hora: string } => {
  if (!dateValue) return { fecha: '', hora: '' }
  const dateString = dateValue instanceof Date ? dateValue.toISOString() : dateValue
  const date = parseDateFromBackend(dateString)
  if (Number.isNaN(date.getTime())) return { fecha: '', hora: '' }
  return {
    fecha: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    hora: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  }
}

const combineDateAndTimeToIso = (fecha: string, hora: string): string | null => {
  if (!fecha) return null
  const [year, month, day] = fecha.split('-').map(Number)
  const [hours = 0, minutes = 0] = (hora || '00:00').split(':').map(Number)
  if (!year || !month || !day) return null
  const localDate = new Date(year, month - 1, day, hours, minutes, 0, 0)
  if (Number.isNaN(localDate.getTime())) return null
  return formatDateForBackend(localDate)
}

const formatAuditDateTime = (dateValue?: Date | string | null): string => {
  if (!dateValue) return '-'
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue)
  if (Number.isNaN(date.getTime())) return '-'
  return `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

const formatOriginalGeneration = (dateValue?: Date | string | null): string => {
  if (!dateValue) return '-'
  const dateString = dateValue instanceof Date ? dateValue.toISOString() : dateValue
  const date = parseDateFromBackend(dateString)
  if (Number.isNaN(date.getTime())) return '-'
  return `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()} · ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const JsonEditorModal = ({ open, onClose, ot, onSave }: JsonEditorModalProps) => {
  const [jsonData, setJsonData] = useState<any>({})
  const [initialJsonData, setInitialJsonData] = useState<any>({})
  const [jsonText, setJsonText] = useState<string>('')
  const [fechaGeneracion, setFechaGeneracion] = useState<string>('')
  const [horaGeneracion, setHoraGeneracion] = useState<string>('')
  const [initialFecha, setInitialFecha] = useState<string>('')
  const [initialHora, setInitialHora] = useState<string>('')
  const [observacionesOT, setObservacionesOT] = useState<string>('')
  const [initialObservacionesOT, setInitialObservacionesOT] = useState<string>('')
  const [audit, setAudit] = useState<OtEditAuditMetadata>({ generacionOriginal: '', ediciones: [] })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [editMode, setEditMode] = useState<'visual' | 'text'>('visual')
  const [snackbarOpen, setSnackbarOpen] = useState(false)
  const [snackbarMessage, setSnackbarMessage] = useState('')
  const [generatingPDF, setGeneratingPDF] = useState(false)
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [editDescription, setEditDescription] = useState('')

  const numeroOT = ot?.numeroCorrelativo != null
    ? String(ot.numeroCorrelativo).padStart(6, '0')
    : ot?.tipoOT?.codigo || ot?.id

  const subtitleText = [
    ot?.tipoOT?.codigo,
    ot?.agenda?.cliente?.nombreCliente,
    ot?.agenda?.obra?.numeroObra ? `Obra ${ot.agenda.obra.numeroObra}` : null,
    ot?.agenda?.obra?.nombreObra
  ]
    .filter(Boolean)
    .join(' · ')

  useEffect(() => {
    if (open && ot) {
      setLoading(true)
      setError(null)
      setJsonError(null)
      setConfirmDialogOpen(false)
      setHistoryDialogOpen(false)
      setEditDescription('')
      try {
        const { cleanJson, audit: extractedAudit, observacionesOT: extractedObs } = extractOtEditAudit(ot.jsonOT, ot.createdAt)
        const formattedText = JSON.stringify(cleanJson, null, 2)
        const { fecha, hora } = splitDateAndTimeInputs(ot.createdAt)
        setJsonData(cleanJson)
        setInitialJsonData(JSON.parse(JSON.stringify(cleanJson)))
        setJsonText(formattedText)
        setFechaGeneracion(fecha)
        setHoraGeneracion(hora)
        setInitialFecha(fecha)
        setInitialHora(hora)
        setObservacionesOT(extractedObs)
        setInitialObservacionesOT(extractedObs)
        setAudit(extractedAudit)
      } catch (err) {
        console.error('Error parsing JSON:', err)
        setError('Error al cargar el JSON de la OT')
        setJsonData({})
        setInitialJsonData({})
        setJsonText('{}')
      } finally {
        setLoading(false)
      }
    }
  }, [open, ot])

  const auditedChangedFields = useMemo(() => {
    const fields: string[] = []
    if (fechaGeneracion !== initialFecha) fields.push('Fecha de generación')
    if (horaGeneracion !== initialHora) fields.push('Hora de generación')
    if (!jsonError) {
      fields.push(...detectModifiedJsonFields(initialJsonData, jsonData))
    }
    return fields
  }, [fechaGeneracion, initialFecha, horaGeneracion, initialHora, initialJsonData, jsonData, jsonError])

  const observacionesChanged = observacionesOT !== initialObservacionesOT
  const changedFields = useMemo(
    () => (observacionesChanged ? [...auditedChangedFields, 'Observaciones de la OT'] : auditedChangedFields),
    [auditedChangedFields, observacionesChanged]
  )

  const hasChanges = changedFields.length > 0
  const lastEdit = audit.ediciones.length > 0 ? audit.ediciones[audit.ediciones.length - 1] : null
  const edicionesOrdenadas = useMemo(() => [...audit.ediciones].reverse(), [audit.ediciones])

  const handleJsonChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = event.target.value
    setJsonText(newValue)
    try {
      const parsed = JSON.parse(newValue)
      setJsonData(parsed)
      setJsonError(null)
    } catch {
      setJsonError('JSON inválido')
    }
  }

  const handleSaveObservacionesOnly = async () => {
    if (!ot) return
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(`/api/ot/${ot.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          observacionesOT
        })
      })
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}))
        throw new Error(errBody.error || 'Error al guardar las observaciones')
      }
      const updatedOT = await response.json()
      const { observacionesOT: updatedObs } = extractOtEditAudit(updatedOT.jsonOT, updatedOT.createdAt)
      setObservacionesOT(updatedObs)
      setInitialObservacionesOT(updatedObs)
      onSave?.()
      onClose()
    } catch (err) {
      console.error('Error saving observaciones:', err)
      setError(err instanceof Error ? err.message : 'Error al guardar las observaciones')
    } finally {
      setSaving(false)
    }
  }

  const handleRequestSave = () => {
    if (!hasChanges || !ot || jsonError) return
    if (auditedChangedFields.length === 0 && observacionesChanged) {
      handleSaveObservacionesOnly()
      return
    }
    if (!fechaGeneracion || !horaGeneracion) {
      setError('Debe indicar una fecha y hora de generación válidas')
      return
    }
    setError(null)
    setEditDescription('')
    setConfirmDialogOpen(true)
  }

  const handleConfirmSave = async () => {
    const descripcion = editDescription.trim()
    if (!ot || !descripcion || jsonError) return
    const dateTimeChanged = fechaGeneracion !== initialFecha || horaGeneracion !== initialHora
    const payload: Record<string, any> = {
      jsonOT: jsonData,
      observacionesOT,
      editDescription: descripcion,
      camposModificados: changedFields
    }
    if (dateTimeChanged) {
      const createdAtIso = combineDateAndTimeToIso(fechaGeneracion, horaGeneracion)
      if (!createdAtIso) {
        setError('Fecha u hora de generación inválida')
        return
      }
      payload.createdAt = createdAtIso
    }
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(`/api/ot/${ot.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}))
        throw new Error(errBody.error || 'Error al actualizar la OT')
      }
      const updatedOT = await response.json()
      const { cleanJson, audit: updatedAudit, observacionesOT: updatedObs } = extractOtEditAudit(updatedOT.jsonOT, updatedOT.createdAt)
      const { fecha, hora } = splitDateAndTimeInputs(updatedOT.createdAt)
      setJsonData(cleanJson)
      setInitialJsonData(JSON.parse(JSON.stringify(cleanJson)))
      setJsonText(JSON.stringify(cleanJson, null, 2))
      setFechaGeneracion(fecha)
      setHoraGeneracion(hora)
      setInitialFecha(fecha)
      setInitialHora(hora)
      setObservacionesOT(updatedObs)
      setInitialObservacionesOT(updatedObs)
      setAudit(updatedAudit)
      setConfirmDialogOpen(false)
      setEditDescription('')
      onSave?.()
      onClose()
    } catch (err) {
      console.error('Error saving OT:', err)
      setError(err instanceof Error ? err.message : 'Error al guardar los cambios')
    } finally {
      setSaving(false)
    }
  }

  const handleClose = () => {
    if (hasChanges) {
      const confirmClose = window.confirm('Tienes cambios sin guardar. ¿Estás seguro de que quieres cerrar?')
      if (!confirmClose) return
    }
    onClose()
  }

  const handlePDFClick = async () => {
    if (!ot) return
    setGeneratingPDF(true)
    try {
      const response = await fetch(`/api/ot/${ot.id}/pdf`)
      if (!response.ok) {
        throw new Error('Error al generar el PDF')
      }
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const popup = window.open(url, '_blank', 'noopener,noreferrer')
      if (!popup) {
        const link = document.createElement('a')
        link.href = url
        const tipoCode = ot.tipoOT?.codigo || 'OT'
        link.download = `${tipoCode}_${numeroOT}.pdf`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000)
    } catch (err) {
      console.error('Error al generar PDF:', err)
      setSnackbarMessage('Error al generar el PDF')
      setSnackbarOpen(true)
    } finally {
      setGeneratingPDF(false)
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={handleClose}
        maxWidth='lg'
        fullWidth
        PaperProps={{
          sx: {
            height: '92vh',
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column'
          }
        }}
      >
        <DialogTitle sx={{ px: 3, py: 2 }}>
          <Box display='flex' justifyContent='space-between' alignItems='flex-start' gap={2}>
            <Box>
              <Typography variant='h6' sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                Editar OT {numeroOT} – {ot?.tipoOT?.descripcion || 'Sin descripción'}
              </Typography>
              {subtitleText && (
                <Typography variant='body2' color='text.secondary' sx={{ mt: 0.25 }}>
                  {subtitleText}
                </Typography>
              )}
            </Box>
            <IconButton aria-label='cerrar' onClick={handleClose} size='small'>
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>

        <DialogContent
          dividers
          sx={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            px: 3,
            py: 2,
            overflow: 'hidden'
          }}
        >
          {error && <Alert severity='error'>{error}</Alert>}
          {jsonError && <Alert severity='warning'>{jsonError}</Alert>}

          {/* Barra superior: Fecha/Hora de generación + Última edición + Ediciones registradas */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 2
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
              <Box>
                <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5, fontWeight: 500 }}>
                  Fecha de generación
                </Typography>
                <TextField
                  type='date'
                  size='small'
                  value={fechaGeneracion}
                  onChange={e => setFechaGeneracion(e.target.value)}
                  sx={{ width: 165 }}
                />
              </Box>
              <Box>
                <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5, fontWeight: 500 }}>
                  Hora de generación
                </Typography>
                <TextField
                  type='time'
                  size='small'
                  value={horaGeneracion}
                  onChange={e => setHoraGeneracion(e.target.value)}
                  sx={{ width: 125 }}
                />
              </Box>
              <Divider orientation='vertical' flexItem sx={{ display: { xs: 'none', sm: 'block' }, my: 0.5 }} />
              <Box>
                <Typography variant='caption' color='text.secondary' sx={{ display: 'block', lineHeight: 1.3 }}>
                  Última edición
                </Typography>
                {lastEdit ? (
                  <>
                    <Typography variant='body2' sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                      {lastEdit.usuario}
                    </Typography>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', lineHeight: 1.2 }}>
                      {formatAuditDateTime(lastEdit.fecha)}
                    </Typography>
                  </>
                ) : (
                  <Typography variant='body2' sx={{ fontWeight: 700, lineHeight: 1.5 }}>
                    Sin modificaciones
                  </Typography>
                )}
              </Box>
            </Box>

            <Button
              variant='outlined'
              size='small'
              onClick={() => setHistoryDialogOpen(true)}
              startIcon={<i className='ri-history-line' style={{ fontSize: '1rem' }} />}
              sx={{ textTransform: 'none', fontWeight: 600, gap: 0.75 }}
            >
              Ediciones registradas
              <Box
                component='span'
                sx={theme => ({
                  ml: 0.5,
                  px: 0.9,
                  py: 0.1,
                  borderRadius: '10px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  bgcolor: alpha(theme.palette.primary.main, 0.12),
                  color: theme.palette.primary.main
                })}
              >
                {audit.ediciones.length}
              </Box>
            </Button>
          </Box>

          {/* Contenedor principal del JSON ocupando todo el espacio vertical disponible */}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '8px',
              overflow: 'hidden'
            }}
          >
            <Box
              sx={{
                px: 2,
                py: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: 'action.hover'
              }}
            >
              <Typography variant='subtitle2' sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
                <i className='ri-braces-line' style={{ fontSize: '1.05rem' }} />
                JSON de la OT
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5 }}>
                <Button
                  size='small'
                  variant={editMode === 'visual' ? 'contained' : 'outlined'}
                  onClick={() => setEditMode('visual')}
                  sx={{ textTransform: 'none', minWidth: 70 }}
                >
                  Visual
                </Button>
                <Button
                  size='small'
                  variant={editMode === 'text' ? 'contained' : 'outlined'}
                  onClick={() => setEditMode('text')}
                  sx={{ textTransform: 'none', minWidth: 70 }}
                >
                  Texto
                </Button>
              </Box>
            </Box>

            {loading ? (
              <Box display='flex' justifyContent='center' alignItems='center' flex={1}>
                <CircularProgress />
              </Box>
            ) : editMode === 'visual' ? (
              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  overflow: 'auto',
                  p: 2,
                  backgroundColor: '#fafafa'
                }}
              >
                <JsonView
                  src={jsonData}
                  collapsed={2}
                  editable={true}
                  onEdit={params => {
                    const nextData = JSON.parse(JSON.stringify(params.src))
                    setJsonData(nextData)
                    setJsonText(JSON.stringify(nextData, null, 2))
                    setJsonError(null)
                  }}
                  onAdd={params => {
                    const nextData = JSON.parse(JSON.stringify(params.src))
                    setJsonData(nextData)
                    setJsonText(JSON.stringify(nextData, null, 2))
                    setJsonError(null)
                  }}
                  onDelete={params => {
                    const nextData = JSON.parse(JSON.stringify(params.src))
                    setJsonData(nextData)
                    setJsonText(JSON.stringify(nextData, null, 2))
                    setJsonError(null)
                  }}
                />
              </Box>
            ) : (
              <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', p: 1.5 }}>
                <TextField
                  fullWidth
                  multiline
                  value={jsonText}
                  onChange={handleJsonChange}
                  variant='outlined'
                  placeholder='Ingrese el JSON aquí...'
                  error={!!jsonError}
                  sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    '& .MuiInputBase-root': {
                      flex: 1,
                      alignItems: 'flex-start',
                      height: '100%'
                    },
                    '& .MuiInputBase-input': {
                      fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
                      fontSize: '13.5px',
                      height: '100% !important',
                      overflow: 'auto !important'
                    }
                  }}
                />
              </Box>
            )}
          </Box>
          {/* Observaciones de la OT */}
          <Box sx={{ flexShrink: 0 }}>
            <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5, fontWeight: 500 }}>
              Observaciones de la OT
            </Typography>
            <TextField
              fullWidth
              multiline
              minRows={2}
              maxRows={3}
              size='small'
              value={observacionesOT}
              onChange={e => setObservacionesOT(e.target.value)}
              placeholder='Sin observaciones'
            />
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant='outlined'
              size='small'
              color='primary'
              onClick={handlePDFClick}
              disabled={generatingPDF}
              startIcon={generatingPDF ? <CircularProgress size={16} /> : <i className='ri-file-pdf-line' />}
              sx={{ textTransform: 'none' }}
            >
              {generatingPDF ? 'Generando...' : 'PDF OT'}
            </Button>
            {ot?.tipoOT?.codigo === 'R-12-03' && (
              <Button
                variant='outlined'
                size='small'
                color='primary'
                onClick={() => {}}
                sx={{ textTransform: 'none' }}
              >
                PDF Cliente
              </Button>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant='outlined' color='secondary' onClick={handleClose} sx={{ textTransform: 'none' }}>
              Cancelar
            </Button>
            <Button
              variant='contained'
              onClick={handleRequestSave}
              disabled={!hasChanges || saving || !!jsonError || !fechaGeneracion || !horaGeneracion}
              startIcon={saving ? <CircularProgress size={16} /> : null}
              sx={{ textTransform: 'none' }}
            >
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      {/* Modal: Confirmar edición (descripción obligatoria) */}
      <Dialog
        open={confirmDialogOpen}
        onClose={() => {
          if (!saving) setConfirmDialogOpen(false)
        }}
        maxWidth='sm'
        fullWidth
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box display='flex' justifyContent='space-between' alignItems='flex-start'>
            <Box>
              <Typography variant='h6' sx={{ fontWeight: 700 }}>
                Confirmar edición de OT {numeroOT}
              </Typography>
              <Typography variant='body2' color='text.secondary'>
                {ot?.tipoOT?.descripcion || 'Orden de trabajo'}
              </Typography>
            </Box>
            <IconButton
              aria-label='cerrar'
              size='small'
              disabled={saving}
              onClick={() => setConfirmDialogOpen(false)}
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent dividers>
          {changedFields.length > 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mb: 2 }}>
              {changedFields.map(field => (
                <Chip
                  key={field}
                  label={field}
                  size='small'
                  sx={theme => ({
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    color: theme.palette.primary.main,
                    fontWeight: 600,
                    borderRadius: '6px'
                  })}
                />
              ))}
            </Box>
          )}
          <Typography variant='body2' sx={{ fontWeight: 600, mb: 1 }}>
            Descripción de la modificación <Box component='span' sx={{ color: 'error.main' }}>*</Box>
          </Typography>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            value={editDescription}
            onChange={e => setEditDescription(e.target.value)}
            placeholder='Indica qué corregiste y por qué.'
            disabled={saving}
          />
          <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 1 }}>
            Este texto quedará en el registro interno de edición junto con tu usuario, la fecha y la hora.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            variant='outlined'
            color='secondary'
            onClick={() => setConfirmDialogOpen(false)}
            disabled={saving}
            sx={{ textTransform: 'none' }}
          >
            Volver a editar
          </Button>
          <Button
            variant='contained'
            onClick={handleConfirmSave}
            disabled={saving || !editDescription.trim()}
            startIcon={saving ? <CircularProgress size={16} /> : null}
            sx={{ textTransform: 'none' }}
          >
            {saving ? 'Guardando...' : 'Confirmar y guardar'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal: Ediciones registradas */}
      <Dialog
        open={historyDialogOpen}
        onClose={() => setHistoryDialogOpen(false)}
        maxWidth='sm'
        fullWidth
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box display='flex' justifyContent='space-between' alignItems='flex-start'>
            <Box>
              <Typography variant='h6' sx={{ fontWeight: 700 }}>
                Ediciones registradas
              </Typography>
              <Typography variant='body2' color='text.secondary'>
                OT {numeroOT} · {ot?.tipoOT?.descripcion || 'Orden de trabajo'}
              </Typography>
            </Box>
            <IconButton aria-label='cerrar' size='small' onClick={() => setHistoryDialogOpen(false)}>
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          {edicionesOrdenadas.length === 0 ? (
            <Box sx={{ px: 3, py: 4, textAlign: 'center' }}>
              <Typography variant='body2' color='text.secondary'>
                Sin modificaciones registradas.
              </Typography>
            </Box>
          ) : (
            <Box>
              {edicionesOrdenadas.map((entry, idx) => (
                <Box
                  key={`${entry.numero}-${entry.fecha}`}
                  sx={{
                    px: 3,
                    py: 2,
                    borderBottom: idx < edicionesOrdenadas.length - 1 ? '1px solid' : 'none',
                    borderColor: 'divider'
                  }}
                >
                  <Box display='flex' justifyContent='space-between' alignItems='center' gap={1} mb={0.75}>
                    <Box display='flex' alignItems='center' gap={1}>
                      <Chip
                        size='small'
                        label={`Edición ${entry.numero}`}
                        sx={theme => ({
                          bgcolor: alpha(theme.palette.primary.main, 0.12),
                          color: theme.palette.primary.main,
                          fontWeight: 700,
                          height: 22
                        })}
                      />
                      <Typography variant='body2' sx={{ fontWeight: 700 }}>
                        {entry.usuario}
                      </Typography>
                    </Box>
                    <Typography variant='caption' color='text.secondary'>
                      {formatAuditDateTime(entry.fecha)}
                    </Typography>
                  </Box>
                  <Typography variant='body2' sx={{ color: 'text.primary' }}>
                    {entry.descripcion}
                  </Typography>
                  {entry.camposModificados && entry.camposModificados.length > 0 && (
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 0.5 }}>
                      {entry.camposModificados.join(' · ')}
                    </Typography>
                  )}
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <Box
          sx={{
            px: 3,
            py: 1.5,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            bgcolor: 'action.hover',
            borderTop: '1px solid',
            borderColor: 'divider'
          }}
        >
          <Typography variant='body2' color='text.secondary'>
            Generación original
          </Typography>
          <Typography variant='body2' sx={{ fontWeight: 700 }}>
            {formatOriginalGeneration(audit.generacionOriginal || ot?.createdAt)}
          </Typography>
        </Box>
      </Dialog>

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={4000}
        onClose={() => setSnackbarOpen(false)}
        message={snackbarMessage}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </>
  )
}

export default JsonEditorModal
