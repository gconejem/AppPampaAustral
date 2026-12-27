import { NextResponse } from 'next/server'

import { prisma } from '@/lib/prisma'
import { normalizeOrdenTrabajoTarjetas } from '@/lib/orden-trabajo-tarjetas'
import { queueVisitCompletionEmail } from '@/lib/visit-email'
import { resolveComprobanteAgendaEstado, syncAgendasSuspensionEstado } from '@/lib/visit-suspension-sync'
import {
  COMPROBANTE_OT_SNAPSHOT_KEY,
  buildComprobanteOtStatusSnapshot,
  extractComprobanteOtStatusSnapshot
} from '@/lib/comprobante-visita-ot-status'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALLOWED_ORIGINS = new Set([
  'http://localhost:8080',
  'http://localhost:3000',
  'http://localhost:5173',
  'https://localhost'
])

const corsHeaders = (origin?: string | null) => {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : null
  return {
    ...(allowedOrigin ? { 'Access-Control-Allow-Origin': allowedOrigin } : {}),
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Credentials': 'true'
  }
}

export async function OPTIONS(request: Request) {
  return NextResponse.json({}, { headers: corsHeaders(request.headers.get('origin')) })
}

const parseBracketPath = (key: string): string[] => {
  return key.match(/[^\[\]]+/g) || [key]
}

const setDeepValue = (target: any, path: string[], value: any) => {
  const key = path[0]
  const isIndex = /^\d+$/.test(key)

  if (path.length === 1) {
    if (isIndex) {
      target[Number(key)] = value
    } else {
      target[key] = value
    }
    return
  }

  const nextKey = path[1]
  const nextIsIndex = /^\d+$/.test(nextKey)

  if (isIndex) {
    const idx = Number(key)
    if (target[idx] === undefined) {
      target[idx] = nextIsIndex ? [] : {}
    }
    setDeepValue(target[idx], path.slice(1), value)
    return
  }

  if (target[key] === undefined) {
    target[key] = nextIsIndex ? [] : {}
  }

  setDeepValue(target[key], path.slice(1), value)
}

const parseFormBody = (text: string) => {
  const params = new URLSearchParams(text)
  const payload: any = {}

  for (const [key, value] of params.entries()) {
    const path = parseBracketPath(key)
    setDeepValue(payload, path, value)
  }

  if (typeof payload.integracionData === 'string') {
    try {
      payload.integracionData = JSON.parse(payload.integracionData)
    } catch {
      // ignore
    }
  }

  if (payload.integracionData?.data && typeof payload.integracionData.data === 'string') {
    try {
      payload.integracionData.data = JSON.parse(payload.integracionData.data)
    } catch {
      // ignore
    }
  }

  return payload
}

const parseRequestPayload = async (request: Request) => {
  const contentType = request.headers.get('content-type') || ''
  const text = await request.text()

  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text)
    } catch {
      return parseFormBody(text)
    }
  }

  try {
    return JSON.parse(text)
  } catch {
    return parseFormBody(text)
  }
}

const logRequest = (contentType: string, payload: any) => {
  const integracionTipo = payload?.integracionTipo
  const data = payload?.integracionData?.data
  const dataCount = Array.isArray(data) ? data.length : 0
  const sampleClave = Array.isArray(data) && data.length > 0 ? data[0]?.CLAVE : undefined

  console.info('[api-post-integracion] content-type:', contentType)
  console.info('[api-post-integracion] integracionTipo:', integracionTipo)
  console.info('[api-post-integracion] dataCount:', dataCount, 'sampleClave:', sampleClave)
}

const getTipoOTFromDocCode = async (fklbdocver: string): Promise<number> => {
  let docCode: string
  if (fklbdocver.startsWith('X-1')) {
    docCode = fklbdocver.substring(0, 3)
  } else {
    docCode = fklbdocver.substring(0, 7)
  }

  const tipoOTMap: { [key: string]: string } = {
    'R-12-03': 'R-12-03',
    'R-12-39': 'R-12-39',
    'R-12-99': 'R-12-99',
    'R-12-27': 'R-12-27',
    'R-12-58': 'R-12-58',
    'R-12-31': 'R-12-31',
    'R-12-69': 'R-12-69',
    'R-12-34': 'R-12-34',
    'X-1': 'X-1'
  }

  const codigo = tipoOTMap[docCode]

  if (codigo) {
    const tipoOT = await prisma.tipoOrdenTrabajo.findFirst({
      where: { codigo }
    })

    if (tipoOT) {
      return tipoOT.id
    }
  }

  const tipoOTDefault = await prisma.tipoOrdenTrabajo.findFirst({
    where: { codigo: 'R-12-34' }
  })

  return tipoOTDefault?.id || 8
}

const persistOrdenTrabajo = async (clave: string, createData: any, updateData: any) => {
  const persist = async (withoutAgenda: boolean) => prisma.$transaction(async tx => {
    const existing = await tx.ordenTrabajo.findUnique({
      where: { clave },
      select: { id: true, numeroCorrelativo: true }
    })
    let numeroCorrelativo = existing?.numeroCorrelativo
    if (!numeroCorrelativo && numeroCorrelativo !== 0) {
      await tx.oTCorrelativoCounter.upsert({
        where: { id: 1 },
        update: {},
        create: { id: 1, nextValue: 0 }
      })
      const counter = await tx.oTCorrelativoCounter.update({
        where: { id: 1 },
        data: { nextValue: { increment: 1 } }
      })
      numeroCorrelativo = counter.nextValue - 1
    }
    if (existing) {
      return tx.ordenTrabajo.update({
        where: { id: existing.id },
        data: {
          ...updateData,
          numeroCorrelativo
        }
      })
    }
    const createWithoutAgenda = { ...createData }
    if (withoutAgenda) delete createWithoutAgenda.agenda
    return tx.ordenTrabajo.create({
      data: {
        ...createWithoutAgenda,
        numeroCorrelativo
      }
    })
  })
  try {
    return await persist(false)
  } catch (error: any) {
    if (error?.code === 'P2025') return persist(true)
    if (error?.code === 'P2002') return persist(false)
    throw error
  }
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || ''
    const payload = await parseRequestPayload(request)
    const origin = request.headers.get('origin')

    // Nota: en producción, next.config.mjs puede remover console.log/info.
    // Dejamos una traza mínima con console.error para diagnosticar integraciones.
    try {
      const tipo = payload?.integracionTipo
      const data = payload?.integracionData?.data
      const count = Array.isArray(data) ? data.length : 0
      const sampleClave = Array.isArray(data) && data.length > 0 ? data[0]?.CLAVE : undefined
      console.error('[lab/api-post-integracion] tipo:', tipo, 'count:', count, 'sampleClave:', sampleClave)
    } catch {
      // ignore
    }

    logRequest(contentType, payload)

    if (!payload?.integracionTipo || !payload?.integracionData?.data) {
      console.error('[lab/api-post-integracion] Payload inválido')
      return NextResponse.json({ error: 'Payload inválido' }, { status: 400, headers: corsHeaders(origin) })
    }

    const { integracionTipo } = payload
    const data = payload.integracionData.data

    const user = await prisma.user.findFirst()
    if (!user) {
      return NextResponse.json({ error: 'No se encontró ningún laboratorista' }, { status: 500, headers: corsHeaders(origin) })
    }

    if (integracionTipo === 'NewLBRUTAOT') {
      if (!Array.isArray(data) || data.length === 0) {
        return NextResponse.json({ error: 'No hay OTs para procesar' }, { status: 400, headers: corsHeaders(origin) })
      }

      const results = await Promise.allSettled(
        data.map(async (ot: {
          CLAVE: string
          ESTADO?: string
          ORIGEN?: string
          FKLBRUTAS?: string
          CORRELATIV?: string
          FKLBDOCVER?: string
          FKLBRUTSER?: string
          RESPUESTA?: any
        }) => {
          const tipoOTId = await getTipoOTFromDocCode(ot.FKLBDOCVER || '')

          const numeroTarjeta = normalizeOrdenTrabajoTarjetas(ot.RESPUESTA?.nTarjetaArray)

          const agendaId = Number.parseInt(String(ot.FKLBRUTAS ?? ''), 10)
          const agendaConnect = Number.isFinite(agendaId) && agendaId > 0
            ? {
                agenda: {
                  connect: {
                    id: agendaId
                  }
                }
              }
            : {}

          const clave = String(ot.CLAVE ?? '')
          const fklbrutas = String(ot.FKLBRUTAS ?? '')
          const correlativ = String(ot.CORRELATIV ?? '001')
          const fklbdocver = String(ot.FKLBDOCVER ?? '')
          const fklbrutser = String(ot.FKLBRUTSER ?? '')
          if (!clave || !fklbrutas) throw new Error('OT sin CLAVE o FKLBRUTAS válido')
          const upsertBase = {
            where: {
              clave
            },
            create: {
              clave,
              estado: String(ot.ESTADO || 'PENDIENTE'),
              origen: String(ot.ORIGEN || 'VISITA'),
              fklbrutas,
              correlativ,
              fklbdocver,
              fklbrutser,
              numeroTarjeta,
              jsonOT: ot,
              ...agendaConnect,
              tipoOT: {
                connect: {
                  id: tipoOTId
                }
              },
              user: {
                connect: {
                  id: user.id
                }
              }
            },
            update: {
              estado: ot.ESTADO !== undefined ? String(ot.ESTADO) : undefined,
              origen: ot.ORIGEN !== undefined ? String(ot.ORIGEN) : undefined,
              fklbrutas,
              correlativ,
              fklbdocver,
              fklbrutser,
              numeroTarjeta,
              jsonOT: ot,
              tipoOT: {
                connect: {
                  id: tipoOTId
                }
              }
            }
          } as const

          const { create, update } = upsertBase as any
          return persistOrdenTrabajo(clave, create, update)
        })
      )

      const ok = results.filter(r => r.status === 'fulfilled').map((r: any) => r.value)
      const errors = results
        .filter(r => r.status === 'rejected')
        .map((r: any) => String(r.reason?.message || r.reason || 'Error'))

      if (errors.length > 0) {
        console.error('[lab/api-post-integracion] NewLBRUTAOT errores:', errors.slice(0, 5))
      }
      await syncAgendasSuspensionEstado(ok.map(item => item?.agendaId))
      return NextResponse.json({ message: 'OTs procesadas', data: ok, errors }, { headers: corsHeaders(origin) })
    }

    if (integracionTipo === 'UpdateLBRUTAOT') {
      if (!Array.isArray(data) || data.length === 0) {
        return NextResponse.json({ error: 'No hay OTs para actualizar' }, { status: 400, headers: corsHeaders(origin) })
      }
      const results = await Promise.allSettled(
        data.map(async (ot: {
          CLAVE?: string
          ESTADO?: string
          ORIGEN?: string
          FKLBRUTAS?: string
          CORRELATIV?: string
          FKLBDOCVER?: string
          FKLBRUTSER?: string
          RESPUESTA?: any
        }) => {
          if (!ot.CLAVE) throw new Error('OT sin CLAVE')
          const existing = await prisma.ordenTrabajo.findUnique({
            where: { clave: ot.CLAVE },
            select: { jsonOT: true, numeroCorrelativo: true }
          })
          if (!existing && (!ot.FKLBRUTAS || !ot.FKLBDOCVER)) {
            throw new Error(`No existe la OT ${ot.CLAVE} y faltan datos para crearla`)
          }
          const existingJson = existing?.jsonOT && typeof existing.jsonOT === 'object' ? existing.jsonOT as Record<string, any> : {}
          const jsonOT = {
            ...existingJson,
            ...(ot.FKLBRUTAS !== undefined ? { FKLBRUTAS: ot.FKLBRUTAS } : {}),
            ...(ot.CORRELATIV !== undefined ? { CORRELATIV: ot.CORRELATIV } : {}),
            ...(ot.FKLBDOCVER !== undefined ? { FKLBDOCVER: ot.FKLBDOCVER } : {}),
            ...(ot.FKLBRUTSER !== undefined ? { FKLBRUTSER: ot.FKLBRUTSER } : {}),
            CLAVE: ot.CLAVE,
            ...(ot.ESTADO !== undefined ? { ESTADO: ot.ESTADO } : {}),
            ...(ot.RESPUESTA !== undefined ? { RESPUESTA: ot.RESPUESTA } : {})
          }
          if (!existing) {
            const tipoOTId = await getTipoOTFromDocCode(String(ot.FKLBDOCVER))
            const agendaId = Number.parseInt(String(ot.FKLBRUTAS), 10)
            const base = {
              clave: String(ot.CLAVE),
              estado: String(ot.ESTADO || 'PENDIENTE'),
              origen: String(ot.ORIGEN || 'VISITA'),
              fklbrutas: String(ot.FKLBRUTAS),
              correlativ: String(ot.CORRELATIV || '001'),
              fklbdocver: String(ot.FKLBDOCVER),
              fklbrutser: String(ot.FKLBRUTSER || ''),
              numeroTarjeta: normalizeOrdenTrabajoTarjetas(ot.RESPUESTA?.nTarjetaArray) ?? [],
              jsonOT,
              tipoOT: { connect: { id: tipoOTId } },
              user: { connect: { id: user.id } }
            }
            const createData = Number.isFinite(agendaId) && agendaId > 0
              ? { ...base, agenda: { connect: { id: agendaId } } }
              : base
            return persistOrdenTrabajo(String(ot.CLAVE), createData, createData)
          }
          const updateData = {
              ...(ot.ESTADO !== undefined ? { estado: ot.ESTADO } : {}),
              ...(ot.RESPUESTA?.nTarjetaArray !== undefined ? { numeroTarjeta: normalizeOrdenTrabajoTarjetas(ot.RESPUESTA.nTarjetaArray) } : {}),
              jsonOT
          }
          return persistOrdenTrabajo(String(ot.CLAVE), updateData, updateData)
        })
      )
      const ok = results.filter(result => result.status === 'fulfilled').map((result: any) => result.value)
      const errors = results.filter(result => result.status === 'rejected').map((result: any) => String(result.reason?.message || result.reason || 'Error'))
      if (errors.length > 0) console.error('[lab/api-post-integracion] UpdateLBRUTAOT errores:', errors.slice(0, 5))
      await syncAgendasSuspensionEstado(ok.map(item => item?.agendaId))
      return NextResponse.json({ message: 'OTs actualizadas', data: ok, errors }, { headers: corsHeaders(origin) })
    }

    if (integracionTipo === 'UpdateLBRUTAS') {
      if (!Array.isArray(data) || data.length === 0) {
        return NextResponse.json({ error: 'No hay visitas para procesar' }, { status: 400, headers: corsHeaders(origin) })
      }

      const agendasActualizadas = []
      const errores: Array<{ agendaId: number; error: string }> = []

      for (const item of data) {
        if (!item?.CLAVE) continue

        const agendaId = Number.parseInt(String(item.CLAVE), 10)
        if (!Number.isFinite(agendaId)) continue

        // ACEPVISITA puede venir como objeto o string (form-encoded / legacy)
        let acep: any = item.ACEPVISITA
        if (typeof acep === 'string') {
          try {
            acep = JSON.parse(acep)
          } catch {
            // ignore
          }
        }

        const horaLlegada = acep?.hora_llegada ?? acep?.horaLlegada
        const horaSalida = acep?.hora_salida ?? acep?.horaSalida
        const movilizacion = acep?.movilizacion
        const kmAdicionalesRaw = acep?.kms_adicionales ?? acep?.kmAdicionales
        const kmAdicionales = kmAdicionalesRaw === undefined || kmAdicionalesRaw === null ? undefined : String(kmAdicionalesRaw)

        const hasComprobante = Boolean(horaLlegada || horaSalida || movilizacion || kmAdicionales)

        try {
          const agendaAnterior = await prisma.agenda.findUnique({
            where: { id: agendaId },
            select: { estado: true, comprobanteVisitaJSON: true }
          })
          const comprobanteAnterior = agendaAnterior?.comprobanteVisitaJSON &&
            typeof agendaAnterior.comprobanteVisitaJSON === 'object'
            ? agendaAnterior.comprobanteVisitaJSON as Record<string, any>
            : {}
          const estadoComprobante = hasComprobante
            ? await resolveComprobanteAgendaEstado(agendaId, agendaAnterior?.estado)
            : undefined
          const snapshotExistente = extractComprobanteOtStatusSnapshot(comprobanteAnterior)
          const estadoOtsAppTerreno =
            snapshotExistente ||
            (hasComprobante
              ? buildComprobanteOtStatusSnapshot(
                  await prisma.ordenTrabajo.findMany({
                    where: { agendaId },
                    select: { id: true, clave: true, estado: true, jsonOT: true, estadoOT: { select: { estado: true } } }
                  })
                )
              : null)
          const agenda = await prisma.agenda.update({
            where: { id: agendaId },
            data: {
              ...(hasComprobante
                ? {
                    horaLlegada: horaLlegada ?? null,
                    horaSalida: horaSalida ?? null,
                    movilizacion: movilizacion ?? null,
                    kmAdicionales: kmAdicionales ?? null,
                    // Al finalizar visita en terreno (comprobante), la marcamos como SUSPENDIDA_TERRENO si tiene OT X-1 activa, o COMPLETADA.
                    estado: estadoComprobante
                  }
                : {}),
              // Guardamos siempre el JSON para trazabilidad preservando auditoría y notificación previas
              comprobanteVisitaJSON: {
                ...item,
                ...(estadoOtsAppTerreno && Object.keys(estadoOtsAppTerreno).length > 0
                  ? { [COMPROBANTE_OT_SNAPSHOT_KEY]: estadoOtsAppTerreno }
                  : {}),
                ...(comprobanteAnterior.notificacionEmail
                  ? { notificacionEmail: comprobanteAnterior.notificacionEmail }
                  : {}),
                ...(Array.isArray(comprobanteAnterior.historialModificaciones)
                  ? { historialModificaciones: comprobanteAnterior.historialModificaciones }
                  : {}),
                ...(Array.isArray(comprobanteAnterior.historialCambiosEstado)
                  ? { historialCambiosEstado: comprobanteAnterior.historialCambiosEstado }
                  : {}),
                ...(Array.isArray(comprobanteAnterior.historialCorreccionesVisita)
                  ? { historialCorreccionesVisita: comprobanteAnterior.historialCorreccionesVisita }
                  : {})
              }
            }
          })

          console.error('[lab/api-post-integracion] UpdateLBRUTAS updated agendaId:', agendaId, 'hasComprobante:', hasComprobante)
          agendasActualizadas.push(agenda)
          if (hasComprobante) queueVisitCompletionEmail(agendaId)
        } catch (e: any) {
          const msg = String(e?.message || e)
          console.error('[lab/api-post-integracion] UpdateLBRUTAS error agendaId:', agendaId, msg)
          errores.push({ agendaId, error: msg })
          continue
        }
      }

      return NextResponse.json(
        { message: 'Aceptación de visita procesada', data: agendasActualizadas, errors: errores },
        { headers: corsHeaders(origin) }
      )
    }

    return NextResponse.json({ error: `Integración no soportada: ${integracionTipo}` }, { status: 400, headers: corsHeaders(origin) })
  } catch (error) {
    console.error('Error en api-post-integracion:', error)
    return NextResponse.json({ error: 'Error al procesar integración' }, { status: 500, headers: corsHeaders(request.headers.get('origin')) })
  }
}
