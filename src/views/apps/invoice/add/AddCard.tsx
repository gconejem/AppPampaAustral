'use client'

// React Imports
import { useEffect, useState, useCallback, useRef } from 'react'
import type { SyntheticEvent } from 'react'

import { useRouter } from 'next/navigation'

// MUI Imports
import Box from '@mui/material/Box'
import Grid from '@mui/material/Grid'
import Card from '@mui/material/Card'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import CardContent from '@mui/material/CardContent'
import InputLabel from '@mui/material/InputLabel'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import FormControl from '@mui/material/FormControl'
import InputAdornment from '@mui/material/InputAdornment'
import type { SelectChangeEvent } from '@mui/material/Select'
import Select from '@mui/material/Select'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import type { Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import Autocomplete from '@mui/material/Autocomplete'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import Popover from '@mui/material/Popover'
import SearchIcon from '@mui/icons-material/Search'
import DeleteIcon from '@mui/icons-material/Delete'
import CircularProgress from '@mui/material/CircularProgress'
import FormHelperText from '@mui/material/FormHelperText'
import Switch from '@mui/material/Switch'
import Tooltip from '@mui/material/Tooltip'

// Third Party Imports
import { toast } from 'react-hot-toast'

// Type Imports
import type { TipoCotizacion, EstadoCotizacion } from '@prisma/client'

import type { ContactType } from '@/types/apps/contactTypes'
import { ROLES_CONTACTO } from '@/constants/roles'

// Función para generar IDs únicos
let idCounter = 0;
const generateUniqueId = () => {
  idCounter++;
  return Date.now() + idCounter + Math.random() * 1000;
};

// Función para formatear números UF con formato español (coma decimal y 2 decimales)
const formatUF = (value: number | undefined | null): string => {
  if (value === undefined || value === null || isNaN(value)) return '0,00';

  // Usar toFixed(2) para asegurar exactamente 2 decimales
  const formatted = Number(value).toFixed(2);

  // Reemplazar punto por coma para formato español
  return formatted.replace('.', ',');
};

// Interfaces locales
interface InvoiceType {
  id: number
  numeroCotizacion: string
  tipoCotizacion: string
  estado: string
  contacto: ContactType | null
  fecha: string
  comuna: string
  tipo: string
  empresa: string
  detalles: any[]
  total: number
  observacionGestion?: string
}

interface ClienteType {
  clienteId: number
  razonSocial: string
  rut: string
  direccion: string
  telefono: string
  email: string
}

interface ProductoType {
  id: number
  productoId: number
  sku: string
  nombre: string
  precio: number
  area?: string
  familia?: string
  tipo?: string
  descripcion?: string
  esPaquete?: boolean
  norma?: string
  nombreCompleto?: string
  servicio?: string
  productosEnPaquete?: any[]
  listasPrecios?: ProductoListaPrecio[]
}

interface ProductoListaPrecio {
  listaPrecioId: number
  precio: number
}

interface ProductRow {
  id: number
  productoId: string
  cantidad: number
  precioUnitarioUF: number
  totalNetoUF: number
  area: string
  descripcion: string
  subproductos: never[]
  precio?: number
  descuento?: number
  esSubProducto?: boolean
  esPaquete?: boolean
  servicio?: string
  precioEditado?: boolean
  norma?: string,
  paqueteId?: number
}

interface ValidationErrors {
  tipoCotizacion: boolean
  nombreProyecto: boolean
  ubicacion: boolean
}

interface ContactoType extends ContactType {
  empresa?: string
}

interface FormData {
  numeroCotizacion: string
  version: string
  tipoCotizacion: string
  estado: string
  nombreProyecto: string
  ubicacion: string
  empresa: string
  fechaInicio: Date
  fechaFin: Date
  clienteId: number | null
  obraId: number | null
  contactId: number | null
  subtotal: number
  descuento: number
  impuesto: number
  total: number
  observaciones: string
  detalles: any[]
  formaPago: string
  infoEMS: string
  infoMensual: string

  productos: any[]
  superficieEMS: string
  antecedentesEMS: string
  plazoEntregaEMS?: string
  duracionMensual: string
  jornadaMensual: string
  antecedentesMensual: string
  antecedentesGeneral?: string
  plazoEntregaGeneral?: string
  notas: string
  textoGeneral?: string
  alcanceServicio?: string
  precioProducto?: boolean
  precioTotal?: boolean
  contacto?: ContactoType
  listaPrecioId?: number | null
}

// Coloca la función aquí antes de initialFormData
const getNotasDefault = (tipoCotizacion: string) => {
  if (tipoCotizacion === 'B' || tipoCotizacion === 'D') {
    return `Relacionado al valor del servicio cotizado:
• Valor Neto (sin IVA incluido)
• El valor cotizado considera movilización, traslado de personal, equipos y muestras.
• El servicio incluye la emisión de informes digitales sin costo adicional.

Costos Adicionales contra evento:
• La solicitud de copia de un Estudio, con firma y timbres en original, tendrá un costo de:
  Para Estudio con Ingeniería: 3 UF + IVA.
  Para Estudio sin Ingeniería: 1,5 UF + IVA.
• Cuando el cliente lo solicita, los estudios podrán ser distribuidos a domicilio indicado, con un costo de envío 0,25 UF neto + IVA.

Consideraciones adicionales y requisitos especiales
• Esta cotización ha sido elaborada en base a los antecedentes proporcionados por el cliente. Cualquier requerimiento adicional deberá ser informado previamente para su evaluación y eventual recotización.
• Inicio de los trabajos: Previa recepción de OC y pago del 50% del valor total cotizado.
• Los requerimientos adicionales pueden incluir: Normativas técnicas específicas, Acreditaciones de personal, Exigencias de seguridad, medio ambiente u otras disposiciones del mandante.

Condiciones para terreno y accesos
• El cliente debe marcar previamente los puntos de prospección (idealmente con georreferencias).
• Accesos deben estar garantizados por el cliente y el sector a explorar libre de ductos, tuberías, redes subterráneas o cualquier otro elemento que impida la buena ejecución de los trabajos o puedan atentar la seguridad del equipo de trabajo.
• No se considera rotura de pavimento.
• Podrán generarse costos adicionales en las prospecciones solicitadas si: Los accesos no están expeditos o se generan retrasos por falta de autorizaciones u otras condiciones externas al laboratorio.`
  }
  if (tipoCotizacion === 'C') {
    return `* Valor Neto (sin IVA incluido)
* Adicionales contra evento:
  • Copia digital adicional tiene un costo de 0,15 UF neto.
  • Anexo de Informe, tendrá un costo de 0,42 UF neto, salvo que las modificaciones sean de responsabilidad de Laboratorio Pampa Austral Ltda.
  • Informe con firma y timbres físicos tiene un costo de 0,58 UF neto
  • Recargos por jornadas extraordinarias (a todos los ítem de la cotización).
    50% Adicional Lunes a jueves desde 18:00 a 21:00 horas, viernes 14:00 a 21:00 horas.
    100% Adicional Sábado, Domingo o Festivo.
* Cualquier requisito adicional, como certificaciones, acreditaciones de personal, normativas, reglamentos o exigencias de seguridad y medioambiente, debe informarse previamente para su evaluación y nueva cotización si corresponde.`
  }
  // Aquí puedes agregar el texto por defecto para otros tipos si lo deseas
  else if (tipoCotizacion === 'A') {
    return `(1) Valores unitarios Neto (sin IVA incluido)

(2) Adicionales en Terreno (contra evento):
• Km Adicional: 0,02 UF
• Costo adicional del Laboratorista por hora: 1,7 UF - (Se considera una permanencia máxima de 1 hora en obra)
• Jornada completa de Laboratorista (8 horas): 8,4 UF
• Recargos por jornadas extraordinarias (aplicables a todos los ítems cotizados):
  - 50% Adicional: Lunes a jueves desde 18:00 a 21:00 horas, viernes 14:00 a 21:00 horas.
  - 100% Adicional: Sábado, Domingo o Festivo.

(3) Adicionales relacionados a los Informes de Laboratorio:
• Copia digital adicional: 0,15 UF neto
• Anexo de Informe: 0,42 UF neto - Sin costo si la modificación es responsabilidad del Laboratorio Pampa Austral.
• Informe con firma y timbres físicos: 0,58 UF neto

(4) Requisitos adicionales: Todo requerimiento especial como certificaciones, acreditaciones de personal, normativas, reglamentos o exigencias de seguridad y medioambiente, debe informarse previamente para su evaluación y nueva cotización si corresponde.

(5) En caso de que durante la ejecución del servicio se requiera la realización de ensayos no contemplados expresamente en la presente cotización y solicitados por el Cliente, éstos serán facturados conforme al arancel vigente del Laboratorio Pampa Austral Ltda., aplicable a la fecha de su ejecución.`
  }
}

const AddCard = ({
  invoiceData,
  onFormDataChange
}: {
  invoiceData?: InvoiceType[]
  onFormDataChange?: (data: any) => void
}) => {
  const router = useRouter()
  const reservaTokenRef = useRef<string>('')
  const mantenerReservaRef = useRef<boolean>(false)

  const liberarReservaActual = useCallback(() => {
    if (mantenerReservaRef.current || !reservaTokenRef.current) return
    const payload = JSON.stringify({ token: reservaTokenRef.current })
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon('/api/cotizaciones/liberar-numero', new Blob([payload], { type: 'application/json' }))
    } else {
      fetch('/api/cotizaciones/liberar-numero', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {})
    }
  }, [])

  // Actualizar el estado inicial
  const initialFormData: FormData = {
    numeroCotizacion: '0001',
    version: '00',
    tipoCotizacion: 'A',
    estado: 'BORRADOR',
    nombreProyecto: '',
    ubicacion: '',
    empresa: '',
    fechaInicio: new Date(),
    fechaFin: new Date(new Date().setDate(new Date().getDate() + 15)),
    clienteId: null,
    obraId: null,
    contactId: null,
    subtotal: 0,
    descuento: 0,
    impuesto: 0,
    total: 0,
    observaciones: '',
    detalles: [],
    formaPago: 'CONTADO',
    infoEMS:
      'Superficie: Construcción 1.800 mt2\n\nAntecedentes:\n- Instalaciones de la empresa PONSSE.\n- Galpon Industrial\n- Puente grúa con capacidad de 10 toneladas.\n- Taller de mantención de maquinarias, oficinas',
    infoMensual:
      'Duración: 12 meses\n\nJornada Laboral y Horaria:\n- Lunes a viernes de 8:00 a 18:00\n- Media jornada tarde el día viernes (evaluación, mantención de equipos/vehículo, y trazabilidad de los controles, ensayos y emisión de informes en casa matriz)\n- Sábado de 8:00 a 14:00 (Se considerará pago de jornada extraordinaria)\n\nAntecedentes:\nVolúmenes de trabajo no proporcionados.',

    productos: [],
    superficieEMS: '',
    antecedentesEMS: '',
    duracionMensual: '',
    jornadaMensual: '',
    antecedentesMensual: '',
    antecedentesGeneral: '',
    plazoEntregaGeneral: '',
    notas: getNotasDefault('A') || '', // 'A' es el valor por defecto inicial
    alcanceServicio: '',
    precioProducto: true, // Por defecto precio por producto para tipo A
    precioTotal: false, // Por defecto false para tipo A
  }

  const initialValidationErrors: ValidationErrors = {
    tipoCotizacion: false,
    nombreProyecto: false,
    ubicacion: false
  }

  // Actualizar la declaración del estado
  const [formData, setFormData] = useState<FormData>(initialFormData)
  const [validationErrors, setValidationErrors] = useState<ValidationErrors>(initialValidationErrors)
  const [fechaEmision, setFechaEmision] = useState<Date>(new Date())

  const [fechaVencimiento, setFechaVencimiento] = useState<Date>(
    new Date(new Date().setDate(new Date().getDate() + 30))
  )

  // Función para actualizar el formulario
  const updateFormData = (newData: any) => {
    setFormData(prevData => {
      const updatedData = {
        ...prevData,
        ...newData,
        detalles: productRows.map(row => ({
          productoId: parseInt(row.productoId),
          servicio: row.servicio || '',
          area: row.area || '',
          descripcion: row.descripcion || '',
          cantidad: row.cantidad,
          precioUnitarioUF: parseFloat(row.precioUnitarioUF?.toString() || '0'),
          totalNetoUF: parseFloat(row.totalNetoUF?.toString() || '0'),
          esPaquete: row.esPaquete || false,
          esSubProducto: row.esSubProducto || false
        }))
      }

      // Debug para ver qué datos se están pasando a AddActions
      console.log('Datos actualizados en AddCard:', updatedData)
      console.log('Contacto en AddCard:', updatedData.contacto)
      console.log('Detalles en AddCard:', updatedData.detalles)

      // Actualizar el estado en AddActions
      if (typeof onFormDataChange === 'function') {
        onFormDataChange(updatedData)
      }

      return updatedData
    })
  }

  // Función de validación
  const validateForm = () => {
    const errors = {
      tipoCotizacion: !formData.tipoCotizacion,
      ubicacion: !formData.ubicacion,
      nombreProyecto: !formData.nombreProyecto
    }

    setValidationErrors(errors)

    return !Object.values(errors).some(error => error)
  }

  // Función para guardar
  const handleSave = async () => {
    try {
      if (!validateForm()) {
        toast.error('Por favor, complete todos los campos requeridos')

        return
      }

      // Incluir todas las filas válidas (paquetes y subproductos)
      const detallesValidos = productRows
        .filter(row => row.productoId && row.productoId !== '0')
        .map(row => ({
          productoId: parseInt(row.productoId),
          cantidad: row.cantidad,
          precioUnitario: row.precioUnitarioUF,
          descuento: row.descuento || 0,
          subtotal: row.totalNetoUF,
          esPaquete: row.esPaquete || false,
          esSubProducto: row.esSubProducto || false,
          paqueteId: row.paqueteId || null,
          descripcionPersonalizada: row.descripcion || null
        }))

      // Para tipo D no validamos productos, para otros tipos sí
      if (formData.tipoCotizacion !== 'D' && detallesValidos.length === 0) {
        toast.error('Debe agregar al menos un producto a la cotización')

        return
      }

      console.log('Detalles a enviar:', detallesValidos)

      const dataToSend = {
        numeroCotizacion: formData.numeroCotizacion,
        reservaToken: reservaTokenRef.current || undefined,
        version: formData.version,
        tipoCotizacion: formData.tipoCotizacion,
        estado: formData.estado,
        fechaEmision: fechaEmision.toISOString(),
        fechaVencimiento: fechaVencimiento.toISOString(),
        fechaInicio: formData.fechaInicio?.toISOString() || '',
        fechaFin: formData.fechaFin?.toISOString() || '',
        nombreProyecto: formData.nombreProyecto,
        empresa: formData.empresa,
        ubicacion: formData.ubicacion,
        subtotal: formData.subtotal,
        descuento: formData.descuento,
        impuesto: formData.impuesto,
        total: formData.total,
        observaciones: formData.observaciones,
        notas: formData.notas,
        clienteId: formData.clienteId,
        obraId: formData.obraId,
        contacto: formData.contacto,
        listaPrecioId: formData.listaPrecioId,
        contactId:
          typeof formData.contactId === 'number' && !isNaN(formData.contactId) ? formData.contactId : undefined,
        detalles: detallesValidos,
        formaPago: formData.formaPago,
        alcanceServicio: formData.alcanceServicio || '',
        antecedentesGeneral: formData.antecedentesGeneral || '',
        plazoEntregaGeneral: formData.plazoEntregaGeneral || '',
        textoGeneral: formData.textoGeneral || '',
        sinCantidad: sinCantidad,
        precioProducto: formData.precioProducto || false,
        precioTotal: formData.precioTotal || false,
      }

      console.log('Datos completos a enviar:', dataToSend)

      const response = await fetch('/api/cotizaciones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(dataToSend)
      })

      if (!response.ok) {
        const error = await response.json()

        throw new Error(error.message || 'Error al guardar la cotización')
      }

      const result = await response.json()

      console.log('Respuesta del servidor:', result)

      mantenerReservaRef.current = true
      toast.success('Cotización guardada exitosamente')
      router.push('/apps/invoice/list')
    } catch (error) {
      console.error('Error al guardar:', error)
      const errorMessage = error instanceof Error ? error.message : 'Error al guardar la cotización'
      toast.error(errorMessage)
    }
  }

  // States
  // const [open, setOpen] = useState(false)
  const [count, setCount] = useState(1)
  const [selectData, setSelectData] = useState<InvoiceType | null>(null)
  const [clientes, setClientes] = useState<ClienteType[]>([])
  const [obras, setObras] = useState([])

  const [productos, setProductos] = useState<ProductoType[]>([])

  // Agregar estado para la búsqueda de productos
  const [searchQuery, setSearchQuery] = useState('')
  const [filteredProductos, setFilteredProductos] = useState(productos)

  // Agregar un estado para el descuento
  const [descuento, setDescuento] = useState<number>(0)

  // Actualizar el estado de productRows
  const [productRows, setProductRows] = useState<ProductRow[]>([
    {
      id: 1,
      productoId: '0',
      cantidad: 1,
      precioUnitarioUF: 0,
      totalNetoUF: 0,
      area: '',
      descripcion: '',
      subproductos: [],
      precio: 0,
      descuento: 0
    }
  ])

  // Agregar estado para contactos
  const [contactos, setContactos] = useState<
    Array<{
      contactId: number
      nombre: string
      cargo: string
      email: string
      telefono1: string
      empresa?: string
    }>
  >([])

  // Agregar nuevo estado para áreas únicas
  const [areas, setAreas] = useState<Array<{ id: number; nombre: string }>>([])
  const [familias, setFamilias] = useState<Array<{ id: number; nombre: string; areaId: number }>>([])
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(null)
  const [selectedArea, setSelectedArea] = useState('')
  const [selectedTipo, setSelectedTipo] = useState<string>('')
  const [selectedFamilia, setSelectedFamilia] = useState<string>('')
  const [tipos, setTipos] = useState<string[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)

  // Agregar estado para las fechas
  const [loadingProductos, setLoadingProductos] = useState(false)

  // Agregar estado para filtro de paquetes
  const [showOnlyPaquetes, setShowOnlyPaquetes] = useState(false)
  const [sinCantidad, setSinCantidad] = useState(false)

  // Agregar después de los otros estados
  const [listasPrecios, setListasPrecios] = useState<Array<{ id: number; nombre: string }>>([])
  const [selectedListaPrecio, setSelectedListaPrecio] = useState<number | null>(null)

  // Guardar los últimos totales para evitar bucles infinitos
  const lastTotals = useRef({ subtotal: 0, descuento: 0, impuesto: 0, total: 0 })

  // Hooks
  // const isBelowMdScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('md'))
  const isBelowSmScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'))

  // Estados para paginación del buscador de productos
  const [productsPage, setProductsPage] = useState(0)
  const [totalProductos, setTotalProductos] = useState(0)
  const ITEMS_PER_PAGE = 10

  // Justo después de los estados principales:
  const [subtotal, setSubtotal] = useState(0)
  const [descuentoTotal, setDescuentoTotal] = useState(0)
  const [impuesto, setImpuesto] = useState(0)
  const [total, setTotal] = useState(0)

  // Estado para abrir automáticamente el popover en una fila nueva
  const [autoOpenRowId, setAutoOpenRowId] = useState<number | null>(null)

  // Agregar estado para guardar el índice de la fila activa
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null)

  // Crear un array de refs para los inputs de Servicio/Ensayo
  const servicioRefs = useRef<(HTMLInputElement | null)[]>([])
  // Crear un array de refs para los divs contenedores
  const servicioAnchorRefs = useRef<(HTMLDivElement | null)[]>([])

  // Cargar clientes y obras al montar el componente
  useEffect(() => {
    // Cargar clientes
    fetch('/api/clientes')
      .then(res => res.json())
      .then(data => {
        console.log('Clientes cargados:', data)
        setClientes(data)
      })
      .catch(error => console.error('Error al cargar clientes:', error))

    // Cargar obras
    fetch('/api/obras')
      .then(res => res.json())
      .then(data => {
        console.log('Obras cargadas:', data)
        setObras(data)
      })
      .catch(error => console.error('Error al cargar obras:', error))
  }, [])

  // Modificar el useEffect de carga de obras
  useEffect(() => {
    if (formData.clienteId) {
      // Cargar obras del cliente seleccionado
      fetch(`/api/obras?clienteId=${formData.clienteId}`)
        .then(res => res.json())
        .then(data => {
          console.log('Obras del cliente cargadas:', data)
          setObras(data)
        })
        .catch(error => {
          console.error('Error al cargar obras del cliente:', error)
          setObras(prev => prev)
        })
    } else {
      // Si no hay cliente seleccionado, cargar todas las obras
      fetch('/api/obras')
        .then(res => res.json())
        .then(data => {
          console.log('Todas las obras cargadas:', data)
          setObras(data)
        })
        .catch(error => console.error('Error al cargar obras:', error))
    }
  }, [formData.clienteId])

  // Modificar el useEffect de carga de productos
  useEffect(() => {
    // Primero cargar todos los productos sin paginación para obtener las áreas, tipos y familias
    fetch('/api/productos?limit=1000') // Usar un límite alto para obtener todos los productos
      .then(res => {
        if (!res.ok) {
          throw new Error('Error al cargar productos')
        }
        return res.json()
      })
      .then(response => {
        const data = response.productos || []

        // Obtener todas las áreas, tipos y familias únicas de todos los productos
        const uniqueTipos = Array.from(new Set(data.map((p: any) => p.tipo || 'Sin tipo')))
          .filter(tipo => tipo)
          .sort()

        const uniqueFamilias = Array.from(new Set(data.map((p: any) => p.familia || 'Sin familia')))
          .filter(familia => familia)
          .sort()

        setTipos(uniqueTipos as string[])
        setFamilias(uniqueFamilias as { id: number; nombre: string; areaId: number }[])
        setProductos(data)
      })
      .catch(error => {
        console.error('Error al cargar productos:', error)
        toast.error('Error al cargar los productos')
        setProductos([])
      })
  }, []) // Solo se ejecuta al montar el componente

  // Modificar el useEffect de paginación
  useEffect(() => {
    if (anchorEl) { // Solo ejecutar cuando el popover está abierto
      const params = new URLSearchParams()
      params.append('page', (productsPage + 1).toString())
      params.append('limit', ITEMS_PER_PAGE.toString())
      if (searchTerm) params.append('search', searchTerm)
      if (selectedArea) params.append('area', selectedArea)
      if (selectedTipo) params.append('tipo', selectedTipo)
      if (selectedFamilia) params.append('familia', selectedFamilia)
      if (showOnlyPaquetes) params.append('esPaquete', 'true')

      fetch(`/api/productos?${params.toString()}`)
        .then(res => {
          if (!res.ok) {
            throw new Error('Error al cargar productos')
          }
          return res.json()
        })
        .then(response => {
          const data = response.productos || []
          setFilteredProductos(data)
          setTotalProductos(Number.isFinite(response.total) ? Number(response.total) : 0)
        })
        .catch(error => {
          console.error('Error al cargar productos paginados:', error)
          toast.error('Error al cargar los productos')
          setFilteredProductos([])
          setTotalProductos(0)
        })
    }
  }, [productsPage, searchTerm, selectedArea, selectedTipo, selectedFamilia, showOnlyPaquetes, anchorEl])

  // Agregar useEffect para resetear la página cuando cambien los filtros
  useEffect(() => {
    if (anchorEl) {
      setProductsPage(0)
    }
  }, [selectedArea, selectedTipo, selectedFamilia, searchTerm])

  // Agregar useEffect para reservar y cargar el número de cotización
  useEffect(() => {
    const cargarNumeroCotizacion = async () => {
      try {
        if (!reservaTokenRef.current) {
          reservaTokenRef.current =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2)}`
        }
        const response = await fetch('/api/cotizaciones/reservar-numero', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ token: reservaTokenRef.current })
        })

        if (!response.ok) {
          throw new Error('Error al obtener el número de cotización')
        }

        const data = await response.json()
        const siguienteNumero = data?.siguienteNumero || 1
        if (data?.token) {
          reservaTokenRef.current = data.token
        }

        setFormData(prev => ({
          ...prev,
          numeroCotizacion: data?.numeroCotizacion || siguienteNumero.toString().padStart(4, '0')
        }))
      } catch (error) {
        console.error('Error al obtener número de cotización:', error)

        // En caso de error, usar 0001 como número por defecto
        setFormData(prev => ({
          ...prev,
          numeroCotizacion: '0001'
        }))
      }
    }

    cargarNumeroCotizacion()
    const handlePageHide = () => {
      liberarReservaActual()
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      liberarReservaActual()
    }
  }, [liberarReservaActual])

  // Modificar el useEffect para cargar contactos
  useEffect(() => {
    // Cambiar la ruta a /api/contacts que es la correcta
    fetch('/api/contacts')
      .then(res => res.json())
      .then(data => {
        console.log('Contactos cargados:', data)

        // Mapear los datos para asegurar la estructura correcta y mostrar el label del cargo
        const contactosMapeados = data.map((contacto: any) => ({
          contactId: contacto.contactId, // Usar contactId
          nombre: contacto.nombre,
          cargo: ROLES_CONTACTO.find(c => c.value === contacto.cargo)?.label || contacto.cargo || '',
          email: contacto.email,
          telefono1: contacto.telefono1,
          empresa: contacto.empresa || 'Sin empresa'
        }))

        console.log('Contactos mapeados:', contactosMapeados)
        setContactos(contactosMapeados)
      })
      .catch(error => {
        console.error('Error al cargar contactos:', error)
        setContactos([]) // En caso de error, inicializar como array vacío
      })
  }, [])

  const handleClienteChange = (e: SelectChangeEvent<string>) => {
    try {
      const selectedClientId = Number(e.target.value)
      const selectedClient = clientes.find(c => c.clienteId === selectedClientId)

      if (selectedClient?.clienteId) {
        updateFormData({
          clienteId: selectedClient.clienteId
        })
      }
    } catch (error) {
      if (error instanceof Error) {
        console.error('Error al cambiar cliente:', error.message)
      } else {
        console.error('Error desconocido al cambiar cliente')
      }
    }
  }

  const deleteForm = (e: SyntheticEvent) => {
    e.preventDefault()

    // @ts-ignore
    e.target.closest('.repeater-item').remove()
  }

  // Reemplazar calcularTotales por un useEffect puro:
  useEffect(() => {
    // Determinar si debemos calcular totales basados en precios unitarios
    const calcularPorPreciosUnitarios = sinCantidad && formData.precioProducto;

    if (sinCantidad && !calcularPorPreciosUnitarios) {
      // Para tipos con precio total y sinCantidad, no calcular totales automáticamente
      if (subtotal !== 0) setSubtotal(0)
      if (descuentoTotal !== 0) setDescuentoTotal(0)
      if (impuesto !== 0) setImpuesto(0)
      if (total !== 0) setTotal(0)
      return
    }

    if (sinCantidad && formData.tipoCotizacion === 'A') {
      // Para tipo A con sinCantidad, no calcular totales automáticamente
      if (subtotal !== 0) setSubtotal(0)
      if (descuentoTotal !== 0) setDescuentoTotal(0)
      if (impuesto !== 0) setImpuesto(0)
      if (total !== 0) setTotal(0)
      return
    }

    let subtotalTotal;

    if (calcularPorPreciosUnitarios) {
      // Calcular subtotal sumando los precios unitarios (no los totales netos)
      // Excluir subproductos del cálculo
      subtotalTotal = productRows.reduce((acc, row) => {
        if (row.esSubProducto) {
          return acc // No sumar subproductos al subtotal
        }
        return acc + Number(row.precioUnitarioUF || 0)
      }, 0)
    } else {
      // Calcular el subtotal sumando todos los totales netos (caso normal)
      // Excluir subproductos del cálculo
      console.log('ProductRows para cálculo de subtotal:', productRows.map(row => ({
        id: row.id,
        precioUnitarioUF: row.precioUnitarioUF,
        totalNetoUF: row.totalNetoUF,
        cantidad: row.cantidad,
        esSubProducto: row.esSubProducto
      })))
      subtotalTotal = productRows.reduce((acc, row) => {
        if (row.esSubProducto) {
          return acc // No sumar subproductos al subtotal
        }
        return acc + Number(row.totalNetoUF || 0)
      }, 0)
      console.log('Subtotal calculado:', subtotalTotal)
    }

    const descuento = Number(formData.descuento || 0)
    const baseImponible = subtotalTotal - descuento
    const iva = baseImponible * 0.19
    const totalFinal = baseImponible + iva

    // Usar 2 decimales para UF
    if (subtotal !== subtotalTotal) setSubtotal(Number(subtotalTotal.toFixed(2)))
    if (descuentoTotal !== descuento) setDescuentoTotal(Number(descuento.toFixed(2)))
    if (impuesto !== iva) setImpuesto(Number(iva.toFixed(2)))
    if (total !== totalFinal) setTotal(Number(totalFinal.toFixed(2)))
  }, [productRows, sinCantidad, formData.descuento, formData.tipoCotizacion, formData.precioProducto, formData.precioTotal])

  // Asegurarnos de que se recalculen los totales cuando cambian las filas
  /* useEffect(() => {
    calcularTotales()
  }, [productRows, calcularTotales]) */

  // Función para manejar el cambio de producto
  /* const handleProductoChange = async (e: SelectChangeEvent<string>, index: number) => {
    const selectedProductId = e.target.value
    const selectedProduct = productos.find(p => p.productoId?.toString() === selectedProductId)

    if (!selectedProduct) return

    const newRows = [...productRows]

    if (selectedProduct.esPaquete) {
      try {
        const response = await fetch(`/api/productos/${selectedProductId}/productos-paquete`)

        if (!response.ok) throw new Error('Error al obtener productos del paquete')

        const productosEnPaquete = await response.json()

        console.log('Productos en paquete:', productosEnPaquete)

        // Agregar los productos del paquete como subfilas, asegurando que los campos estén completos
        const productosRows = productosEnPaquete.map((pp: any, i: number) => ({
          id: generateUniqueId(),
          productoId: (pp.productoId || pp.producto?.productoId || '').toString(),
          servicio: pp.nombre || pp.producto?.nombre || '',
          descripcion: pp.descripcion || pp.producto?.descripcion || '',
          cantidad: pp.cantidad || 1,
          precioUnitarioUF: Number((pp.precio || pp.producto?.precio || 0).toFixed(2)),
          totalNetoUF: Number(((pp.precio || pp.producto?.precio || 0) * (pp.cantidad || 1)).toFixed(2)),
          area: pp.area || pp.producto?.area || '',
          esSubProducto: true,
          subproductos: []
        }))

        // Actualizar la fila del paquete
        newRows[index] = {
          ...productRows[index],
          productoId: selectedProductId,
          precio: selectedProduct.precio * productRows[index].cantidad,
          area: selectedProduct.area || '',
          descripcion: selectedProduct.descripcion || '',
          esPaquete: true,
          precioEditado: false // Resetea bandera
        }

        // Insertar los subproductos después del paquete
        newRows.splice(index + 1, 0, ...productosRows)
        console.log('Nuevas filas después de agregar subproductos:', newRows)
      } catch (error) {
        console.error('Error al obtener productos del paquete:', error)
      }
    } else {
      newRows[index] = {
        ...productRows[index],
        productoId: selectedProductId,
        precio: selectedProduct.precio * productRows[index].cantidad,
        area: selectedProduct.area || '',
        descripcion: selectedProduct.descripcion || '',
        precioEditado: false // Resetea bandera
      }
      console.log('Producto seleccionado:', selectedProduct)
    }

    setProductRows(newRows)
    // calcularTotales()
  } */

  // Modificar el handleSelectProduct para incluir el cálculo inicial
  const handleSelectProduct = async (producto: ProductoType) => {
    console.log('Producto seleccionado:', producto)
    console.log('Lista de precios seleccionada:', selectedListaPrecio)

    // Obtener el precio según la lista de precios seleccionada
    const precioEnLista = producto.listasPrecios?.find(
      (lp: ProductoListaPrecio) => lp.listaPrecioId === selectedListaPrecio
    )

    const precioFinal = Number(precioEnLista?.precio || producto.precio || 0)

    if (activeRowIndex !== null) {
      const newRows = [...productRows]

      if (producto.esPaquete) {
        let productosEnPaquete = producto.productosEnPaquete

        // Si no vienen los productos, los pedimos al backend
        if (!productosEnPaquete || productosEnPaquete.length === 0) {
          try {
            const response = await fetch(`/api/productos/${producto.productoId}/productos`)
            const data = await response.json()
            productosEnPaquete = data.productos || []
          } catch (error) {
            console.error('Error al obtener productos del paquete:', error)
            productosEnPaquete = []
          }
        }

        console.log('productosEnPaquete', productosEnPaquete)

        // Crear el nombre completo del servicio incluyendo la norma
        const nombreCompleto = producto.norma ? `${producto.nombre || ''} - ${producto.norma}` : producto.nombre || ''

        // Agregar el paquete como fila principal
        const paqueteRow = {
          id: generateUniqueId(),
          productoId: producto.productoId.toString(),
          servicio: nombreCompleto,
          descripcion: producto.descripcion || '',
          cantidad: 1,
          precioUnitarioUF: Number(precioFinal.toFixed(2)),
          totalNetoUF: Number(precioFinal.toFixed(2)),
          area: producto.area || '',
          esPaquete: true,
          subproductos: []
        }

        // Agregar los productos del paquete como subfilas
        const productosRows = productosEnPaquete?.map((pp: any, i: number) => ({
          id: generateUniqueId(),
          productoId: (pp.productoId || pp.producto?.productoId || '').toString(),
          servicio: pp.producto.nombre + ' - ' + pp.producto.norma,
          descripcion: pp.producto?.descripcion || '',
          cantidad: pp.cantidad || 1,
          precioUnitarioUF: 0, // Precio unitario siempre 0 para subproductos
          totalNetoUF: 0, // Total neto siempre 0 para subproductos
          area: pp.area || pp.producto?.area || '',
          esSubProducto: true,
          subproductos: [],
          paqueteId: producto.productoId
        })) || []

        // Reemplazar la fila actual con el paquete y sus productos
        newRows.splice(activeRowIndex, 1, paqueteRow, ...productosRows)
      } else {
        // Si no es un paquete, actualizar la fila normal o subproducto
        const nombreCompleto = producto.norma ? `${producto.nombre} - ${producto.norma}` : producto.nombre

        // Si es un subproducto, mantener precio en 0
        const isSubProducto = newRows[activeRowIndex].esSubProducto
        const precioUnitario = isSubProducto ? 0 : Number(precioFinal.toFixed(2))
        const totalNeto = isSubProducto ? 0 : Number((precioFinal * (newRows[activeRowIndex].cantidad || 1)).toFixed(2))

        newRows[activeRowIndex] = {
          ...newRows[activeRowIndex],
          productoId: producto.productoId.toString(),
          servicio: nombreCompleto,
          descripcion: producto.descripcion || '',
          area: producto.area || '',
          precioUnitarioUF: precioUnitario,
          totalNetoUF: totalNeto
        }
      }

      setProductRows(newRows)
      setActiveRowIndex(null) // Resetear el índice activo
    }

    handleClosePopover()
  }

  // Modificar los manejadores de cambio de precio y cantidad
  const handlePrecioChange = (index: number, precioUF: number) => {
    console.log('handlePrecioChange - Input:', { index, precioUF, type: typeof precioUF })
    const newRows = [...productRows]
    const cantidad = Number(newRows[index].cantidad || 1)
    const precio = Number(precioUF)

    console.log('handlePrecioChange - Valores:', { cantidad, precio, total: precio * cantidad })

    newRows[index] = {
      ...newRows[index],
      precioUnitarioUF: precio,
      totalNetoUF: Number((precio * cantidad).toFixed(2)), // Redondear a 2 decimales para UF
      precioEditado: true // Marca como editado manualmente
    }

    console.log('handlePrecioChange - Nueva fila:', newRows[index])
    setProductRows(newRows)
  }

  const handleCantidadChange = (index: number, cantidad: number) => {
    const newRows = [...productRows]
    const precioUF = Number(newRows[index].precioUnitarioUF || 0)
    const cantidadNum = Number(cantidad)

    newRows[index] = {
      ...newRows[index],
      cantidad: cantidadNum,
      totalNetoUF: Number((precioUF * cantidadNum).toFixed(2)) // Redondear a 2 decimales para UF
    }

    setProductRows(newRows)
  }

  const handleDescripcionChange = (index: number, descripcion: string) => {
    console.log('handleDescripcionChange called:', { index, descripcion, rowId: productRows[index]?.id, esSubProducto: productRows[index]?.esSubProducto })
    setProductRows(prevRows => {
      const newRows = [...prevRows]
      const row = newRows[index]

      if (row) {
        console.log('Updating descripcion for row:', { id: row.id, oldDescripcion: row.descripcion, newDescripcion: descripcion })
        row.descripcion = descripcion
      } else {
        console.log('Row not found at index:', index)
      }

      return newRows
    })
  }

  // Función para manejar la visualización
  const handlePreview = () => {
    // Validar que haya al menos un producto solo si el tipo de cotización no es D
    if (formData.tipoCotizacion !== 'D') {
      const productosValidos = productRows.filter(row => row.productoId && row.productoId !== '0' && !row.esSubProducto);
      if (productosValidos.length === 0) {
        toast.error('Debe agregar al menos un producto a la cotización');
        return;
      }
    }

    console.log('productRows', productRows);

    // Determinar si usar valores del formulario o valores calculados
    // Para tipos B, C, D con precioProducto: false y precioTotal: true
    // usar los valores ingresados por el usuario en el formulario (independiente de sinCantidad)
    const usarValoresFormulario =
      ['B', 'C', 'D'].includes(formData.tipoCotizacion) &&
      formData.precioProducto === false &&
      formData.precioTotal === true;

    // Preparar los datos para la previsualización
    const previewData = {
      ...formData,
      fechaEmision: fechaEmision.toISOString(),
      fechaVencimiento: fechaVencimiento.toISOString(),
      detalles: formData.tipoCotizacion === 'D' ? [] : productRows.map(row => ({
        productoId: parseInt(row.productoId),
        servicio: row.servicio || '',
        norma: row.norma || '',
        area: row.area || '',
        descripcion: row.descripcion || '',
        cantidad: row.cantidad,
        precioUnitarioUF: parseFloat(row.precioUnitarioUF?.toString() || '0'),
        totalNetoUF: parseFloat(row.totalNetoUF?.toString() || '0'),
        esPaquete: row.esPaquete || false,
        esSubProducto: row.esSubProducto || false,
        paqueteId: row.paqueteId || null
      })),
      // Usar valores del formulario si es el caso especial, sino usar valores calculados
      subtotal: usarValoresFormulario ? Number(formData.subtotal || 0) : subtotal,
      descuento: usarValoresFormulario ? Number(formData.descuento || 0) : descuentoTotal,
      impuesto: usarValoresFormulario ? Number(formData.impuesto || 0) : impuesto,
      total: usarValoresFormulario ? Number(formData.total || 0) : total,
      observaciones: formData.observaciones || '',
      listaPrecioId: selectedListaPrecio,
      textoGeneral: formData.textoGeneral || '', // Asegurarse de incluir textoGeneral
      alcanceServicio: formData.alcanceServicio || '',
      antecedentesGeneral: formData.antecedentesGeneral || '', // Agregar antecedentes general
      plazoEntregaGeneral: formData.plazoEntregaGeneral || '', // Agregar plazo entrega general
      sinCantidad: sinCantidad, // Agregar el campo sinCantidad
      // Usar los campos unificados
      precioProducto: formData.precioProducto || false,
      precioTotal: formData.precioTotal || false,
    };

    // Debug para ver qué datos se están enviando
    console.log('Datos de preview:', previewData);
    console.log('Detalles a enviar:', previewData.detalles);
    console.log('Usando valores del formulario:', usarValoresFormulario);

    // Guardar en localStorage
    localStorage.setItem('cotizacionPreview', JSON.stringify(previewData));

    // Abrir en nueva pestaña
    window.open('/es/apps/invoice/preview', '_blank');
  };

  /* const handleAddDetalle = () => {
    if (!selectData || !count) return

    const precio = Number(selectData.precio)
    const cantidad = Number(count)
    const descuentoPorcentaje = Number(descuento)

    // Calcular subtotal y descuento
    const subtotalSinDescuento = precio * cantidad
    const montoDescuento = (subtotalSinDescuento * descuentoPorcentaje) / 100
    const subtotalConDescuento = subtotalSinDescuento - montoDescuento

    const newDetalle = {
      productoId: selectData.productoId,
      producto: selectData,
      cantidad: cantidad,
      precioUnitario: precio,
      descuento: descuentoPorcentaje,
      subtotal: subtotalSinDescuento, // Guardamos el subtotal sin descuento
      montoDescuento: montoDescuento // Guardamos el monto del descuento
    }

    const newDetalles = [...formData.detalles, newDetalle]

    // Calcular totales
    const subtotalTotal = newDetalles.reduce((acc, det) => acc + det.subtotal, 0)
    const descuentoTotal = newDetalles.reduce((acc, det) => acc + det.montoDescuento, 0)
    const baseImponible = subtotalTotal - descuentoTotal
    const impuesto = baseImponible * 0.19
    const total = baseImponible + impuesto

    // Actualizar formData
    updateFormData({
      ...formData,
      detalles: newDetalles,
      subtotal: subtotalTotal,
      descuento: descuentoTotal,
      impuesto: impuesto,
      total: total
    })

    // Limpiar campos
    setSelectData(null)
    setCount(1)
    setDescuento(0)
  } */

  // Función para agregar una nueva fila
  const handleAddRow = () => {
    const newRow = {
      id: generateUniqueId(), // Usar función que genera ID único
      productoId: '0',
      servicio: '',
      cantidad: 1,
      precioUnitarioUF: 0,
      totalNetoUF: 0,
      area: '',
      descripcion: '',
      subproductos: []
    }

    setProductRows([...productRows, newRow])
  }

  // Función para eliminar una fila y sus subproductos si es un paquete
  const handleDeleteRow = (index: number) => {
    console.log('handleDeleteRow', { index, row: productRows[index] })
    const newRows = [...productRows]
    const rowToDelete = newRows[index]

    if (rowToDelete.esPaquete) {
      let nextIndex = index + 1
      while (nextIndex < newRows.length && newRows[nextIndex].esSubProducto) {
        nextIndex++
      }
      newRows.splice(index, nextIndex - index)
      console.log('Paquete y subproductos eliminados', newRows)
    } else {
      newRows.splice(index, 1)
      console.log('Producto/subproducto eliminado', newRows)
    }
    setProductRows(newRows)
  }

  // Manejar error de tipo unknown
  const handleError = (error: unknown) => {
    if (error instanceof Error) {
      console.error('Error:', error.message)
      toast.error(error.message)
    } else {
      console.error('Error desconocido:', error)
      toast.error('Error desconocido')
    }
  }

  const handleChange = (field: keyof FormData, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value || '' // Aseguramos que nunca sea null
    }))
  }

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setSearchTerm(event.target.value)
  }

  const handleClearFilters = () => {
    setSelectedArea('')
    setSelectedTipo('') // Solo limpiar el select de tipo
    setSelectedFamilia('')
    setSearchTerm('')
    setShowOnlyPaquetes(false) // Solo limpiar el switch
    setProductsPage(0)
  }

  const filterProducts = (search: string, area: string, tipo: string, familia: string) => {
    console.log('Iniciando filtrado de productos')
    console.log('Estado actual de showOnlyPaquetes:', showOnlyPaquetes)
    console.log('Total de productos antes de filtrar:', productos.length)

    // Log detallado de cada producto
    console.log(
      'Detalle de productos antes de filtrar:',
      productos.map(p => ({
        id: p.productoId,
        nombre: p.nombre,
        esPaquete: p.esPaquete,
        tipo: p.tipo
      }))
    )

    let filtered = [...productos]

    // Filtrar por paquetes si está activado
    if (showOnlyPaquetes) {
      console.log('Aplicando filtro de solo paquetes')
      filtered = filtered.filter(product => {
        const isPaquete = product.esPaquete === true

        console.log(`Producto "${product.nombre}" (ID: ${product.productoId}) - esPaquete:`, isPaquete)

        return isPaquete
      })
      console.log(
        'Productos después de filtrar por paquetes:',
        filtered.map(p => ({
          id: p.productoId,
          nombre: p.nombre,
          esPaquete: p.esPaquete
        }))
      )
    }

    if (search) {
      const searchLower = search.toLowerCase()

      filtered = filtered.filter(
        product =>
          (product.nombre || '').toLowerCase().includes(searchLower) ||
          (product.sku || '').toLowerCase().includes(searchLower) ||
          (product.descripcion || '').toLowerCase().includes(searchLower) ||
          (product.norma || '').toLowerCase().includes(searchLower)
      )
    }

    if (area) {
      filtered = filtered.filter(product => (product.area || '').toLowerCase().trim() === area.toLowerCase().trim())
    }

    if (tipo) {
      filtered = filtered.filter(product => (product.tipo || '').toLowerCase().trim() === tipo.toLowerCase().trim())
    }

    if (familia) {
      filtered = filtered.filter(
        product => (product.familia || '').toLowerCase().trim() === familia.toLowerCase().trim()
      )
    }

    console.log(
      'Productos filtrados finales:',
      filtered.map(p => ({
        id: p.productoId,
        nombre: p.nombre,
        esPaquete: p.esPaquete,
        tipo: p.tipo
      }))
    )

    setFilteredProductos(filtered)
  }

  const [selectedProduct, setSelectedProduct] = useState<ProductoType | null>(null)
  const [servicio, setServicio] = useState('')

  const handleOpenPopover = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget)
    setLoadingProductos(true)
    setProductsPage(0) // Resetear a la primera página
    // Limpiar todos los filtros de forma independiente
    setSearchTerm('')
    setSelectedArea('')
    setSelectedAreaId(null)
    setSelectedTipo('') // El select de tipo debe mostrar 'Todos'
    setSelectedFamilia('')
    setShowOnlyPaquetes(false) // El switch debe estar apagado
    filterProducts('', '', '', '')
    setLoadingProductos(false)
    // Forzar el reseteo visual y funcional en el siguiente ciclo de render
    setTimeout(() => {
      setSelectedTipo('')
      setShowOnlyPaquetes(false)
    }, 0)
  }

  const handleClosePopover = () => {
    setAnchorEl(null)
    setLoadingProductos(false)
  }

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && searchTerm && searchTerm.length > 0) {
      const filteredProducts = productos
        .filter(
          product =>
            (product.servicio?.toLowerCase().includes(searchTerm.toLowerCase()) ||
              product.descripcion?.toLowerCase().includes(searchTerm.toLowerCase())) &&
            (!selectedArea || product.area === selectedArea) &&
            (!selectedFamilia || product.familia === selectedFamilia)
        )
        .slice(0, 50)

      setFilteredProductos(filteredProducts)
      setShowResults(true)
    }
  }

  const [showResults, setShowResults] = useState(false)

  // Agregar un useEffect para manejar el cambio de showOnlyPaquetes
  useEffect(() => {
    filterProducts(searchTerm, selectedArea, selectedTipo, selectedFamilia)
  }, [showOnlyPaquetes]) // Agregar showOnlyPaquetes como dependencia

  const handleShowOnlyPaquetesChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setShowOnlyPaquetes(event.target.checked)
    // No modificar selectedTipo aquí
  }

  const handleMoveUp = (index: number) => {
    console.log('handleMoveUp', { index, row: productRows[index] })
    if (index === 0) return
    const newRows = [...productRows]
    const currentRow = newRows[index]

    // Si es un subproducto, solo permitir moverlo dentro de su paquete
    if (currentRow.esSubProducto) {
      let parentIndex = index - 1
      while (parentIndex >= 0 && !newRows[parentIndex].esPaquete) {
        parentIndex--
      }
      if (parentIndex >= 0 && index > parentIndex + 1) {
        [newRows[index], newRows[index - 1]] = [newRows[index - 1], newRows[index]]
        setProductRows(newRows)
        console.log('Subproducto movido arriba', newRows)
      }
      return
    }

    // Si es un paquete, mover todo el bloque (paquete + subproductos)
    if (currentRow.esPaquete) {
      // Encontrar el final del paquete (último subproducto)
      let lastSubproductIndex = index + 1
      while (lastSubproductIndex < newRows.length && newRows[lastSubproductIndex].esSubProducto) {
        lastSubproductIndex++
      }
      lastSubproductIndex--; // Ajustar al último subproducto real

      // Calcular cuántos elementos hay en el paquete (incluyendo el paquete mismo)
      const packageSize = lastSubproductIndex - index + 1

      // Si no hay elementos arriba para intercambiar, salir
      if (index - 1 < 0) return;

      // Extraer el paquete completo (paquete + todos sus subproductos)
      const packageItems = newRows.splice(index, packageSize);

      // Caso especial: si el elemento anterior es parte de otro paquete
      if (index > 0 && (newRows[index - 1].esPaquete || newRows[index - 1].esSubProducto)) {
        // Encontrar el inicio del paquete anterior
        let prevPackageStartIndex = index - 1;
        while (prevPackageStartIndex > 0 && !newRows[prevPackageStartIndex].esPaquete) {
          prevPackageStartIndex--;
        }

        // Insertar antes del paquete anterior
        newRows.splice(prevPackageStartIndex, 0, ...packageItems);
      } else {
        // Insertar antes de la posición anterior (caso normal)
        newRows.splice(index - 1, 0, ...packageItems);
      }

      setProductRows(newRows)
      console.log('Paquete completo movido arriba', newRows)
      return
    }

    // Caso especial: el producto está precedido por un paquete
    if (index > 0 && newRows[index - 1].esSubProducto) {
      // Encontrar el inicio del paquete
      let packageStartIndex = index - 1
      while (packageStartIndex >= 0 && !newRows[packageStartIndex].esPaquete) {
        packageStartIndex--
      }

      // Guardar el producto actual
      const productoActual = newRows[index];

      // Eliminar el producto de su posición actual
      newRows.splice(index, 1);

      // Insertar el producto antes del paquete
      newRows.splice(packageStartIndex, 0, productoActual);

      setProductRows(newRows);
      console.log('Producto movido antes del paquete', newRows);
      return;
    }

    // Caso normal: intercambiar directamente con el elemento anterior
    [newRows[index], newRows[index - 1]] = [newRows[index - 1], newRows[index]];
    setProductRows(newRows);
    console.log('Producto movido arriba', newRows);
  }

  const handleMoveDown = (index: number) => {
    console.log('handleMoveDown', { index, row: productRows[index] })
    if (index === productRows.length - 1) return

    const newRows = [...productRows]
    const currentRow = newRows[index]

    // Si es un subproducto, solo permitir moverlo dentro de su paquete
    if (currentRow.esSubProducto) {
      // Verificar que el siguiente elemento también sea un subproducto del mismo paquete
      if (index + 1 < newRows.length && newRows[index + 1].esSubProducto) {
        [newRows[index], newRows[index + 1]] = [newRows[index + 1], newRows[index]]
        setProductRows(newRows)
        console.log('Subproducto movido abajo dentro del paquete', newRows)
      }
      return
    }

    // Si es un paquete, mover todo el bloque (paquete + subproductos)
    if (currentRow.esPaquete) {
      // Encontrar el final del paquete (último subproducto)
      let lastSubproductIndex = index + 1
      while (lastSubproductIndex < newRows.length && newRows[lastSubproductIndex].esSubProducto) {
        lastSubproductIndex++
      }
      lastSubproductIndex--; // Ajustar al último subproducto real

      // Si no hay elementos abajo para intercambiar, salir
      if (lastSubproductIndex + 1 >= newRows.length) return;

      // Extraer el paquete completo (paquete + todos sus subproductos)
      const packageSize = lastSubproductIndex - index + 1;
      const packageItems = newRows.splice(index, packageSize);

      // Si el siguiente elemento es otro paquete, manejar especialmente
      if (index < newRows.length && newRows[index].esPaquete) {
        // Encontrar el final del siguiente paquete
        let nextPackageLastIndex = index;
        while (nextPackageLastIndex + 1 < newRows.length && newRows[nextPackageLastIndex + 1].esSubProducto) {
          nextPackageLastIndex++;
        }

        // Insertar después del siguiente paquete completo
        newRows.splice(nextPackageLastIndex + 1, 0, ...packageItems);
      } else {
        // Insertar después del siguiente elemento (intercambio simple)
        newRows.splice(index + 1, 0, ...packageItems);
      }

      setProductRows(newRows)
      console.log('Paquete completo movido abajo', newRows)
      return
    }

    // Caso especial: el producto está seguido inmediatamente por un paquete
    if (index + 1 < newRows.length && newRows[index + 1].esPaquete) {
      // Encontrar el fin del paquete
      let paqueteEndIndex = index + 1;
      while (paqueteEndIndex + 1 < newRows.length && newRows[paqueteEndIndex + 1].esSubProducto) {
        paqueteEndIndex++;
      }

      // Guardar el producto actual
      const productoActual = newRows[index];

      // Eliminar el producto de su posición actual
      newRows.splice(index, 1);

      // Insertar el producto después del paquete
      newRows.splice(paqueteEndIndex, 0, productoActual);

      setProductRows(newRows);
      console.log('Producto movido después del paquete', newRows);
      return;
    }

    // Caso normal: intercambiar directamente con el siguiente elemento
    [newRows[index], newRows[index + 1]] = [newRows[index + 1], newRows[index]];
    setProductRows(newRows);
    console.log('Producto movido abajo', newRows);
  }

  const canMoveUp = (index: number): boolean => {
    if (index === 0) return false
    const currentRow = productRows[index]
    const prevRow = productRows[index - 1]

    // Si es un subproducto, solo puede moverse dentro de su paquete
    if (currentRow.esSubProducto) {
      // Buscar el índice del paquete padre
      let parentIndex = index - 1
      while (parentIndex >= 0 && !productRows[parentIndex].esPaquete) {
        parentIndex--
      }
      return parentIndex >= 0 && index > parentIndex + 1
    }

    return true
  }

  /* const canMoveDown = (index: number): boolean => {
    if (index === productRows.length - 1) return false
    const currentRow = productRows[index]
    const nextRow = productRows[index + 1]

    // Si es un subproducto, solo puede moverse si el siguiente también es un subproducto
    if (currentRow.esSubProducto) {
      return nextRow && nextRow.esSubProducto
    }

    return true
  } */

  // Agregar después de los otros useEffect
  useEffect(() => {
    // Cargar listas de precios
    fetch('/api/listas-precios')
      .then(res => res.json())
      .then(data => {
        console.log('Listas de precios cargadas:', data)
        setListasPrecios(data)

        if (data.length > 0) {
          setSelectedListaPrecio(data[0].id)
        }
      })
      .catch(error => {
        console.error('Error al cargar listas de precios:', error)
        toast.error('Error al cargar las listas de precios')
      })
  }, [])

  // Actualizar precios de productos en el formulario al cambiar la lista de precios seleccionada
  useEffect(() => {
    setProductRows(prevRows =>
      prevRows.map(row => {
        const producto = productos.find(p => p.productoId.toString() === row.productoId)

        if (!producto) return row

        const precioEnLista = producto.listasPrecios?.find(
          (lp: ProductoListaPrecio) => lp.listaPrecioId === selectedListaPrecio
        )

        const precioFinal = Number(precioEnLista?.precio || producto.precio || 0)

        // Solo actualiza si el precio NO ha sido editado manualmente
        if (!row.precioEditado && row.precioUnitarioUF !== precioFinal) {
          return {
            ...row,
            precioUnitarioUF: Number(precioFinal.toFixed(2)),
            totalNetoUF: Number((precioFinal * (row.cantidad || 1)).toFixed(2))
          }
        }

        return row
      })
    )
  }, [selectedListaPrecio, productos])

  useEffect(() => {
    // Forzar refresco de filas para que se apliquen los nuevos disabled/readOnly
    setProductRows(rows => [...rows])
  }, [formData.tipoCotizacion, formData.precioProducto, formData.precioTotal])

  const handleAreaChange = (e: SelectChangeEvent<string>) => {
    const areaId = e.target.value ? Number(e.target.value) : null
    setSelectedAreaId(areaId)
    setSelectedArea(areaId ? areas.find(a => a.id === areaId)?.nombre || '' : '')
    setSelectedFamilia('') // Resetear familia cuando cambia el área
  }

  const handleTipoChange = (e: SelectChangeEvent<string>) => {
    setSelectedTipo(e.target.value)
  }

  const handleFamiliaChange = (e: SelectChangeEvent<string>) => {
    setSelectedFamilia(e.target.value)
  }

  useEffect(() => {
    const fetchFilteredProducts = async () => {
      try {
        const url = new URL('/api/productos', window.location.origin)
        url.searchParams.append('page', (productsPage + 1).toString()) // Aseguramos que page sea al menos 1
        url.searchParams.append('limit', '10')
        if (selectedArea) url.searchParams.append('area', selectedArea)
        if (selectedTipo) url.searchParams.append('tipo', selectedTipo)
        if (selectedFamilia) url.searchParams.append('familia', selectedFamilia)
        if (searchTerm) url.searchParams.append('search', searchTerm)

        const response = await fetch(url.toString())
        const data = await response.json()

        setFilteredProductos(data.productos)
        setTotalProductos(data.total)
      } catch (error) {
        console.error('Error al cargar productos filtrados:', error)
        toast.error('Error al cargar los productos')
      }
    }

    if (anchorEl) {
      fetchFilteredProducts()
    }
  }, [anchorEl, productsPage, selectedArea, selectedTipo, selectedFamilia, searchTerm])

  // useEffect para actualizar cantidades cuando cambia sinCantidad
  // Nota: Cuando sinCantidad es true, solo deshabilitamos los campos, no ponemos valores a cero
  useEffect(() => {
    setProductRows(prevRows =>
      prevRows.map(row => ({
        ...row,
        // Mantener los valores originales cuando sinCantidad es true, solo deshabilitar en UI
        cantidad: sinCantidad ? row.cantidad : (row.cantidad || 1),
        totalNetoUF: sinCantidad ? row.totalNetoUF : Number((Number(row.precioUnitarioUF || 0) * Number(row.cantidad || 1)).toFixed(2))
      }))
    )
  }, [sinCantidad])

  // Agregar después de los otros useEffect
  useEffect(() => {
    // Cargar áreas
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
        toast.error('Error al cargar las áreas')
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
          toast.error('Error al cargar las familias')
          setFamilias([])
        })
    } else {
      setFamilias([])
    }
  }, [selectedAreaId])

  // useEffect para abrir el popover automáticamente en la fila nueva
  useEffect(() => {
    if (autoOpenRowId) {
      // Esperar a que la fila esté en el DOM
      setTimeout(() => {
        const targetElement = document.querySelector(`[data-row-id="${autoOpenRowId}"] input`)
        if (targetElement) {
          (targetElement as HTMLElement).focus()
            ; (targetElement as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
          setAutoOpenRowId(null)
        }
      }, 100)
    }
  }, [autoOpenRowId, productRows])

  // Estado para recordar el último valor de notas generado automáticamente
  const [lastAutoNotas, setLastAutoNotas] = useState(getNotasDefault(initialFormData.tipoCotizacion))

  // useEffect para actualizar notas si cambia tipoCotizacion y el usuario no ha editado manualmente
  useEffect(() => {
    const autoNotas = getNotasDefault(formData.tipoCotizacion)
    // Solo actualiza si el valor actual de notas coincide con el último valor generado automáticamente
    if (formData.notas === lastAutoNotas) {
      setFormData(prev => ({ ...prev, notas: autoNotas || '' }))
      setLastAutoNotas(autoNotas || '')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.tipoCotizacion])

  // Al editar el campo notas manualmente, actualizar lastAutoNotas si el valor es diferente
  const handleNotasChange = (value: string) => {
    setFormData(prev => ({ ...prev, notas: value }))
    // Si el usuario edita, no actualizar lastAutoNotas
  }

  useEffect(() => {
    if (formData.tipoCotizacion === 'C' && !formData.alcanceServicio) {
      handleChange('alcanceServicio', `General:\n\n• xx Laboratoristas clase C en obra.\n• xx Ayudante en obra. Considera alimentación para nuestros técnicos en Obra.\n• Oficina móvil en obra (2 container: oficina y para instalación de equipamiento).\n• Camioneta estándar minero y combustible.\n• Equipamiento completo para ensayos de suelo y hormigón.\n• Envío digital de Órdenes de Trabajo y emisión de Informes Oficiales digitales con firma electrónica bajo sistema de acreditación MINVU-INN (LES40, LES41, LES42 y LES44).\n• Trazabilidad digital y almacenamiento de datos, respaldados por protocolos de calidad y seguridad.\n\nImplementación Laboratorio en Obra:\n• Área Hormigón: prensa prensa ensayo a compresión, probetas cilíndricas, cono de Abrams, piscina portátil con calefactor, vibrador portátil, termómetros.\n• Área Suelo: tamices de 3\" a N°200, balanzas (0,1 gr y 1 kg), palas, densímetro nuclear, moldes y pisones Proctor y CBR, horno eléctrico, colinela, lavador de muestras, enrasador, pipetas de 1.000 ml y 250 ml, prensa CBR, piscina portátil para molde de CBR.\n\nCondiciones requeridas por el cliente:\n• Autorizaciones y acreditaciones del personal.\n• Accesos expeditos y seguros, además de protección contra riesgos laborales, actos vandálicos u otros hechos adversos.\n• Provisión de energía eléctrica, iluminación, agua y servicios higiénicos para oficina móvil en obra.\n• Prevencionista de Riesgo.\n• Se considerará Bunker para densímetro nuclear en Casa Matriz, de ser solicitado por el mandante se cotiza construcción y autorización de bunker previa solicitud.\n• Comunicar programación semanal de actividades de laboratorio, de tal manera de asignar al personal de terreno tareas adicionales si correspondiera.`)
    }
  }, [formData.tipoCotizacion])

  return (
    <>
      <Card
        sx={{
          height: 'auto',
          maxHeight: '100%',
          overflow: 'visible'
        }}
      >
        <CardContent
          sx={{
            height: 'auto',
            overflow: 'visible',
            '&:last-child': { pb: 6 }
          }}
        >
          <Grid container spacing={3} sx={{ overflow: 'visible' }}>
            {/* Header con logo y datos de empresa */}
            <Grid item xs={12}>
              <div className='p-6 bg-actionHover rounded'>
                <div className='flex justify-between gap-4 flex-col sm:flex-row'>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    {/* <Logo style={{ height: 48, width: 'auto' }} /> */}
                    <div>
                      <Typography variant='h6' sx={{ fontWeight: 700, mb: 1 }}>
                        PAMPAUSTRAL
                      </Typography>
                      <Typography color='text.primary'>Calle Santa Blanca 51, Chillán – Chile.</Typography>
                      <Typography color='text.primary'>Email: contacto@pampaustral.cl</Typography>
                      <Typography color='text.primary'>+56 42-223 82 90</Typography>
                    </div>
                  </div>
                  <div className='flex flex-col gap-2'>
                    <div className='flex items-center gap-4'>
                      <Typography variant='h5' className='min-is-[95px]'>
                        N° Cotización
                      </Typography>
                      <div className='flex items-center gap-2'>
                        <TextField
                          name='numeroCotizacion'
                          size='small'
                          value={formData.numeroCotizacion}
                          InputProps={{
                            readOnly: true,
                            startAdornment: <InputAdornment position='start'>#</InputAdornment>
                          }}
                        />
                        <Typography>-</Typography>
                        <TextField
                          name='version'
                          size='small'
                          value={formData.version}
                          onChange={(e) => handleChange('version', e.target.value)}
                          inputProps={{
                            maxLength: 2,
                            pattern: '[0-9]*'
                          }}
                          sx={{ width: '60px' }}
                        />
                      </div>
                    </div>
                    <div className='flex items-center gap-2 mb-4'>
                      <Typography sx={{ minWidth: '120px', fontWeight: 500 }} color='text.primary'>
                        Fecha Emisión:
                      </Typography>
                      <TextField
                        label='Fecha Emisión'
                        type='date'
                        value={fechaEmision.toISOString().slice(0, 10)}
                        onChange={e => setFechaEmision(new Date(e.target.value))}
                        InputLabelProps={{ shrink: true }}
                        size='small'
                        sx={{ minWidth: 150 }}
                      />
                    </div>
                    <div className='flex items-center gap-2'>
                      <Typography sx={{ minWidth: '120px', fontWeight: 500 }} color='text.primary'>
                        Fecha Vencimiento:
                      </Typography>
                      <TextField
                        label='Fecha Vencimiento'
                        type='date'
                        value={fechaVencimiento.toISOString().slice(0, 10)}
                        onChange={e => setFechaVencimiento(new Date(e.target.value))}
                        InputLabelProps={{ shrink: true }}
                        size='small'
                        sx={{ minWidth: 150 }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </Grid>

            {/* Campos principales */}
            <Grid item xs={12}>
              <Grid container spacing={3}>
                {/* Contacto con búsqueda y detalles */}
                <Grid item xs={12} md={6}>
                  <Autocomplete
                    fullWidth
                    size='small'
                    options={contactos}
                    getOptionLabel={option => `${option.nombre} - ${option.cargo}`}
                    renderInput={params => (
                      <TextField
                        {...params}
                        label='Buscar Contacto'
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
                      <Box component='li' {...props} key={option.contactId}>
                        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                          <Typography variant='body1'>
                            {option.nombre}
                          </Typography>
                          <Typography variant='caption' color='text.secondary'>
                            {option.empresa || 'Sin empresa'} - {option.cargo}
                          </Typography>
                          <Typography variant='caption' color='text.secondary'>
                            {option.email}
                          </Typography>
                        </Box>
                      </Box>
                    )}
                    filterOptions={(options, { inputValue }) => {
                      const searchTerms = inputValue.toLowerCase().split(' ')

                      return options.filter(option => {
                        const searchableText =
                          `${option.nombre} ${option.cargo} ${option.email} ${option.telefono1} ${option.empresa || ''}`.toLowerCase()

                        return searchTerms.every(term => searchableText.includes(term))
                      })
                    }}
                    onChange={(_, newValue) => {
                      if (newValue && newValue.contactId) {
                        const contactoData = {
                          contactId: Number(newValue.contactId),
                          nombre: newValue.nombre,
                          cargo: newValue.cargo || 'Sin cargo',
                          email: newValue.email || '',
                          telefono1: newValue.telefono1 || '',
                          empresa: newValue.empresa || 'Sin empresa'
                        }

                        updateFormData({
                          contacto: contactoData,
                          contactId: contactoData.contactId
                        })
                      } else {
                        updateFormData({
                          contacto: null,
                          contactId: null
                        })
                      }
                    }}
                    isOptionEqualToValue={(option, value) => option.contactId === value.contactId}
                    value={
                      formData.contacto && formData.contactId
                        ? {
                          contactId: formData.contactId,
                          nombre: formData.contacto.nombre,
                          cargo: formData.contacto.cargo || 'Sin cargo',
                          email: formData.contacto.email || '',
                          telefono1: formData.contacto.telefono1 || '',
                          empresa: formData.contacto.empresa || 'Sin empresa'
                        }
                        : null
                    }
                  />

                  {/* Detalles del contacto seleccionado */}
                  {formData.contacto && (
                    <Box sx={{ mt: 2, position: 'relative' }}>
                      <IconButton
                        size='small'
                        onClick={() => updateFormData({ contacto: null })}
                        sx={{
                          position: 'absolute',
                          right: 0,
                          top: 0,
                          color: 'text.secondary'
                        }}
                      >
                        <DeleteIcon />
                      </IconButton>
                      <div className='flex flex-col gap-2'>
                        <Typography sx={{ fontWeight: 500 }}>
                          {formData.contacto.nombre}
                        </Typography>
                        <Typography>
                          {formData.contacto.cargo} - {formData.contacto.empresa || 'Sin empresa'}
                        </Typography>
                        <Typography>
                          {formData.contacto.email}
                        </Typography>
                      </div>
                    </Box>
                  )}
                </Grid>

                {/* Espacio para información de facturación fija */}
                <Grid item xs={12} md={6}>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <div className='flex flex-col gap-2 text-right'>
                      <Typography sx={{ fontWeight: 'bold' }}>Emisión de Órden de Compra o Transferencia</Typography>
                      <Typography>Nombre: Sociedad Laboratorio Pampa Austral Ltda.</Typography>
                      <Typography>Rut: 77.390.460-K</Typography>
                      <Typography>Dirección: Calle Santa Blanca N° 51, Chillán. Región de Ñuble, Chile</Typography>
                      <Typography>Cuenta Corriente: 220-02813-03, Banco de Chile.</Typography>
                    </div>
                  </Box>
                </Grid>
              </Grid>
            </Grid>

            {/* Segunda fila: Tipo de Cotización, Lista de Precios y Forma de Pago */}
            <Grid item xs={12}>
              <Grid container spacing={3}>
                <Grid item xs={12} md={4}>
                  <FormControl fullWidth error={validationErrors.tipoCotizacion}>
                    <InputLabel id='tipo-cotizacion-label' required>
                      Tipo de Cotización
                    </InputLabel>
                    <Select
                      label='Tipo de Cotización'
                      value={formData.tipoCotizacion}
                      onChange={e => {
                        const nuevoTipo = e.target.value as TipoCotizacion
                        handleChange('tipoCotizacion', nuevoTipo)
                        setValidationErrors({ ...validationErrors, tipoCotizacion: false })

                        // Configurar "Precio total" por defecto para tipos B, C y D
                        if (nuevoTipo === 'B' || nuevoTipo === 'C' || nuevoTipo === 'D') {
                          // Para tipos B, C y D usar precio total por defecto
                          updateFormData({
                            precioProducto: false,
                            precioTotal: true
                          })
                        } else if (nuevoTipo === 'A') {
                          // Para tipo A se mantiene "Precio por producto" por defecto
                          updateFormData({
                            precioProducto: true,
                            precioTotal: false
                          })
                        }
                      }}
                    >
                      <MenuItem key='A' value='A'>Valores Unitarios</MenuItem>
                      <MenuItem key='B' value='B'>EMS</MenuItem>
                      <MenuItem key='C' value='C'>Mensual</MenuItem>
                      <MenuItem key='D' value='D'>Genérica</MenuItem>
                    </Select>
                    {validationErrors.tipoCotizacion && <FormHelperText>Este campo es requerido</FormHelperText>}
                  </FormControl>
                </Grid>

                <Grid item xs={12} md={4}>
                  <FormControl fullWidth>
                    <InputLabel id='lista-precios-label'>Lista de Precios</InputLabel>
                    <Select
                      labelId='lista-precios-label'
                      label='Lista de Precios'
                      value={selectedListaPrecio || ''}
                      onChange={e => {
                        const value = e.target.value

                        setSelectedListaPrecio(value ? Number(value) : null)
                      }}
                    >
                      {listasPrecios.map(lista => (
                        <MenuItem key={lista.id} value={lista.id}>
                          {lista.nombre}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} md={4}>
                  <FormControl fullWidth>
                    <InputLabel id='forma-pago-label'>Forma de Pago</InputLabel>
                    <Select
                      labelId='forma-pago-label'
                      label='Forma de Pago'
                      value={formData.formaPago}
                      onChange={e => handleChange('formaPago', e.target.value)}
                    >

                      <MenuItem key='CONTADO' value='CONTADO'>Contado</MenuItem>
                      <MenuItem key='CREDITO_30' value='CREDITO_30'>Crédito 30 días</MenuItem>
                      <MenuItem key='CREDITO_60' value='CREDITO_60'>Crédito 60 días</MenuItem>
                      <MenuItem key='CREDITO_90' value='CREDITO_90'>Crédito 90 días</MenuItem>
                    </Select>
                    <Typography
                      variant='caption'
                      sx={{
                        mt: 1,
                        color: 'text.secondary',
                        fontStyle: 'italic'
                      }}
                    >
                      Métodos de pago: Transferencia, Tarjetas vía flow.cl, solicitar link
                    </Typography>
                  </FormControl>
                </Grid>
              </Grid>
            </Grid>

            {/* Tercera fila: Nombre del Proyecto, Empresa, Ubicación */}
            <Grid item xs={12}>
              <Grid container spacing={3}>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    required
                    label='Nombre del Proyecto'
                    value={formData.nombreProyecto}
                    onChange={e => {
                      handleChange('nombreProyecto', e.target.value)
                      setValidationErrors({ ...validationErrors, nombreProyecto: false })
                    }}
                    error={validationErrors.nombreProyecto}
                    helperText={validationErrors.nombreProyecto ? 'Este campo es requerido' : ''}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    label='Empresa'
                    value={formData.empresa}
                    onChange={e => {
                      handleChange('empresa', e.target.value)
                    }}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    required
                    label='Ubicación'
                    value={formData.ubicacion}
                    onChange={e => {
                      handleChange('ubicacion', e.target.value)
                      setValidationErrors({ ...validationErrors, ubicacion: false })
                    }}
                    error={validationErrors.ubicacion}
                    helperText={validationErrors.ubicacion ? 'Este campo es requerido' : ''}
                  />
                </Grid>
              </Grid>
            </Grid>

            {/* Información adicional para EMS */}
            {formData.tipoCotizacion === 'B' && (
              <Grid item xs={12}>
                <Card sx={{ bgcolor: 'action.hover', p: 2 }}>
                  <CardContent>
                    <Typography variant='h6' gutterBottom>
                      Información EMS
                    </Typography>
                    <TextField
                      fullWidth
                      label='Superficie'
                      value={formData.superficieEMS}
                      onChange={e => handleChange('superficieEMS', e.target.value)}
                      inputProps={{ maxLength: 500 }}
                      sx={{ mb: 2, '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                    />
                    <TextField
                      fullWidth
                      multiline
                      rows={3}
                      label='Antecedentes'
                      value={formData.antecedentesEMS}
                      onChange={e => handleChange('antecedentesEMS', e.target.value)}
                      inputProps={{ maxLength: 500 }}
                      sx={{ '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                    />
                  </CardContent>
                </Card>
              </Grid>
            )}

            {/* Información adicional para MENSUAL */}
            {formData.tipoCotizacion === 'C' && (
              <Grid item xs={12}>
                <Card sx={{ bgcolor: 'action.hover', p: 2 }}>
                  <CardContent>
                    <Typography variant='h6' gutterBottom>
                      Información Mensual
                    </Typography>
                    <TextField
                      fullWidth
                      label='Duración'
                      value={formData.duracionMensual}
                      onChange={e => handleChange('duracionMensual', e.target.value)}
                      inputProps={{ maxLength: 500 }}
                      sx={{ mb: 2, '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                    />
                    <TextField
                      fullWidth
                      label='Jornada Laboral y Horario'
                      value={formData.jornadaMensual}
                      onChange={e => handleChange('jornadaMensual', e.target.value)}
                      inputProps={{ maxLength: 500 }}
                      sx={{ mb: 2, '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                    />
                    <TextField
                      fullWidth
                      multiline
                      rows={3}
                      label='Antecedentes'
                      value={formData.antecedentesMensual}
                      onChange={e => handleChange('antecedentesMensual', e.target.value)}
                      inputProps={{ maxLength: 500 }}
                      sx={{ mb: 2, '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                    />
                    <TextField
                      fullWidth
                      multiline
                      rows={10}
                      label='Alcance del servicio'
                      value={formData.alcanceServicio || ''}
                      onChange={e => handleChange('alcanceServicio', e.target.value)}
                      placeholder='Describa el alcance del servicio...'
                      sx={{ '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                    />
                  </CardContent>
                </Card>
              </Grid>
            )}


            {/* Detalles de la Cotización o Texto General */}
            {formData.tipoCotizacion === 'D' ? (
              <Grid item xs={12} sx={{ mt: 8 }}>
                <Typography
                  variant='h6'
                  sx={{
                    fontWeight: 500,
                    color: 'text.secondary',
                    textTransform: 'none',
                    borderBottom: '1px solid',
                    borderColor: 'primary.main',
                    pb: 1,
                    mb: 2
                  }}
                >
                  Información de la Cotización:
                </Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  label='Antecedentes'
                  value={formData.antecedentesGeneral || ''}
                  onChange={e => handleChange('antecedentesGeneral', e.target.value)}
                  placeholder='Ingrese los antecedentes...'
                  inputProps={{ maxLength: 500 }}
                  sx={{ mb: 2, '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                />
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  label='Plazo de Entrega'
                  value={formData.plazoEntregaGeneral || ''}
                  onChange={e => handleChange('plazoEntregaGeneral', e.target.value)}
                  placeholder='Ingrese el plazo de entrega...'
                  inputProps={{ maxLength: 500 }}
                  sx={{ mb: 2, '& .MuiOutlinedInput-root': { backgroundColor: 'background.paper' } }}
                />
                <TextField
                  fullWidth
                  multiline
                  rows={12}
                  label='Texto General'
                  value={formData.textoGeneral || ''}
                  onChange={e => handleChange('textoGeneral', e.target.value)}
                  placeholder='Ingrese el texto general de la cotización'
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      backgroundColor: 'background.paper'
                    }
                  }}
                />
              </Grid>
            ) : (
              // Aquí va TODO el bloque original de Detalle Servicios Solicitados (incluyendo título, switch, tabla, botón, etc.)
              <Grid item xs={12} sx={{ mt: 8 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
                  <Typography
                    variant='h6'
                    sx={{
                      fontWeight: 500,
                      color: 'text.secondary',
                      textTransform: 'none',
                      borderBottom: '1px solid',
                      borderColor: 'primary.main',
                      pb: 1
                    }}
                  >
                    Detalle Servicios Solicitados:
                  </Typography>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={sinCantidad}
                        onChange={(e) => setSinCantidad(e.target.checked)}
                        size="small"
                      />
                    }
                    label="Sin cantidad"
                  />
                </Box>

                {(formData.tipoCotizacion === 'B' || formData.tipoCotizacion === 'C') && (
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
                    <FormControl>
                      <RadioGroup
                        row
                        value={formData.precioProducto}
                        onChange={e => {
                          const porProducto = e.target.value === 'true'

                          updateFormData({
                            precioTotal: !porProducto, // true si es precio total, false si es por producto
                            precioProducto: porProducto // true si es por producto, false si es precio total
                          })
                        }}
                      >
                        <FormControlLabel value={true} control={<Radio size='small' />} label='Precio por producto' />
                        <FormControlLabel value={false} control={<Radio size='small' />} label='Precio total' />
                      </RadioGroup>
                    </FormControl>
                  </Box>
                )}

                {productRows.map((row, index) => (
                  <Grid
                    container
                    spacing={2}
                    key={row.id}
                    sx={{
                      mb: 2,
                      p: 2,
                      backgroundColor: 'background.paper',
                      borderRadius: '4px',
                      border: '1px solid',
                      borderColor: 'divider',
                      position: 'relative',
                      ...(row.esSubProducto && {
                        ml: 4,
                        width: 'calc(100% - 32px)',
                        '&::before': {
                          content: '""',
                          position: 'absolute',
                          left: -16,
                          top: '50%',
                          width: 16,
                          height: 1,
                          backgroundColor: '#000',
                          opacity: 0,
                          pointerEvents: 'none'
                        },
                        '&::after': {
                          content: '""',
                          position: 'absolute',
                          left: -16,
                          top: -24,
                          width: 1,
                          height: 'calc(100% + 48px)',
                          backgroundColor: '#000',
                          opacity: 0,
                          pointerEvents: 'none',
                          display:
                            index < productRows.length - 1 && productRows[index + 1]?.esSubProducto ? 'block' : 'none'
                        }
                      })
                    }}
                  >
                    <Grid item xs={12} md={3}>
                      <div ref={el => { servicioAnchorRefs.current[index] = el; }} style={{ width: '100%' }}>
                        <TextField
                          label='Servicio / Ensayo'
                          size='small'
                          fullWidth
                          value={row.servicio}
                          InputLabelProps={{ shrink: !!row.servicio }}
                          onClick={() => {
                            setActiveRowIndex(index)
                            setAnchorEl(servicioAnchorRefs.current[index])
                            setLoadingProductos(true)
                            setProductsPage(0)
                            setSearchTerm('')
                            setSelectedArea('')
                            setSelectedTipo('')
                            setSelectedFamilia('')
                            setShowOnlyPaquetes(false)
                            filterProducts('', '', '', '')
                            setLoadingProductos(false)
                          }}
                          InputProps={{
                            readOnly: true,
                            endAdornment: (
                              <InputAdornment position='end'>
                                <IconButton size='small' onClick={e => {
                                  e.stopPropagation()
                                  setActiveRowIndex(index)
                                  setAnchorEl(servicioAnchorRefs.current[index])
                                  setLoadingProductos(true)
                                  setProductsPage(0)
                                  setSearchTerm('')
                                  setSelectedArea('')
                                  setSelectedTipo('')
                                  setSelectedFamilia('')
                                  setShowOnlyPaquetes(false)
                                  filterProducts('', '', '', '')
                                  setLoadingProductos(false)
                                }}>
                                  <i className='ri-search-line' />
                                </IconButton>
                              </InputAdornment>
                            )
                          }}
                        />
                      </div>
                    </Grid>

                    <Grid item xs={12} md={1}>
                      <TextField
                        fullWidth
                        size='small'
                        label='Área'
                        value={row.area || ''}
                        disabled
                        InputProps={{
                          readOnly: true
                        }}
                      />
                    </Grid>

                    <Grid item xs={12} md={3}>
                      <TextField
                        fullWidth
                        size='small'
                        label='Descripción'
                        value={row.descripcion || ''}
                        onChange={e => {
                          console.log('onChange triggered for descripcion:', { index, value: e.target.value, rowId: row.id, esSubProducto: row.esSubProducto })
                          handleDescripcionChange(index, e.target.value)
                        }}
                        onClick={e => {
                          console.log('onClick triggered for descripcion:', { index, rowId: row.id, esSubProducto: row.esSubProducto })
                        }}
                        onFocus={e => {
                          console.log('onFocus triggered for descripcion:', { index, rowId: row.id, esSubProducto: row.esSubProducto })
                        }}
                        multiline
                        maxRows={4}
                        placeholder='Ingrese una descripción...'
                      />
                    </Grid>

                    <Grid item xs={12} md={1}>
                      <TextField
                        fullWidth
                        size='small'
                        type='number'
                        label='Cantidad'
                        value={row.cantidad}
                        onChange={e => {
                          console.log('onChange triggered for cantidad:', { index, value: e.target.value, rowId: row.id, esSubProducto: row.esSubProducto })
                          handleCantidadChange(index, Number(e.target.value))
                        }}
                        onClick={e => {
                          console.log('onClick triggered for cantidad:', { index, rowId: row.id, esSubProducto: row.esSubProducto })
                        }}
                        onFocus={e => {
                          console.log('onFocus triggered for cantidad:', { index, rowId: row.id, esSubProducto: row.esSubProducto })
                        }}
                        inputProps={{ min: 0 }}
                        disabled={sinCantidad}
                      />
                    </Grid>

                    <Grid item xs={12} md={2}>
                      <TextField
                        fullWidth
                        size='small'
                        type='number'
                        label='Precio Unitario UF'
                        value={row.precioUnitarioUF}
                        onChange={e => handlePrecioChange(index, Number(e.target.value))}
                        InputProps={{
                          startAdornment: <InputAdornment position='start'>UF</InputAdornment>,
                          readOnly:
                            row.esSubProducto === true ||
                            !formData.precioProducto
                        }}
                        disabled={
                          row.esSubProducto === true ||
                          !formData.precioProducto
                        }
                      />
                    </Grid>

                    <Grid item xs={12} md={2}>
                      <TextField
                        fullWidth
                        size='small'
                        disabled
                        label='Total Neto UF'
                        value={(row.totalNetoUF || 0).toFixed(2)}
                        InputProps={{
                          startAdornment: <InputAdornment position='start'>UF</InputAdornment>,
                          readOnly: true
                        }}
                      />
                    </Grid>

                    {/* Botones de acción */}
                    <Grid item xs={12} md={1} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      {/* Botones de acción para productos normales y subproductos */}
                      {!row.esPaquete && (
                        <>
                          <IconButton
                            size='small'
                            onClick={() => handleMoveUp(index)}
                          >
                            <i className='ri-arrow-up-s-line' />
                          </IconButton>
                          <IconButton
                            size='small'
                            onClick={() => handleMoveDown(index)}
                          >
                            <i className='ri-arrow-down-s-line' />
                          </IconButton>
                          <IconButton
                            size='small'
                            onClick={() => handleDeleteRow(index)}
                            sx={{ color: 'error.main' }}
                          >
                            <i className='ri-delete-bin-line' />
                          </IconButton>
                        </>
                      )}
                      {/* Botón especial solo para paquetes */}
                      {row.esPaquete && (
                        <>
                          <IconButton
                            size='small'
                            onClick={() => handleMoveUp(index)}
                          >
                            <i className='ri-arrow-up-s-line' />
                          </IconButton>
                          <IconButton
                            size='small'
                            onClick={() => handleMoveDown(index)}
                          >
                            <i className='ri-arrow-down-s-line' />
                          </IconButton>
                          <IconButton
                            size='small'
                            onClick={() => handleDeleteRow(index)}
                            sx={{ color: 'error.main' }}
                          >
                            <i className='ri-delete-bin-line' />
                          </IconButton>
                          <Tooltip title="Agregar producto a paquete">
                            <IconButton
                              sx={{
                                backgroundColor: 'primary.main',
                                color: 'white',
                                borderRadius: '50%',
                                width: 40,
                                height: 40,
                                ml: 1,
                                '&:hover': { backgroundColor: 'primary.dark' }
                              }}
                              onClick={() => {
                                // Limpiar todos los filtros antes de abrir el popover
                                setSelectedTipo('');
                                setShowOnlyPaquetes(false);
                                setSearchTerm('');
                                setSelectedArea('');
                                setSelectedAreaId(null);
                                setSelectedFamilia('');
                                setProductsPage(0); // Resetear el paginador
                                filterProducts('', '', '', '');

                                // Encontrar el final de los subproductos del paquete actual
                                let insertIndex = index + 1;
                                while (insertIndex < productRows.length && productRows[insertIndex].esSubProducto) {
                                  insertIndex++;
                                }

                                // Obtener el paqueteId del paquete padre
                                const paqueteId = Number(row.productoId);

                                // Agregar una fila vacía como subproducto al final del paquete
                                const newProductRow = {
                                  id: generateUniqueId(),
                                  productoId: '0',
                                  servicio: '',
                                  descripcion: '',
                                  cantidad: 1,
                                  precioUnitarioUF: 0,
                                  totalNetoUF: 0,
                                  area: '',
                                  esSubProducto: true,
                                  subproductos: [],
                                  paqueteId // Asignar el paqueteId correctamente (como number)
                                }
                                const newRows = [...productRows]
                                newRows.splice(insertIndex, 0, newProductRow)
                                setProductRows(newRows)
                                setTimeout(() => {
                                  setActiveRowIndex(insertIndex)
                                  setAnchorEl(servicioAnchorRefs.current[insertIndex])
                                }, 100)
                              }}
                            >
                              <i className='ri-add-line' style={{ fontSize: 20 }} />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                    </Grid>
                  </Grid>
                ))}

                <Button
                  variant='outlined'
                  onClick={handleAddRow}
                  startIcon={<i className='ri-add-line' />}
                  sx={{ mt: 2 }}
                >
                  Agregar Producto
                </Button>
              </Grid>
            )}



            {/* Totales */}
            <Grid item xs={12}>
              <div className='flex justify-end'>
                <div className='min-w-[300px]'>
                  {formData.tipoCotizacion === 'D' ? (
                    <>
                      <div className='flex justify-between mb-2'>
                        <Typography>Total Neto:</Typography>
                        <TextField
                          size='small'
                          type='number'
                          value={formData.subtotal || ''}
                          onChange={e => {
                            const subtotal = parseFloat(e.target.value) || 0
                            const descuento = Number(formData.descuento || 0)
                            const baseImponible = subtotal - descuento
                            const impuesto = baseImponible * 0.19
                            const total = baseImponible + impuesto
                            updateFormData({
                              subtotal: Number(subtotal.toFixed(2)),
                              impuesto: Number(impuesto.toFixed(2)),
                              total: Number(total.toFixed(2))
                            })
                          }}
                          InputProps={{
                            startAdornment: <InputAdornment position='start'>UF</InputAdornment>
                          }}
                          sx={{ width: '150px' }}
                        />
                      </div>
                      <div className='flex justify-between mb-2'>
                        <Typography>Descuento:</Typography>
                        <TextField
                          size='small'
                          type='number'
                          value={formData.descuento ?? ''}
                          onChange={e => {
                            const value = e.target.value
                            if (value === '' || value === null) {
                              const subtotal = Number(formData.subtotal || 0)
                              const baseImponible = subtotal
                              const impuesto = baseImponible * 0.19
                              const total = baseImponible + impuesto
                              updateFormData({
                                descuento: 0,
                                impuesto: Number(impuesto.toFixed(2)),
                                total: Number(total.toFixed(2))
                              })
                            } else {
                              const descuentoValue = parseFloat(value)
                              if (!isNaN(descuentoValue) && descuentoValue >= 0) {
                                const subtotal = Number(formData.subtotal || 0)
                                const baseImponible = subtotal - descuentoValue
                                const impuesto = baseImponible * 0.19
                                const total = baseImponible + impuesto
                                updateFormData({
                                  descuento: Number(descuentoValue.toFixed(2)),
                                  impuesto: Number(impuesto.toFixed(2)),
                                  total: Number(total.toFixed(2))
                                })
                              }
                            }
                          }}
                          onBlur={e => {
                            const value = parseFloat(e.target.value) || 0
                            const subtotal = Number(formData.subtotal || 0)
                            const baseImponible = subtotal - value
                            const impuesto = baseImponible * 0.19
                            const total = baseImponible + impuesto
                            updateFormData({
                              descuento: Number(value.toFixed(2)),
                              impuesto: Number(impuesto.toFixed(2)),
                              total: Number(total.toFixed(2))
                            })
                          }}
                          InputProps={{
                            startAdornment: <InputAdornment position='start'>UF</InputAdornment>
                          }}
                          inputProps={{
                            min: 0,
                            step: 0.01
                          }}
                          sx={{ width: '150px' }}
                        />
                      </div>
                      <div className='flex justify-between mb-2'>
                        <Typography>IVA (19%):</Typography>
                        <Typography>UF {formData.impuesto?.toFixed(2) || '0.00'}</Typography>
                      </div>
                      <Divider className='my-2' />
                      <div className='flex justify-between'>
                        <Typography variant='h6'>Total:</Typography>
                        <Typography variant='h6'>UF {formData.total?.toFixed(2) || '0.00'}</Typography>
                      </div>
                    </>
                  ) : (
                    formData.precioTotal ? (
                      <>
                        <div className='flex justify-between mb-2'>
                          <Typography>Total Neto:</Typography>
                          <TextField
                            size='small'
                            type='number'
                            value={formData.subtotal || ''}
                            onChange={e => {
                              const subtotal = parseFloat(e.target.value) || 0
                              const descuento = Number(formData.descuento || 0)
                              const baseImponible = subtotal - descuento
                              const impuesto = baseImponible * 0.19
                              const total = baseImponible + impuesto
                              updateFormData({
                                subtotal: Number(subtotal.toFixed(2)),
                                impuesto: Number(impuesto.toFixed(2)),
                                total: Number(total.toFixed(2))
                              })
                            }}
                            InputProps={{
                              startAdornment: <InputAdornment position='start'>UF</InputAdornment>
                            }}
                            sx={{ width: '150px' }}
                          />
                        </div>
                        <div className='flex justify-between mb-2'>
                          <Typography>Descuento:</Typography>
                          <TextField
                            size='small'
                            type='number'
                            value={formData.descuento ?? ''}
                            onChange={e => {
                              const value = e.target.value
                              if (value === '' || value === null) {
                                const subtotal = Number(formData.subtotal || 0)
                                const baseImponible = subtotal
                                const impuesto = baseImponible * 0.19
                                const total = baseImponible + impuesto
                                updateFormData({
                                  descuento: 0,
                                  impuesto: Number(impuesto.toFixed(2)),
                                  total: Number(total.toFixed(2))
                                })
                              } else {
                                const descuentoValue = parseFloat(value)
                                if (!isNaN(descuentoValue) && descuentoValue >= 0) {
                                  const subtotal = Number(formData.subtotal || 0)
                                  const baseImponible = subtotal - descuentoValue
                                  const impuesto = baseImponible * 0.19
                                  const total = baseImponible + impuesto
                                  updateFormData({
                                    descuento: Number(descuentoValue.toFixed(2)),
                                    impuesto: Number(impuesto.toFixed(2)),
                                    total: Number(total.toFixed(2))
                                  })
                                }
                              }
                            }}
                            onBlur={e => {
                              const value = parseFloat(e.target.value) || 0
                              const subtotal = Number(formData.subtotal || 0)
                              const baseImponible = subtotal - value
                              const impuesto = baseImponible * 0.19
                              const total = baseImponible + impuesto
                              updateFormData({
                                descuento: Number(value.toFixed(2)),
                                impuesto: Number(impuesto.toFixed(2)),
                                total: Number(total.toFixed(2))
                              })
                            }}
                            InputProps={{
                              startAdornment: <InputAdornment position='start'>UF</InputAdornment>
                            }}
                            inputProps={{
                              min: 0,
                              step: 0.01
                            }}
                            sx={{ width: '150px' }}
                          />
                        </div>
                        <div className='flex justify-between mb-2'>
                          <Typography>IVA (19%):</Typography>
                          <Typography>UF {formData.impuesto?.toFixed(2) || '0.00'}</Typography>
                        </div>
                        <Divider className='my-2' />
                        <div className='flex justify-between'>
                          <Typography variant='h6'>Total:</Typography>
                          <Typography variant='h6'>UF {formData.total?.toFixed(2) || '0.00'}</Typography>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className='flex justify-between mb-2'>
                          <Typography>Subtotal:</Typography>
                          <Typography>UF {formatUF(subtotal)}</Typography>
                        </div>
                        <div className='flex justify-between mb-2'>
                          <Typography>Descuento:</Typography>
                          <TextField
                            size='small'
                            type='number'
                            value={formData.descuento ?? ''}
                            onChange={e => {
                              const value = e.target.value
                              // Permitir valores vacíos y valores mientras se escribe
                              if (value === '' || value === null) {
                                updateFormData({ descuento: 0 })
                              } else {
                                const descuentoValue = parseFloat(value)
                                if (!isNaN(descuentoValue) && descuentoValue >= 0) {
                                  updateFormData({
                                    descuento: Number(descuentoValue.toFixed(2))
                                  })
                                }
                              }
                            }}
                            onBlur={e => {
                              // Al perder el foco, asegurar formato correcto
                              const value = parseFloat(e.target.value) || 0
                              updateFormData({
                                descuento: Number(value.toFixed(2))
                              })
                            }}
                            InputProps={{
                              startAdornment: <InputAdornment position='start'>UF</InputAdornment>
                            }}
                            inputProps={{
                              min: 0,
                              step: 0.01
                            }}
                            sx={{ width: '150px' }}
                          />
                        </div>
                        <div className='flex justify-between mb-2'>
                          <Typography>IVA (19%):</Typography>
                          <Typography>UF {formatUF(impuesto)}</Typography>
                        </div>
                        <Divider className='my-2' />
                        <div className='flex justify-between'>
                          <Typography variant='h6'>Total:</Typography>
                          <Typography variant='h6'>UF {formatUF(total)}</Typography>
                        </div>
                      </>
                    ))}
                </div>
              </div>
            </Grid>

            {/* Campo de Plazo de Entrega solo para EMS */}
            {formData.tipoCotizacion === 'B' && (
              <Grid item xs={12} sx={{ mt: 4 }}>
                <Typography
                  variant='h6'
                  sx={{
                    mb: 1,
                    fontWeight: 500,
                    color: 'text.secondary',
                    textTransform: 'none',
                    borderBottom: '1px solid',
                    borderColor: 'primary.main',
                    pb: 1
                  }}
                >
                  Plazo de Entrega:
                </Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={2}
                  placeholder='Ingrese el plazo de entrega...'
                  value={formData.plazoEntregaEMS || ''}
                  onChange={e => handleChange('plazoEntregaEMS', e.target.value)}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      backgroundColor: 'background.paper'
                    }
                  }}
                />
              </Grid>
            )}

            {/* Campo de Observaciones */}
            <Grid item xs={12} sx={{ mt: 6 }}>
              <Typography
                variant='h6'
                sx={{
                  mb: 2,
                  fontWeight: 500,
                  color: 'text.secondary',
                  textTransform: 'none',
                  borderBottom: '1px solid',
                  borderColor: 'primary.main',
                  pb: 1
                }}
              >
                Observaciones:
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={4}
                placeholder='Ingrese aquí cualquier observación o nota adicional para la cotización...'
                value={formData.observaciones}
                onChange={e => handleChange('observaciones', e.target.value)}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    backgroundColor: 'background.paper'
                  }
                }}
              />
            </Grid>

            {/* Campo de Notas */}
            <Grid item xs={12} sx={{ mt: 6 }}>
              <Typography
                variant='h6'
                sx={{
                  mb: 2,
                  fontWeight: 500,
                  color: 'text.secondary',
                  textTransform: 'none',
                  borderBottom: '1px solid',
                  borderColor: 'primary.main',
                  pb: 1
                }}
              >
                Notas:
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={12}
                value={formData.notas}
                onChange={e => handleNotasChange(e.target.value)}
                placeholder={formData.tipoCotizacion === 'A' ? `(1) Valores unitarios Neto (sin IVA incluido)

(2) Adicionales en Terreno (contra evento):
• Km Adicional: 0,02 UF
• Costo adicional del Laboratorista por hora: 1,7 UF - (Se considera una permanencia máxima de 1 hora en obra)
• Jornada completa de Laboratorista (8 horas): 8.4 UF
• Recargos por jornadas extraordinarias (aplicables a todos los ítems cotizados):
  - 50% Adicional: Lunes a jueves desde 18:00 a 21:00 horas, viernes 14:00 a 21:00 horas.
  - 100% Adicional: Sábado, Domingo o Festivo.

(3) Adicionales relacionados a los Informes de Laboratorio:
• Copia digital adicional: 0.15 UF neto
• Anexo de Informe: 0.42 UF neto - Sin costo si la modificación es responsabilidad del Laboratorio Pampa Austral.
• Informe con firma y timbres físicos: 0.58 UF neto

(4) Requisitos adicionales: Todo requerimiento especial como certificaciones, acreditaciones de personal, normativas, reglamentos o exigencias de seguridad y medioambiente, debe informarse previamente para su evaluación y nueva cotización si corresponde.

(5) En caso de que durante la ejecución del servicio se requiera la realización de ensayos no contemplados expresamente en la presente cotización y solicitados por el Cliente, éstos serán facturados conforme al arancel vigente del Laboratorio Pampa Austral Ltda., aplicable a la fecha de su ejecución.` : ''}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    backgroundColor: 'background.paper'
                  }
                }}
              />
            </Grid>


          </Grid>
          <Grid
            container
            spacing={2}
            sx={{
              mt: 4,
              justifyContent: 'center',
              '& .MuiButton-root': {
                minWidth: '120px',
                maxWidth: '150px'
              }
            }}
          >
            <Grid item>
              <Button variant='contained' color='primary' onClick={handlePreview} sx={{ mr: 2 }}>
                Guardar y Visualizar
              </Button>
            </Grid>
            <Grid item>
              <Button color='error' variant='outlined' onClick={() => router.back()}>
                Cancelar
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Popover fuera del map */}
      <Popover
        open={Boolean(anchorEl) && activeRowIndex !== null}
        anchorEl={anchorEl}
        onClose={handleClosePopover}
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
            placeholder='Buscar por nombre, descripción o norma...'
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
          <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
            <FormControl size='small' fullWidth>
              <InputLabel shrink>Área</InputLabel>
              <Select
                value={selectedAreaId?.toString() || ''}
                label='Área'
                onChange={handleAreaChange}
                displayEmpty
                renderValue={selected => selected === '' ? 'Todas' : areas.find(a => a.id.toString() === selected)?.nombre || ''}
              >
                <MenuItem key='todas-areas' value=''>Todas</MenuItem>
                {areas.map(area => (
                  <MenuItem key={area.id} value={area.id}>
                    {area.nombre}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size='small' fullWidth>
              <InputLabel shrink>Tipo</InputLabel>
              <Select
                key={anchorEl ? 'open' : 'closed'}
                value={selectedTipo}
                label='Tipo'
                onChange={handleTipoChange}
                displayEmpty
                renderValue={selected => selected === '' ? 'Todos' : selected}
              >
                <MenuItem key='todos-tipos' value=''>Todos</MenuItem>
                {tipos.map(tipo => (
                  <MenuItem key={tipo} value={tipo}>
                    {tipo}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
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
                <MenuItem key='todas-familias' value=''>Todas</MenuItem>
                {familias.map(familia => (
                  <MenuItem key={familia.id} value={familia.nombre}>
                    {familia.nombre}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
            <FormControlLabel
              control={
                <Switch checked={showOnlyPaquetes} onChange={handleShowOnlyPaquetesChange} size='small' />
              }
              label='Solo Paquetes'
            />
            <Button
              size='small'
              onClick={() => {
                handleClearFilters()
                setShowOnlyPaquetes(false)
              }}
              startIcon={<i className='ri-filter-off-line' />}
            >
              Limpiar filtros
            </Button>
          </Box>
        </Box>
        <List sx={{ pt: 0 }}>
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
        <Box
          sx={{ p: 1, borderTop: '1px solid #e0e0e0', display: 'flex', justifyContent: 'center', gap: 1 }}
        >
          <Button
            size='small'
            onClick={() => setProductsPage(prev => Math.max(0, prev - 1))}
            disabled={productsPage === 0}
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
            disabled={productsPage >= Math.ceil(totalProductos / ITEMS_PER_PAGE) - 1}
          >
            Siguiente
          </Button>
        </Box>
      </Popover>
    </>
  )
}

export default AddCard
