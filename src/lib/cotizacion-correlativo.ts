import { randomUUID } from 'crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from '@/lib/prisma'

type PrismaExecutor = PrismaClient | Prisma.TransactionClient

const COTIZACION_CORRELATIVO_LOCK_ID = 74281901
const RESERVA_TTL_MS = 30 * 60 * 1000

export const formatNumeroCotizacion = (numero: number): string => {
  return numero.toString().padStart(4, '0')
}

const limpiarReservasExpiradas = async (db: PrismaExecutor): Promise<void> => {
  await db.cotizacionCorrelativoReserva.deleteMany({
    where: {
      expiresAt: {
        lte: new Date()
      }
    }
  })
}

const getSiguienteNumeroLibreEnTx = async (db: PrismaExecutor): Promise<number> => {
  const rows = await db.$queryRaw<Array<{ max_num: number | null }>>`
    SELECT MAX(CAST("numeroCotizacion" AS INTEGER)) AS max_num
    FROM "Cotizacion"
    WHERE "numeroCotizacion" ~ '^[0-9]+$'
  `
  const baseNum = Number(rows[0]?.max_num ?? 0) + 1
  const reservasActivas = await db.cotizacionCorrelativoReserva.findMany({
    where: {
      numero: { gte: baseNum },
      expiresAt: { gt: new Date() }
    },
    select: { numero: true }
  })
  const reservadosSet = new Set(reservasActivas.map(r => r.numero))
  let candidato = baseNum
  while (reservadosSet.has(candidato)) {
    candidato += 1
  }
  return candidato
}

export const getSiguienteNumeroCotizacion = async (db: PrismaExecutor): Promise<number> => {
  return getSiguienteNumeroLibreEnTx(db)
}

export const reservarSiguienteNumeroCotizacion = async (token?: string | null) => {
  const tokenLimpio = token?.trim() || ''
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${COTIZACION_CORRELATIVO_LOCK_ID})`
    await limpiarReservasExpiradas(tx)
    const expiresAt = new Date(Date.now() + RESERVA_TTL_MS)
    if (tokenLimpio) {
      const reservaExistente = await tx.cotizacionCorrelativoReserva.findUnique({
        where: { token: tokenLimpio }
      })
      if (reservaExistente) {
        const yaUsado = await tx.$queryRaw<Array<{ id: number }>>`
          SELECT id FROM "Cotizacion"
          WHERE "numeroCotizacion" = ${reservaExistente.numeroCotizacion}
             OR ("numeroCotizacion" ~ '^[0-9]+$' AND CAST("numeroCotizacion" AS INTEGER) = ${reservaExistente.numero})
          LIMIT 1
        `
        if (yaUsado.length === 0) {
          const actualizada = await tx.cotizacionCorrelativoReserva.update({
            where: { id: reservaExistente.id },
            data: { expiresAt }
          })
          return {
            siguienteNumero: actualizada.numero,
            numeroCotizacion: actualizada.numeroCotizacion,
            token: actualizada.token,
            expiresAt: actualizada.expiresAt
          }
        }
        await tx.cotizacionCorrelativoReserva.delete({ where: { id: reservaExistente.id } })
      }
    }
    const candidato = await getSiguienteNumeroLibreEnTx(tx)
    const numeroCotizacion = formatNumeroCotizacion(candidato)
    const finalToken = tokenLimpio || randomUUID()
    const reserva = await tx.cotizacionCorrelativoReserva.create({
      data: {
        numero: candidato,
        numeroCotizacion,
        token: finalToken,
        expiresAt
      }
    })
    return {
      siguienteNumero: reserva.numero,
      numeroCotizacion: reserva.numeroCotizacion,
      token: reserva.token,
      expiresAt: reserva.expiresAt
    }
  })
}

export const liberarReservaCotizacion = async (params: {
  token?: string | null
  numeroCotizacion?: string | null
}): Promise<number> => {
  const token = params.token?.trim()
  const numeroCotizacion = params.numeroCotizacion?.trim()
  if (token) {
    const res = await prisma.cotizacionCorrelativoReserva.deleteMany({ where: { token } })
    return res.count
  }
  if (numeroCotizacion) {
    const res = await prisma.cotizacionCorrelativoReserva.deleteMany({ where: { numeroCotizacion } })
    return res.count
  }
  return 0
}

export const confirmarNumeroCotizacionAlGuardar = async (
  tx: Prisma.TransactionClient,
  numeroSolicitado?: string | null,
  reservaToken?: string | null
): Promise<string> => {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${COTIZACION_CORRELATIVO_LOCK_ID})`
  await limpiarReservasExpiradas(tx)
  const tokenLimpio = reservaToken?.trim() || null
  const valorSolicitado = numeroSolicitado?.toString().trim() || ''
  if (/^\d+$/.test(valorSolicitado)) {
    const numeroInt = parseInt(valorSolicitado, 10)
    if (numeroInt > 0) {
      const numeroFormateado = formatNumeroCotizacion(numeroInt)
      const existentes = await tx.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM "Cotizacion"
        WHERE "numeroCotizacion" = ${numeroFormateado}
           OR ("numeroCotizacion" ~ '^[0-9]+$' AND CAST("numeroCotizacion" AS INTEGER) = ${numeroInt})
        LIMIT 1
      `
      const reservaActiva = await tx.cotizacionCorrelativoReserva.findUnique({
        where: { numero: numeroInt }
      })
      const reservadoPorOtro = Boolean(
        reservaActiva &&
          reservaActiva.expiresAt > new Date() &&
          (!tokenLimpio || reservaActiva.token !== tokenLimpio)
      )
      if (existentes.length === 0 && !reservadoPorOtro) {
        if (reservaActiva) {
          await tx.cotizacionCorrelativoReserva.delete({ where: { id: reservaActiva.id } })
        }
        if (tokenLimpio && (!reservaActiva || reservaActiva.token !== tokenLimpio)) {
          await tx.cotizacionCorrelativoReserva.deleteMany({ where: { token: tokenLimpio } })
        }
        return numeroFormateado
      }
    }
  }
  if (tokenLimpio) {
    await tx.cotizacionCorrelativoReserva.deleteMany({ where: { token: tokenLimpio } })
  }
  const candidato = await getSiguienteNumeroLibreEnTx(tx)
  return formatNumeroCotizacion(candidato)
}
