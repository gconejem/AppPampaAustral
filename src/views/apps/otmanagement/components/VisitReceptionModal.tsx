'use client'

import { useEffect, useMemo, useState } from 'react'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Divider from '@mui/material/Divider'
import FormControl from '@mui/material/FormControl'
import IconButton from '@mui/material/IconButton'
import InputLabel from '@mui/material/InputLabel'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import MenuItem from '@mui/material/MenuItem'
import Popover from '@mui/material/Popover'
import Select from '@mui/material/Select'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'

import { parseDateFromBackend } from '@/utils/dateUtils'
import {
  areChargesEnabledForMinuta,
  hasChargesLinkedToMinutaOrFactura,
  hasVisitComprobante,
  isBlockedCorrectionVisitState,
  isPostReceptionConsultaState,
  resolveVisitReceptionOutcome
} from '@/lib/visit-reception-rules'
import type { VisitModificationLogEntry } from '@/lib/visit-reception-rules'

interface ServicioVisita {
  id?: number
  codigo: string
  servicio: string
  cantidad: number
  observacion?: string
  esSegundaVisita?: boolean
  esServicioAdicional?: boolean
}

interface OrdenTrabajoModal {
  id: string
  clave: string
  numeroCorrelativo?: number | null
  estado: string
  estadoOriginal?: string
  fklbdocver?: string | null
  tipoOT?: {
    id?: number
    codigo?: string
    descripcion?: string
  } | null
}

interface AdditionalServiceDraft {
  key: string
  codigo: string
  servicio: string
  cantidad: number
  observacion: string
  autoPrefilled?: boolean
}

interface ProductoServicioOption {
  id?: number
  sku: string
  nombre: string
  familia?: string
}

interface VisitReceptionModalProps {
  open: boolean
  visit: any | null
  soloLectura: boolean
  canEditPostReception: boolean
  onClose: () => void
  onDownloadPdf: (visit: any) => void
  onOpenChangeStatus: (visit: any) => void
  onSaved: (updatedAgenda: any, message: string) => void
  onRecepcionada: (updatedAgenda: any, message: string) => void
  onOtUpdated: (agendaId: number, updatedOt: OrdenTrabajoModal) => void
  onNotify: (message: string, severity: 'success' | 'error' | 'warning') => void
}

const VISIT_ESTADO_LABELS: Record<string, string> = {
  CREADA: 'Creada',
  ELIMINADA: 'Eliminada',
  AGENDADA: 'Agendada',
  SUSPENDIDA: 'Suspendida',
  SUSPENDIDA_TERRENO: 'Suspendida en terreno',
  COMPLETADA: 'Completada',
  EN_REVISION: 'En revisión',
  RECIBIDA_PARCIAL: 'Recibida parcial',
  RECIBIDA_OK: 'Recibida OK',
  CODIFICADA: 'Codificada',
  ANULADA: 'Anulada'
}

const OT_ESTADO_LABELS: Record<string, string> = {
  AGENDADA: 'Agendada',
  EN_PROCESO: 'En proceso',
  COMPLETADA: 'Completada',
  DISPONIBLE: 'Disponible',
  EN_REVISION: 'En revisión',
  CODIFICADA: 'Codificada',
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

const RECEPCIONABLE_ESTADOS = ['COMPLETADA', 'SUSPENDIDA_TERRENO', 'EN_REVISION', 'RECIBIDA_PARCIAL']

const getStatusChipColor = (estado: string): 'success' | 'warning' | 'error' | 'info' | 'primary' => {
  switch (estado) {
    case 'COMPLETADA':
    case 'RECIBIDA_OK':
    case 'DISPONIBLE':
      return 'success'
    case 'EN_REVISION':
    case 'RECIBIDA_PARCIAL':
    case 'SUSPENDIDA':
    case 'SUSPENDIDA_TERRENO':
    case 'EN_PROCESO':
      return 'warning'
    case 'ANULADA':
    case 'CANCELADA':
    case 'ELIMINADA':
      return 'error'
    case 'AGENDADA':
    case 'CODIFICADA':
      return 'info'
    default:
      return 'primary'
  }
}

const normalizeMovilizacion = (value: unknown): 'si' | 'no' => {
  if (typeof value === 'boolean') return value ? 'si' : 'no'
  const str = String(value ?? '').trim().toLowerCase()
  return str === 'si' || str === 'sí' || str === 'true' || str === '1' ? 'si' : 'no'
}

const formatDateToInput = (dateVal: string | Date | null | undefined): string => {
  if (!dateVal) return ''
  if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
    return dateVal.trim()
  }
  const d = parseDateFromBackend(String(dateVal))
  if (isNaN(d.getTime())) return ''
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const formatIsoToDisplay = (isoDate: string): string => {
  if (!isoDate) return '---'
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}-${parts[1]}-${parts[0]}`
}

const formatOtNumber = (ot: OrdenTrabajoModal): string => {
  if (ot.numeroCorrelativo !== null && ot.numeroCorrelativo !== undefined) {
    return String(ot.numeroCorrelativo).padStart(6, '0')
  }
  return ot.clave || ot.id
}

const formatAuditDate = (isoDate: string): string => {
  if (!isoDate) return '---'
  const d = new Date(isoDate)
  if (isNaN(d.getTime())) return isoDate
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`
}

const VisitReceptionModal = ({
  open,
  visit,
  soloLectura,
  canEditPostReception,
  onClose,
  onDownloadPdf,
  onOpenChangeStatus,
  onSaved,
  onRecepcionada,
  onOtUpdated,
  onNotify
}: VisitReceptionModalProps) => {
  const [loadingDetalle, setLoadingDetalle] = useState(false)
  const [saving, setSaving] = useState(false)
  const [detalle, setDetalle] = useState<any | null>(null)
  const [ots, setOts] = useState<OrdenTrabajoModal[]>([])
  const [serviciosProgramados, setServiciosProgramados] = useState<ServicioVisita[]>([])
  const [serviciosAdicionales, setServiciosAdicionales] = useState<AdditionalServiceDraft[]>([])
  const [serviciosConfirmados, setServiciosConfirmados] = useState(false)
  const [fechaVisitaValidada, setFechaVisitaValidada] = useState('')
  const [horaLlegadaValidada, setHoraLlegadaValidada] = useState('')
  const [horaSalidaValidada, setHoraSalidaValidada] = useState('')
  const [recibidoPor, setRecibidoPor] = useState('')
  const [movilizacion, setMovilizacion] = useState<'si' | 'no'>('no')
  const [kmAdicionales, setKmAdicionales] = useState('0')
  const [observacionesRecepcion, setObservacionesRecepcion] = useState('')
  const [isEditingPostReception, setIsEditingPostReception] = useState(false)
  const [motivoModificacion, setMotivoModificacion] = useState('')
  const [productosServicios, setProductosServicios] = useState<ProductoServicioOption[]>([])
  const [loadingProductos, setLoadingProductos] = useState(false)
  const [addAnchorEl, setAddAnchorEl] = useState<HTMLElement | null>(null)
  const [productoSearch, setProductoSearch] = useState('')
  const [otStatusDialogOpen, setOtStatusDialogOpen] = useState(false)
  const [selectedOtForStatus, setSelectedOtForStatus] = useState<OrdenTrabajoModal | null>(null)
  const [newOtStatus, setNewOtStatus] = useState('')
  const [updatingOtStatus, setUpdatingOtStatus] = useState(false)
  const [openingOtPdfId, setOpeningOtPdfId] = useState<string | null>(null)

  const currentVisit = detalle || visit

  const hydrateFromAgenda = (agendaData: any) => {
    const comp = (agendaData?.comprobanteVisitaJSON as Record<string, any>) || {}
    const acep = (comp.ACEPVISITA as Record<string, any>) || {}
    const fechaVal = formatDateToInput(acep.fecha_visita_validada || comp.ESTFEC || agendaData?.fechaInicio)
    const horaLleg = String(agendaData?.horaLlegada ?? acep.hora_llegada ?? '').trim()
    const horaSal = String(agendaData?.horaSalida ?? acep.hora_salida ?? '').trim()
    const recPor = String(acep.nombre_persona_recibe ?? '').trim()
    const movVal = normalizeMovilizacion(agendaData?.movilizacion ?? acep.movilizacion)
    const kmRaw = agendaData?.kmAdicionales ?? acep.kms_adicionales ?? acep.km_adicionales ?? '0'
    const kmNum = Math.max(0, Number(kmRaw) || 0)
    setFechaVisitaValidada(fechaVal)
    setHoraLlegadaValidada(horaLleg)
    setHoraSalidaValidada(horaSal)
    setRecibidoPor(recPor)
    setMovilizacion(movVal)
    setKmAdicionales(String(kmNum))
    setObservacionesRecepcion(String(agendaData?.observacionComprobante ?? agendaData?.observacionRecibidaOK ?? ''))
    const allServices: ServicioVisita[] = Array.isArray(agendaData?.servicios) ? agendaData.servicios : []
    const programados = allServices.filter(s => !s.esServicioAdicional)
    const adicionalesGuardados = allServices.filter(s => s.esServicioAdicional)
    setServiciosProgramados(programados)
    const yaConfirmados =
      Boolean(comp.serviciosAdicionalesConfirmados) ||
      adicionalesGuardados.length > 0 ||
      isPostReceptionConsultaState(agendaData?.estado) ||
      isBlockedCorrectionVisitState(agendaData?.estado)
    setServiciosConfirmados(yaConfirmados)
    if (adicionalesGuardados.length > 0) {
      setServiciosAdicionales(
        adicionalesGuardados.map((s, idx) => ({
          key: `saved-${s.id ?? idx}-${s.codigo}`,
          codigo: s.codigo,
          servicio: s.servicio,
          cantidad: Number(s.cantidad) || 1,
          observacion: s.observacion || '',
          autoPrefilled: false
        }))
      )
    } else if (!yaConfirmados) {
      const prefilled: AdditionalServiceDraft[] = []
      if (movVal === 'si') {
        prefilled.push({
          key: 'prefill-9003',
          codigo: '9003',
          servicio: 'Movilización',
          cantidad: 1,
          observacion: '',
          autoPrefilled: true
        })
      }
      if (kmNum > 0) {
        prefilled.push({
          key: 'prefill-9004',
          codigo: '9004',
          servicio: 'Kilómetro Adicional',
          cantidad: kmNum,
          observacion: '',
          autoPrefilled: true
        })
      }
      setServiciosAdicionales(prefilled)
    } else {
      setServiciosAdicionales([])
    }
    setOts(Array.isArray(agendaData?.ordenesTrabajo) ? agendaData.ordenesTrabajo : [])
  }

  useEffect(() => {
    if (!open || !visit?.id) return
    let active = true
    setIsEditingPostReception(false)
    setMotivoModificacion('')
    setDetalle(visit)
    hydrateFromAgenda(visit)
    const loadDetail = async () => {
      try {
        setLoadingDetalle(true)
        const res = await fetch(`/api/agenda/${visit.id}`)
        if (!res.ok) throw new Error('Error al cargar los antecedentes de la visita')
        const fullAgenda = await res.json()
        if (!active) return
        setDetalle(fullAgenda)
        hydrateFromAgenda(fullAgenda)
      } catch (error) {
        console.error('Error al cargar detalle de recepción:', error)
      } finally {
        if (active) setLoadingDetalle(false)
      }
    }
    void loadDetail()
    return () => {
      active = false
    }
  }, [open, visit?.id])

  const loadProductosServicios = async () => {
    if (productosServicios.length > 0) return
    try {
      setLoadingProductos(true)
      const res = await fetch('/api/productos?area=Servicios&limit=200')
      if (!res.ok) throw new Error('Error al cargar servicios adicionales')
      const data = await res.json()
      const list = Array.isArray(data?.productos) ? data.productos : []
      setProductosServicios(
        list.map((p: any) => ({
          id: p.id,
          sku: String(p.sku || '').trim(),
          nombre: String(p.nombre || '').trim(),
          familia: p.familia || ''
        }))
      )
    } catch (error) {
      console.error('Error cargando catálogo de servicios:', error)
      onNotify('Error al cargar el catálogo de servicios', 'error')
    } finally {
      setLoadingProductos(false)
    }
  }

  const handleOpenAddService = (anchor: HTMLElement) => {
    setAddAnchorEl(anchor)
    setProductoSearch('')
    void loadProductosServicios()
  }

  const filteredProductos = useMemo(() => {
    const q = productoSearch.trim().toLowerCase()
    if (!q) return productosServicios
    return productosServicios.filter(
      p => p.sku.toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q) || (p.familia || '').toLowerCase().includes(q)
    )
  }, [productosServicios, productoSearch])

  const handleAddProducto = (prod: ProductoServicioOption) => {
    setServiciosAdicionales(prev => {
      const existingIndex = prev.findIndex(item => item.codigo === prod.sku)
      if (existingIndex >= 0) {
        return prev.map((item, idx) => (idx === existingIndex ? { ...item, cantidad: item.cantidad + 1 } : item))
      }
      return [
        ...prev,
        {
          key: `added-${Date.now()}-${prod.sku}`,
          codigo: prod.sku,
          servicio: prod.nombre,
          cantidad: 1,
          observacion: '',
          autoPrefilled: false
        }
      ]
    })
    setAddAnchorEl(null)
  }

  const handleMovilizacionChange = (nextVal: 'si' | 'no') => {
    setMovilizacion(nextVal)
    setServiciosAdicionales(prev => {
      const idx = prev.findIndex(item => item.codigo === '9003')
      if (nextVal === 'si') {
        if (idx >= 0) return prev
        return [
          {
            key: `prefill-9003-${Date.now()}`,
            codigo: '9003',
            servicio: 'Movilización',
            cantidad: 1,
            observacion: '',
            autoPrefilled: true
          },
          ...prev
        ]
      }
      if (idx >= 0 && prev[idx].autoPrefilled) {
        return prev.filter((_, i) => i !== idx)
      }
      return prev
    })
  }

  const handleKmChange = (rawValue: string) => {
    setKmAdicionales(rawValue)
    const num = Math.max(0, Number(rawValue) || 0)
    setServiciosAdicionales(prev => {
      const idx = prev.findIndex(item => item.codigo === '9004')
      if (num > 0) {
        if (idx >= 0) {
          return prev.map((item, i) => (i === idx ? { ...item, cantidad: num } : item))
        }
        return [
          ...prev,
          {
            key: `prefill-9004-${Date.now()}`,
            codigo: '9004',
            servicio: 'Kilómetro Adicional',
            cantidad: num,
            observacion: '',
            autoPrefilled: true
          }
        ]
      }
      if (idx >= 0 && prev[idx].autoPrefilled) {
        return prev.filter((_, i) => i !== idx)
      }
      return prev
    })
  }

  const handleOpenOtPdf = async (ot: OrdenTrabajoModal) => {
    try {
      setOpeningOtPdfId(ot.id)
      const response = await fetch(`/api/ot/${ot.id}/pdf`)
      if (!response.ok) {
        throw new Error(`Error ${response.status} al generar PDF de la OT`)
      }
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const popup = window.open(url, '_blank', 'noopener,noreferrer')
      if (!popup) {
        const link = document.createElement('a')
        link.href = url
        link.download = `${ot.tipoOT?.codigo || 'OT'}_${formatOtNumber(ot)}.pdf`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000)
    } catch (error) {
      console.error('Error al abrir PDF de OT:', error)
      onNotify('Error al generar el PDF de la OT', 'error')
    } finally {
      setOpeningOtPdfId(null)
    }
  }

  const handleOpenOtStatusDialog = (ot: OrdenTrabajoModal) => {
    setSelectedOtForStatus(ot)
    setNewOtStatus(ot.estado)
    setOtStatusDialogOpen(true)
  }

  const handleConfirmOtStatusChange = async () => {
    if (!selectedOtForStatus || !newOtStatus || !currentVisit) return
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
      const updatedOt: OrdenTrabajoModal = {
        ...selectedOtForStatus,
        estado: newOtStatus
      }
      setOts(prev => prev.map(item => (item.id === updatedOt.id ? updatedOt : item)))
      onOtUpdated(currentVisit.id, updatedOt)
      setOtStatusDialogOpen(false)
      setSelectedOtForStatus(null)
      setNewOtStatus('')
      onNotify(`Estado de la OT ${formatOtNumber(updatedOt)} actualizado a ${OT_ESTADO_LABELS[newOtStatus] || newOtStatus}`, 'success')
    } catch (error) {
      console.error('Error actualizando estado OT:', error)
      onNotify('Error al actualizar el estado de la OT', 'error')
    } finally {
      setUpdatingOtStatus(false)
    }
  }

  const persistReceptionFields = async (motivo?: string) => {
    if (!currentVisit?.id) throw new Error('No hay visita seleccionada')
    const response = await fetch(`/api/agenda/${currentVisit.id}/actualizar-campos`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fechaVisitaValidada: fechaVisitaValidada || null,
        horaLlegada: horaLlegadaValidada || null,
        horaSalida: horaSalidaValidada || null,
        nombrePersonaRecibe: recibidoPor,
        movilizacion,
        kmAdicionales: kmAdicionales === '' ? '0' : String(Math.max(0, Number(kmAdicionales) || 0)),
        observacionComprobante: observacionesRecepcion,
        ...(motivo !== undefined && { motivoModificacion: motivo }),
        serviciosAdicionales: serviciosAdicionales.map(item => ({
          codigo: item.codigo,
          servicio: item.servicio,
          cantidad: Math.max(1, Number(item.cantidad) || 1),
          observacion: item.observacion || ''
        }))
      })
    })
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(errorData.message || errorData.error || 'Error al guardar la recepción de visita')
    }
    return response.json()
  }

  const handleSaveOnly = async () => {
    try {
      setSaving(true)
      const updatedAgenda = await persistReceptionFields()
      const mergedAgenda = { ...(detalle || {}), ...updatedAgenda, ordenesTrabajo: ots }
      setDetalle(mergedAgenda)
      hydrateFromAgenda(mergedAgenda)
      setServiciosConfirmados(true)
      onSaved(mergedAgenda, 'Datos de recepción guardados correctamente')
    } catch (error) {
      console.error('Error guardando recepción:', error)
      onNotify(error instanceof Error ? error.message : 'Error al guardar los cambios', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleSavePostReceptionEdit = async () => {
    const trimmedReason = motivoModificacion.trim()
    if (!trimmedReason) {
      onNotify('Debe ingresar el motivo de la modificación', 'warning')
      return
    }
    try {
      setSaving(true)
      const updatedAgenda = await persistReceptionFields(trimmedReason)
      const mergedAgenda = { ...(detalle || {}), ...updatedAgenda, ordenesTrabajo: ots }
      setDetalle(mergedAgenda)
      hydrateFromAgenda(mergedAgenda)
      setIsEditingPostReception(false)
      setMotivoModificacion('')
      onSaved(mergedAgenda, 'Corrección registrada correctamente')
    } catch (error) {
      console.error('Error guardando corrección posterior a recepción:', error)
      onNotify(error instanceof Error ? error.message : 'Error al guardar la corrección', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleCancelPostReceptionEdit = () => {
    setIsEditingPostReception(false)
    setMotivoModificacion('')
    if (detalle) {
      hydrateFromAgenda(detalle)
    }
  }

  const handleRecepcionarVisita = async () => {
    if (!currentVisit?.id) return
    try {
      setSaving(true)
      let updatedAgenda: any = detalle || currentVisit
      if (!isConsultaState) {
        updatedAgenda = await persistReceptionFields()
      }
      const statusRes = await fetch(`/api/gestionvisita/${currentVisit.id}/cambiar-estado`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recepcionAutomatica: true,
          observacionRecibidaOK: observacionesRecepcion.trim() || null
        })
      })
      if (!statusRes.ok) {
        const err = await statusRes.json().catch(() => ({}))
        throw new Error(err.error || 'Error al recepcionar la visita')
      }
      const statusData = await statusRes.json()
      const targetEstado = statusData.estadoResultante || statusData.visita?.estado || 'RECIBIDA_OK'
      const nextOts = Array.isArray(statusData.ordenesTrabajo) ? statusData.ordenesTrabajo : ots
      setOts(nextOts)
      setServiciosConfirmados(true)
      const finalAgenda = {
        ...updatedAgenda,
        ...(statusData.visita || {}),
        estado: targetEstado,
        cargosHabilitadosParaMinuta: areChargesEnabledForMinuta(targetEstado),
        ordenesTrabajo: nextOts
      }
      onRecepcionada(finalAgenda, statusData.message || 'Visita recepcionada correctamente')
      onClose()
    } catch (error) {
      console.error('Error recepcionando visita:', error)
      onNotify(error instanceof Error ? error.message : 'Error al recepcionar la visita', 'error')
    } finally {
      setSaving(false)
    }
  }

  const comp = (currentVisit?.comprobanteVisitaJSON as Record<string, any>) || {}
  const acep = (comp.ACEPVISITA as Record<string, any>) || {}
  const orig = (comp.appTerrenoOriginal as Record<string, any>) || {
    fecha: comp.ESTFEC || null,
    hora_llegada: acep.hora_llegada ?? currentVisit?.horaLlegada ?? null,
    hora_salida: acep.hora_salida ?? currentVisit?.horaSalida ?? null,
    nombre_persona_recibe: acep.nombre_persona_recibe ?? null,
    movilizacion: acep.movilizacion ?? currentVisit?.movilizacion ?? null,
    kms_adicionales: acep.kms_adicionales ?? acep.km_adicionales ?? currentVisit?.kmAdicionales ?? null
  }
  const origFechaDisplay = orig.fecha
    ? formatIsoToDisplay(formatDateToInput(orig.fecha))
    : currentVisit?.fechaInicio
      ? formatIsoToDisplay(formatDateToInput(currentVisit.fechaInicio))
      : '---'
  const origMovDisplay =
    orig.movilizacion !== null && orig.movilizacion !== undefined && orig.movilizacion !== ''
      ? normalizeMovilizacion(orig.movilizacion) === 'si'
        ? 'Sí'
        : 'No'
      : '---'
  const origKmDisplay =
    orig.kms_adicionales !== null && orig.kms_adicionales !== undefined && orig.kms_adicionales !== ''
      ? String(orig.kms_adicionales)
      : '0'

  const fechaHorarioProgramado = useMemo(() => {
    if (!currentVisit?.fechaInicio) return '---'
    const ini = parseDateFromBackend(currentVisit.fechaInicio.toString())
    if (isNaN(ini.getTime())) return '---'
    const fechaStr = `${String(ini.getDate()).padStart(2, '0')}-${String(ini.getMonth() + 1).padStart(2, '0')}-${ini.getFullYear()}`
    const hIni = `${String(ini.getHours()).padStart(2, '0')}:${String(ini.getMinutes()).padStart(2, '0')}`
    const fin = currentVisit.fechaFin ? parseDateFromBackend(currentVisit.fechaFin.toString()) : null
    const hFin =
      fin && !isNaN(fin.getTime())
        ? `${String(fin.getHours()).padStart(2, '0')}:${String(fin.getMinutes()).padStart(2, '0')}`
        : ''
    return hFin ? `${fechaStr} · ${hIni} – ${hFin}` : `${fechaStr} · ${hIni}`
  }, [currentVisit?.fechaInicio, currentVisit?.fechaFin])

  const comunaSector = useMemo(() => {
    const com = currentVisit?.comuna || currentVisit?.obra?.comuna || ''
    const sec = currentVisit?.sector || ''
    if (com && sec) return `${com} / ${sec}`
    return com || sec || '---'
  }, [currentVisit?.comuna, currentVisit?.obra?.comuna, currentVisit?.sector])

  const obraLabel = useMemo(() => {
    const num = currentVisit?.obra?.numeroObra
    const nom = currentVisit?.obra?.nombreObra
    if (num && nom) return `${num} - ${nom}`
    return nom || num || '---'
  }, [currentVisit?.obra?.numeroObra, currentVisit?.obra?.nombreObra])

  const receptionOutcome = useMemo(() => resolveVisitReceptionOutcome(ots), [ots])

  const receptionSummary = useMemo(() => {
    if (ots.length === 0) return 'No hay OTs asociadas a esta visita. Estado resultante: Recibida.'
    const {
      estadoResultante,
      otIdsALiberar,
      enRevisionCount,
      incompletasCount,
      canceladasCount,
      anuladasCount
    } = receptionOutcome
    if (estadoResultante === 'EN_REVISION') {
      return `Estado resultante: En Revisión. Todas las OTs están pendientes de resolución (${enRevisionCount}); no se liberarán OTs.`
    }
    const detalles: string[] = []
    if (otIdsALiberar.length > 0) {
      detalles.push(`${otIdsALiberar.length} completada(s) pasarán a Disponible`)
    }
    if (enRevisionCount > 0) {
      detalles.push(`${enRevisionCount} en revisión mantendrán su estado`)
    }
    if (incompletasCount > 0) {
      detalles.push(`${incompletasCount} incompleta(s) permanecerán bloqueadas`)
    }
    if (canceladasCount > 0) {
      detalles.push(`${canceladasCount} cancelada(s) mantendrán su estado`)
    }
    if (anuladasCount > 0) {
      detalles.push(`${anuladasCount} anulada(s) quedarán anuladas`)
    }
    const estadoLabel =
      estadoResultante === 'RECIBIDA_PARCIAL'
        ? 'Recibida Parcial'
        : estadoResultante === 'SUSPENDIDA_TERRENO'
          ? 'Suspendida en Terreno'
          : 'Recibida'
    return `Estado resultante: ${estadoLabel}. ${detalles.length > 0 ? `${detalles.join('; ')}.` : 'Sin OTs pendientes por liberar.'}`
  }, [ots.length, receptionOutcome])

  const visitEstado = currentVisit?.estado || ''
  const isPostReception = isPostReceptionConsultaState(visitEstado)
  const isVisitAnulada = isBlockedCorrectionVisitState(visitEstado)
  const isConsultaState = isPostReception || isVisitAnulada
  const isReadOnlyForm = isConsultaState && !isEditingPostReception
  const cargosEnMinutaOFactura =
    Boolean(currentVisit?.cargosEnMinutaOFactura) || hasChargesLinkedToMinutaOrFactura(currentVisit)
  const cargosHabilitadosParaMinuta = areChargesEnabledForMinuta(visitEstado)
  const showEditarButton = isPostReception && !isEditingPostReception && canEditPostReception
  const canRecepcionar = RECEPCIONABLE_ESTADOS.includes(visitEstado)
  const hasComprobantePdf = hasVisitComprobante(currentVisit?.comprobanteVisitaJSON)
  const historialModificaciones: VisitModificationLogEntry[] = Array.isArray(comp.historialModificaciones)
    ? comp.historialModificaciones
    : []

  const serviciosAdicionalesSubtitle = useMemo(() => {
    if (isVisitAnulada) return 'Visita anulada · correcciones no permitidas'
    if (isPostReception) {
      if (visitEstado === 'RECIBIDA_PARCIAL') return 'Confirmados · bloqueados para minuta'
      if (cargosEnMinutaOFactura) return 'Confirmados · bloqueados (asociados a minuta o factura)'
      return cargosHabilitadosParaMinuta ? 'Confirmados · habilitados para minuta' : 'Confirmados · bloqueados para minuta'
    }
    return serviciosConfirmados ? 'Confirmados' : 'Pendientes de confirmar'
  }, [isVisitAnulada, isPostReception, visitEstado, cargosEnMinutaOFactura, cargosHabilitadosParaMinuta, serviciosConfirmados])

  const readOnlyBoxSx = {
    minHeight: 36,
    px: 1.5,
    py: 0.85,
    borderRadius: '8px',
    border: '1px solid',
    borderColor: 'divider',
    bgcolor: 'action.hover',
    display: 'flex',
    alignItems: 'center'
  }

  const inputSx = {
    '& .MuiOutlinedInput-root': {
      height: 36,
      borderRadius: '8px',
      fontSize: '0.84rem'
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth='lg'
        fullWidth
        PaperProps={{
          sx: { borderRadius: '12px', maxWidth: 1080 },
          'data-testid': 'visit-reception-modal'
        } as any}
      >
        <DialogTitle sx={{ px: 4, py: 2.5, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box>
            <Typography variant='h6' sx={{ fontWeight: 700, lineHeight: 1.25 }}>
              Recepción de visita
            </Typography>
            {currentVisit && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.75 }}>
                <Typography variant='caption' color='text.secondary' sx={{ fontWeight: 500 }}>
                  V-{currentVisit.id} ·
                </Typography>
                <Chip
                  size='small'
                  variant='tonal'
                  color={getStatusChipColor(visitEstado)}
                  label={VISIT_ESTADO_LABELS[visitEstado] || visitEstado.replace(/_/g, ' ')}
                  sx={{ height: 22, fontSize: '0.72rem', fontWeight: 600 }}
                />
                {isReadOnlyForm && (
                  <Chip
                    size='small'
                    variant='outlined'
                    label='Consulta'
                    data-testid='reception-consulta-badge'
                    sx={{ height: 22, fontSize: '0.7rem', color: 'text.secondary', borderColor: 'divider' }}
                  />
                )}
                {isEditingPostReception && (
                  <Chip
                    size='small'
                    variant='tonal'
                    color='warning'
                    label='Editando corrección'
                    data-testid='reception-editing-badge'
                    sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
                  />
                )}
                {loadingDetalle && <CircularProgress size={14} sx={{ ml: 0.5 }} />}
              </Box>
            )}
          </Box>
          <IconButton
            aria-label='Cerrar'
            size='small'
            onClick={onClose}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '8px',
              width: 32,
              height: 32
            }}
          >
            <i className='ri-close-line' style={{ fontSize: '18px' }} />
          </IconButton>
        </DialogTitle>
        <Divider />

        <DialogContent sx={{ px: 4, py: 3, pt: '20px !important' }}>
          {currentVisit ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {/* (1) Antecedentes de la visita */}
              <Box data-testid='reception-section-antecedentes'>
                <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 1.5, color: 'text.primary' }}>
                  Antecedentes de la visita
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
                    gap: 1.75
                  }}
                >
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Cliente
                    </Typography>
                    <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {currentVisit.cliente?.nombreCliente || '---'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Obra
                    </Typography>
                    <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {obraLabel}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Laboratorista
                    </Typography>
                    <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {currentVisit.asignados?.[0]?.user?.name || 'Sin asignar'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Fecha y horario programado
                    </Typography>
                    <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {fechaHorarioProgramado}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Región
                    </Typography>
                    <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {currentVisit.region || currentVisit.obra?.region || '---'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Sector comercial
                    </Typography>
                    <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {currentVisit.sectorComercial || '---'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Comuna / sector
                    </Typography>
                    <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {comunaSector}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
                      Solicitud de servicio
                    </Typography>
                    <Typography
                      variant='body2'
                      sx={{ fontWeight: 600, color: currentVisit.solicitudId ? 'primary.main' : 'text.secondary' }}
                    >
                      {currentVisit.solicitudId ? `SS-${currentVisit.solicitudId}` : '---'}
                    </Typography>
                  </Box>
                </Box>
              </Box>

              <Divider />

              {/* (2) Cierre de visita · App Terreno */}
              <Box data-testid='reception-section-cierre'>
                <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 1.5, color: 'text.primary' }}>
                  Cierre de visita · App Terreno
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: '1fr',
                      sm: 'repeat(2, 1fr)',
                      md: '1.15fr 0.9fr 0.9fr 1.6fr 0.85fr 0.85fr'
                    },
                    gap: 1.5,
                    alignItems: 'start'
                  }}
                >
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5 }}>
                      Fecha visita validada
                    </Typography>
                    {isReadOnlyForm ? (
                      <Box sx={readOnlyBoxSx}>
                        <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                          {formatIsoToDisplay(fechaVisitaValidada)}
                        </Typography>
                      </Box>
                    ) : (
                      <TextField
                        fullWidth
                        size='small'
                        type='date'
                        disabled={soloLectura}
                        value={fechaVisitaValidada}
                        onChange={e => setFechaVisitaValidada(e.target.value)}
                        inputProps={{ 'aria-label': 'Fecha visita validada' }}
                        sx={inputSx}
                      />
                    )}
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 0.4, fontSize: '0.7rem' }}>
                      Informada: {origFechaDisplay}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5 }}>
                      Hora llegada validada
                    </Typography>
                    {isReadOnlyForm ? (
                      <Box sx={readOnlyBoxSx}>
                        <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                          {horaLlegadaValidada || '---'}
                        </Typography>
                      </Box>
                    ) : (
                      <TextField
                        fullWidth
                        size='small'
                        disabled={soloLectura}
                        value={horaLlegadaValidada}
                        onChange={e => setHoraLlegadaValidada(e.target.value)}
                        placeholder='HH:MM'
                        inputProps={{ 'aria-label': 'Hora llegada validada' }}
                        sx={inputSx}
                      />
                    )}
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 0.4, fontSize: '0.7rem' }}>
                      Informada: {orig.hora_llegada || '---'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5 }}>
                      Hora salida validada
                    </Typography>
                    {isReadOnlyForm ? (
                      <Box sx={readOnlyBoxSx}>
                        <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                          {horaSalidaValidada || '---'}
                        </Typography>
                      </Box>
                    ) : (
                      <TextField
                        fullWidth
                        size='small'
                        disabled={soloLectura}
                        value={horaSalidaValidada}
                        onChange={e => setHoraSalidaValidada(e.target.value)}
                        placeholder='HH:MM'
                        inputProps={{ 'aria-label': 'Hora salida validada' }}
                        sx={inputSx}
                      />
                    )}
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 0.4, fontSize: '0.7rem' }}>
                      Informada: {orig.hora_salida || '---'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5 }}>
                      Recibido por (cliente)
                    </Typography>
                    {isReadOnlyForm ? (
                      <Box sx={readOnlyBoxSx}>
                        <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                          {recibidoPor || '---'}
                        </Typography>
                      </Box>
                    ) : (
                      <TextField
                        fullWidth
                        size='small'
                        disabled={soloLectura}
                        value={recibidoPor}
                        onChange={e => setRecibidoPor(e.target.value)}
                        placeholder='Nombre de quien recibe'
                        inputProps={{ 'aria-label': 'Recibido por (cliente)' }}
                        sx={inputSx}
                      />
                    )}
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 0.4, fontSize: '0.7rem' }}>
                      {orig.nombre_persona_recibe ? 'Informado por App Terreno' : 'Sin informar'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5 }}>
                      Movilización
                    </Typography>
                    {isReadOnlyForm ? (
                      <Box sx={readOnlyBoxSx}>
                        <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                          {movilizacion === 'si' ? 'Sí' : 'No'}
                        </Typography>
                      </Box>
                    ) : (
                      <Select
                        fullWidth
                        size='small'
                        disabled={soloLectura}
                        value={movilizacion}
                        onChange={e => handleMovilizacionChange(e.target.value as 'si' | 'no')}
                        inputProps={{ 'aria-label': 'Movilización' }}
                        sx={{ height: 36, borderRadius: '8px', fontSize: '0.84rem' }}
                      >
                        <MenuItem value='si'>Sí</MenuItem>
                        <MenuItem value='no'>No</MenuItem>
                      </Select>
                    )}
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 0.4, fontSize: '0.7rem' }}>
                      Informada: {origMovDisplay}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 0.5 }}>
                      Km adicionales
                    </Typography>
                    {isReadOnlyForm ? (
                      <Box sx={readOnlyBoxSx}>
                        <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                          {kmAdicionales || '0'}
                        </Typography>
                      </Box>
                    ) : (
                      <TextField
                        fullWidth
                        size='small'
                        type='number'
                        disabled={soloLectura}
                        value={kmAdicionales}
                        onChange={e => handleKmChange(e.target.value)}
                        inputProps={{ min: 0, 'aria-label': 'Km adicionales' }}
                        sx={inputSx}
                      />
                    )}
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 0.4, fontSize: '0.7rem' }}>
                      Informados: {origKmDisplay}
                    </Typography>
                  </Box>
                </Box>
              </Box>

              <Divider />

              {/* (3) Servicios programados y OTs generadas */}
              <Box
                data-testid='reception-section-servicios-ots'
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '1fr 1.15fr' },
                  gap: 2.5,
                  alignItems: 'start'
                }}
              >
                {/* Servicios programados */}
                <Box>
                  <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 1.25, color: 'text.primary' }}>
                    Servicios programados
                  </Typography>
                  <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', overflow: 'hidden' }}>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 72px',
                        px: 2,
                        py: 1,
                        bgcolor: 'var(--mui-palette-customColors-tableHeaderBg)',
                        borderBottom: '1px solid',
                        borderColor: 'divider'
                      }}
                    >
                      <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary' }}>
                        SKU / SERVICIO
                      </Typography>
                      <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary', textAlign: 'right' }}>
                        CANT.
                      </Typography>
                    </Box>
                    {serviciosProgramados.length > 0 ? (
                      serviciosProgramados.map((s, idx) => (
                        <Box
                          key={s.id ?? `${s.codigo}-${idx}`}
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 72px',
                            px: 2,
                            py: 1.1,
                            alignItems: 'center',
                            borderBottom: idx < serviciosProgramados.length - 1 ? '1px solid' : 'none',
                            borderColor: 'divider'
                          }}
                        >
                          <Typography variant='body2' color='text.primary' sx={{ pr: 1, fontSize: '0.82rem' }}>
                            {s.codigo} · {s.servicio}
                          </Typography>
                          <Typography variant='body2' color='text.primary' sx={{ textAlign: 'right', fontWeight: 500 }}>
                            {s.cantidad}
                          </Typography>
                        </Box>
                      ))
                    ) : (
                      <Box sx={{ px: 2, py: 2, textAlign: 'center' }}>
                        <Typography variant='caption' color='text.secondary'>
                          Sin servicios programados
                        </Typography>
                      </Box>
                    )}
                  </Box>
                </Box>

                {/* OTs generadas */}
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 1.25 }}>
                    <Typography variant='subtitle2' sx={{ fontWeight: 700, color: 'text.primary' }}>
                      OTs generadas
                    </Typography>
                    <Typography variant='caption' color='text.secondary'>
                      {ots.length} {ots.length === 1 ? 'OT' : 'OTs'}
                    </Typography>
                  </Box>
                  <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', overflow: 'hidden' }}>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 124px 88px',
                        px: 2,
                        py: 1,
                        bgcolor: 'var(--mui-palette-customColors-tableHeaderBg)',
                        borderBottom: '1px solid',
                        borderColor: 'divider'
                      }}
                    >
                      <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary' }}>
                        OT / SERVICIO
                      </Typography>
                      <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary' }}>
                        ESTADO
                      </Typography>
                      <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary', textAlign: 'right' }}>
                        ACCIONES
                      </Typography>
                    </Box>
                    {ots.length > 0 ? (
                      ots.map((ot, idx) => (
                        <Box
                          key={ot.id}
                          data-testid='reception-ot-row'
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 124px 88px',
                            px: 2,
                            py: 1.1,
                            alignItems: 'center',
                            borderBottom: idx < ots.length - 1 ? '1px solid' : 'none',
                            borderColor: 'divider'
                          }}
                        >
                          <Box sx={{ pr: 1 }}>
                            <Typography variant='body2' sx={{ fontWeight: 700, color: 'text.primary', lineHeight: 1.3 }}>
                              {formatOtNumber(ot)}
                            </Typography>
                            <Typography variant='caption' color='text.secondary' sx={{ display: 'block', lineHeight: 1.25 }}>
                              {ot.tipoOT?.descripcion || ot.tipoOT?.codigo || 'Orden de trabajo'}
                            </Typography>
                          </Box>
                          <Box>
                            <Chip
                              size='small'
                              variant='tonal'
                              color={getStatusChipColor(ot.estado)}
                              label={OT_ESTADO_LABELS[ot.estado] || ot.estado.replace(/_/g, ' ')}
                              sx={{ height: 22, fontSize: '0.72rem', fontWeight: 600 }}
                            />
                          </Box>
                          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
                            <Tooltip title='Ver / Exportar PDF'>
                              <span>
                                <IconButton
                                  size='small'
                                  color='primary'
                                  disabled={soloLectura || openingOtPdfId === ot.id}
                                  aria-label={`PDF OT ${formatOtNumber(ot)}`}
                                  data-testid='reception-ot-pdf-btn'
                                  onClick={() => handleOpenOtPdf(ot)}
                                >
                                  {openingOtPdfId === ot.id ? (
                                    <CircularProgress size={16} />
                                  ) : (
                                    <i className='ri-file-text-line' style={{ fontSize: '18px' }} />
                                  )}
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title='Cambiar estado OT'>
                              <span>
                                <IconButton
                                  size='small'
                                  color='primary'
                                  disabled={soloLectura || isVisitAnulada}
                                  aria-label={`Cambiar estado OT ${formatOtNumber(ot)}`}
                                  data-testid='reception-ot-status-btn'
                                  onClick={() => handleOpenOtStatusDialog(ot)}
                                >
                                  <i className='ri-error-warning-line' style={{ fontSize: '18px' }} />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Box>
                        </Box>
                      ))
                    ) : (
                      <Box sx={{ px: 2, py: 2, textAlign: 'center' }}>
                        <Typography variant='caption' color='text.secondary'>
                          Sin OTs generadas para esta visita
                        </Typography>
                      </Box>
                    )}
                  </Box>
                </Box>
              </Box>

              <Divider />

              {/* (4) Servicios adicionales */}
              <Box data-testid='reception-section-adicionales'>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', mb: 1.5, gap: 1 }}>
                  <Box>
                    <Typography variant='subtitle2' sx={{ fontWeight: 700, color: 'text.primary' }}>
                      Servicios adicionales
                    </Typography>
                    <Typography variant='caption' color='text.secondary' data-testid='reception-adicionales-subtitle'>
                      {serviciosAdicionalesSubtitle}
                    </Typography>
                  </Box>
                  {isReadOnlyForm ? (
                    showEditarButton ? (
                      <Tooltip
                        title={
                          cargosEnMinutaOFactura
                            ? 'No se puede editar: existen cargos asociados a una minuta o factura'
                            : 'Editar antecedentes de cierre, observaciones y servicios adicionales'
                        }
                      >
                        <span>
                          <Button
                            variant='outlined'
                            color='primary'
                            size='small'
                            disabled={cargosEnMinutaOFactura}
                            data-testid='reception-edit-post-btn'
                            onClick={() => {
                              setMotivoModificacion('')
                              setIsEditingPostReception(true)
                            }}
                            sx={{ height: 34, borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                          >
                            Editar
                          </Button>
                        </span>
                      </Tooltip>
                    ) : null
                  ) : (
                    <Button
                      variant='outlined'
                      color='primary'
                      size='small'
                      disabled={soloLectura}
                      data-testid='reception-add-service-btn'
                      onClick={e => handleOpenAddService(e.currentTarget)}
                      sx={{ height: 34, borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                    >
                      + Agregar servicio
                    </Button>
                  )}
                </Box>
                <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', overflow: 'hidden' }}>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: isReadOnlyForm ? '1.3fr 140px 1.5fr' : '1.2fr 120px 1.6fr 96px',
                      px: 2,
                      py: 1,
                      gap: 1.5,
                      bgcolor: 'var(--mui-palette-customColors-tableHeaderBg)',
                      borderBottom: '1px solid',
                      borderColor: 'divider'
                    }}
                  >
                    <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary' }}>
                      SKU / SERVICIO
                    </Typography>
                    <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary' }}>
                      CANTIDAD
                    </Typography>
                    <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary' }}>
                      OBSERVACIÓN
                    </Typography>
                    {!isReadOnlyForm && (
                      <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary', textAlign: 'right' }}>
                        ACCIÓN
                      </Typography>
                    )}
                  </Box>
                  {serviciosAdicionales.length > 0 ? (
                    serviciosAdicionales.map((item, idx) => (
                      <Box
                        key={item.key}
                        data-testid='reception-additional-row'
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: isReadOnlyForm ? '1.3fr 140px 1.5fr' : '1.2fr 120px 1.6fr 96px',
                          px: 2,
                          py: 1.1,
                          gap: 1.5,
                          alignItems: 'center',
                          borderBottom: idx < serviciosAdicionales.length - 1 ? '1px solid' : 'none',
                          borderColor: 'divider'
                        }}
                      >
                        <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                          {item.codigo} · {item.servicio}
                        </Typography>
                        {isReadOnlyForm ? (
                          <Typography variant='body2' color='text.primary' sx={{ fontSize: '0.84rem' }}>
                            {item.cantidad}
                          </Typography>
                        ) : (
                          <TextField
                            size='small'
                            type='number'
                            disabled={soloLectura}
                            value={item.cantidad}
                            onChange={e => {
                              const val = Math.max(1, parseInt(e.target.value, 10) || 1)
                              setServiciosAdicionales(prev =>
                                prev.map(row => (row.key === item.key ? { ...row, cantidad: val, autoPrefilled: false } : row))
                              )
                            }}
                            inputProps={{ min: 1, 'aria-label': `Cantidad ${item.codigo}` }}
                            sx={{ width: 96, ...inputSx }}
                          />
                        )}
                        {isReadOnlyForm ? (
                          <Typography variant='body2' color='text.secondary' sx={{ fontSize: '0.84rem' }}>
                            {item.observacion?.trim() ? item.observacion : '—'}
                          </Typography>
                        ) : (
                          <TextField
                            size='small'
                            fullWidth
                            disabled={soloLectura}
                            value={item.observacion}
                            onChange={e => {
                              const val = e.target.value
                              setServiciosAdicionales(prev =>
                                prev.map(row => (row.key === item.key ? { ...row, observacion: val } : row))
                              )
                            }}
                            placeholder=''
                            inputProps={{ 'aria-label': `Observación ${item.codigo}` }}
                            sx={inputSx}
                          />
                        )}
                        {!isReadOnlyForm && (
                          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <Button
                              variant='outlined'
                              color='error'
                              size='small'
                              disabled={soloLectura}
                              onClick={() => setServiciosAdicionales(prev => prev.filter(row => row.key !== item.key))}
                              sx={{ height: 32, borderRadius: '8px', textTransform: 'none', minWidth: 74 }}
                            >
                              Eliminar
                            </Button>
                          </Box>
                        )}
                      </Box>
                    ))
                  ) : (
                    <Box sx={{ px: 2, py: 2, textAlign: 'center' }}>
                      <Typography variant='caption' color='text.secondary'>
                        Sin servicios adicionales registrados
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>

              {/* Observaciones de recepción + motivo modificación / historial / resumen */}
              <Box>
                <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 1, color: 'text.primary' }}>
                  Observaciones de recepción
                </Typography>
                {isReadOnlyForm ? (
                  <Box
                    data-testid='reception-obs-readonly'
                    sx={{
                      p: 1.5,
                      minHeight: 54,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'action.hover'
                    }}
                  >
                    <Typography
                      variant='body2'
                      color={observacionesRecepcion?.trim() ? 'text.primary' : 'text.secondary'}
                      sx={{ whiteSpace: 'pre-wrap', fontSize: '0.84rem' }}
                    >
                      {observacionesRecepcion?.trim() ? observacionesRecepcion : 'Sin observaciones'}
                    </Typography>
                  </Box>
                ) : (
                  <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={4}
                    size='small'
                    disabled={soloLectura}
                    placeholder='Ingresar observación...'
                    value={observacionesRecepcion}
                    onChange={e => setObservacionesRecepcion(e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: '0.84rem' } }}
                  />
                )}
                {isEditingPostReception && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 0.75, color: 'text.primary' }}>
                      Motivo de la modificación *
                    </Typography>
                    <TextField
                      fullWidth
                      multiline
                      minRows={2}
                      maxRows={3}
                      size='small'
                      required
                      data-testid='reception-edit-reason-input'
                      placeholder='Indique el motivo de la corrección...'
                      value={motivoModificacion}
                      onChange={e => setMotivoModificacion(e.target.value)}
                      helperText='Se conservará el motivo, usuario y fecha de la modificación.'
                      sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: '0.84rem' } }}
                    />
                    {visitEstado === 'RECIBIDA_PARCIAL' && (
                      <Box
                        sx={{
                          mt: 1.25,
                          px: 2,
                          py: 1,
                          bgcolor: 'var(--mui-palette-customColors-tableHeaderBg)',
                          borderLeft: '3px solid',
                          borderColor: 'warning.main',
                          borderRadius: '4px'
                        }}
                      >
                        <Typography variant='caption' color='text.primary' sx={{ fontWeight: 500 }}>
                          Los cargos de visitas Recibidas Parciales se mantienen bloqueados para minuta.
                        </Typography>
                      </Box>
                    )}
                  </Box>
                )}
                {canRecepcionar && !isEditingPostReception && (
                  <Box
                    data-testid='reception-summary-banner'
                    sx={{
                      mt: 1.5,
                      px: 2,
                      py: 1.1,
                      bgcolor: 'var(--mui-palette-customColors-tableHeaderBg)',
                      borderLeft: '3px solid',
                      borderColor:
                        receptionOutcome.estadoResultante === 'RECIBIDA_PARCIAL' ||
                        receptionOutcome.estadoResultante === 'EN_REVISION' ||
                        receptionOutcome.estadoResultante === 'SUSPENDIDA_TERRENO'
                          ? 'warning.main'
                          : 'success.main',
                      borderRadius: '4px'
                    }}
                  >
                    <Typography variant='caption' color='text.primary' sx={{ fontWeight: 500 }}>
                      {receptionSummary}
                    </Typography>
                  </Box>
                )}
                {historialModificaciones.length > 0 && (
                  <Box
                    data-testid='reception-audit-history'
                    sx={{
                      mt: 2,
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: '8px',
                      overflow: 'hidden'
                    }}
                  >
                    <Box
                      sx={{
                        px: 2,
                        py: 0.85,
                        bgcolor: 'var(--mui-palette-customColors-tableHeaderBg)',
                        borderBottom: '1px solid',
                        borderColor: 'divider'
                      }}
                    >
                      <Typography variant='caption' sx={{ fontWeight: 700, color: 'text.secondary' }}>
                        HISTORIAL DE MODIFICACIONES ({historialModificaciones.length})
                      </Typography>
                    </Box>
                    {historialModificaciones
                      .slice()
                      .reverse()
                      .map((entry, idx) => (
                        <Box
                          key={`${entry.fecha}-${idx}`}
                          sx={{
                            px: 2,
                            py: 1,
                            borderBottom: idx < historialModificaciones.length - 1 ? '1px solid' : 'none',
                            borderColor: 'divider'
                          }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                            <Typography variant='caption' sx={{ fontWeight: 600, color: 'text.primary' }}>
                              {entry.usuario}
                            </Typography>
                            <Typography variant='caption' color='text.secondary'>
                              {formatAuditDate(entry.fecha)}
                            </Typography>
                          </Box>
                          <Typography variant='body2' color='text.secondary' sx={{ fontSize: '0.8rem', mt: 0.25 }}>
                            {entry.motivo}
                          </Typography>
                        </Box>
                      ))}
                  </Box>
                )}
              </Box>
            </Box>
          ) : (
            <Typography variant='body2' color='text.secondary' textAlign='center'>
              No hay visita seleccionada
            </Typography>
          )}
        </DialogContent>

        <Divider />
        <DialogActions sx={{ px: 4, py: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Button
            variant='outlined'
            color='primary'
            size='small'
            disabled={soloLectura || !hasComprobantePdf}
            onClick={() => currentVisit && onDownloadPdf(currentVisit)}
            sx={{ height: 36, borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
          >
            Comprobante PDF
          </Button>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            {isEditingPostReception ? (
              <>
                <Button
                  variant='outlined'
                  color='secondary'
                  size='small'
                  disabled={saving}
                  data-testid='reception-cancel-edit-btn'
                  onClick={handleCancelPostReceptionEdit}
                  sx={{ height: 36, borderRadius: '8px', textTransform: 'none', borderColor: 'divider' }}
                >
                  Cancelar
                </Button>
                <Button
                  variant='contained'
                  color='primary'
                  size='small'
                  disabled={soloLectura || saving || !motivoModificacion.trim()}
                  data-testid='reception-save-correction-btn'
                  onClick={handleSavePostReceptionEdit}
                  sx={{ height: 36, borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                >
                  Guardar cambios
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant='outlined'
                  color='secondary'
                  size='small'
                  disabled={soloLectura}
                  onClick={() => currentVisit && onOpenChangeStatus(currentVisit)}
                  sx={{ height: 36, borderRadius: '8px', textTransform: 'none', borderColor: 'divider' }}
                >
                  Cambiar estado
                </Button>
                <Button
                  variant='outlined'
                  color='secondary'
                  size='small'
                  onClick={onClose}
                  sx={{ height: 36, borderRadius: '8px', textTransform: 'none', borderColor: 'divider' }}
                >
                  Cerrar
                </Button>
                {!isConsultaState && (
                  <Button
                    variant='outlined'
                    color='primary'
                    size='small'
                    disabled={soloLectura || saving}
                    data-testid='reception-save-btn'
                    onClick={handleSaveOnly}
                    sx={{ height: 36, borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    Guardar
                  </Button>
                )}
                {canRecepcionar && (
                  <Button
                    variant='contained'
                    color='primary'
                    size='small'
                    disabled={soloLectura || saving}
                    data-testid='reception-confirm-btn'
                    onClick={handleRecepcionarVisita}
                    sx={{ height: 36, borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    Recepcionar visita
                  </Button>
                )}
              </>
            )}
          </Box>
        </DialogActions>
      </Dialog>

      {/* Popover buscador de productos del Área "Servicios" */}
      <Popover
        open={Boolean(addAnchorEl)}
        anchorEl={addAnchorEl}
        onClose={() => setAddAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        PaperProps={{ sx: { width: 380, maxHeight: 360, p: 2, borderRadius: '10px' } }}
      >
        <Typography variant='subtitle2' sx={{ fontWeight: 700, mb: 1 }}>
          Agregar servicio (Área Servicios)
        </Typography>
        <TextField
          fullWidth
          size='small'
          autoFocus
          placeholder='Buscar por SKU o nombre...'
          value={productoSearch}
          onChange={e => setProductoSearch(e.target.value)}
          sx={{ mb: 1.25, ...inputSx }}
        />
        {loadingProductos ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
            <CircularProgress size={22} />
          </Box>
        ) : (
          <List dense sx={{ maxHeight: 240, overflowY: 'auto', p: 0 }}>
            {filteredProductos.length > 0 ? (
              filteredProductos.map(prod => (
                <ListItem key={`${prod.id ?? prod.sku}`} disablePadding>
                  <ListItemButton onClick={() => handleAddProducto(prod)} sx={{ borderRadius: '6px' }}>
                    <ListItemText
                      primary={`${prod.sku} · ${prod.nombre}`}
                      secondary={prod.familia || undefined}
                      primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                      secondaryTypographyProps={{ variant: 'caption' }}
                    />
                  </ListItemButton>
                </ListItem>
              ))
            ) : (
              <Box sx={{ py: 2, textAlign: 'center' }}>
                <Typography variant='caption' color='text.secondary'>
                  No se encontraron servicios
                </Typography>
              </Box>
            )}
          </List>
        )}
      </Popover>

      {/* Modal rápido para cambiar estado de una OT dentro de Recepción */}
      <Dialog
        open={otStatusDialogOpen}
        onClose={() => setOtStatusDialogOpen(false)}
        maxWidth='xs'
        fullWidth
      >
        <DialogTitle>Cambiar estado de OT</DialogTitle>
        <DialogContent>
          {selectedOtForStatus && (
            <Box sx={{ mt: 1.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant='body2' color='text.secondary'>
                OT <strong>{formatOtNumber(selectedOtForStatus)}</strong> — {selectedOtForStatus.tipoOT?.descripcion || selectedOtForStatus.tipoOT?.codigo || 'Orden de trabajo'}
              </Typography>
              <FormControl fullWidth size='small'>
                <InputLabel id='reception-ot-status-label'>Estado</InputLabel>
                <Select
                  labelId='reception-ot-status-label'
                  value={newOtStatus}
                  label='Estado'
                  onChange={e => setNewOtStatus(e.target.value)}
                >
                  {OT_ESTADOS_OPCIONES.map(est => (
                    <MenuItem key={est} value={est}>
                      <Chip
                        size='small'
                        variant='tonal'
                        color={getStatusChipColor(est)}
                        label={OT_ESTADO_LABELS[est] || est}
                      />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOtStatusDialogOpen(false)} disabled={updatingOtStatus}>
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

export default VisitReceptionModal
