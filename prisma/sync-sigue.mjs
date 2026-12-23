import 'dotenv/config'
import { randomUUID } from 'node:crypto'

import { PrismaClient } from '@prisma/client'
import mariadb from 'mariadb'
import mysql from 'mysql2/promise'

import {
  SOURCE,
  formatMysqlDate,
  getWindowFrom,
  mapMaster,
  mapResult,
  requireSyncConfig,
  sameMaster,
  sameResult,
  createMysqlCliConnection,
  withTimeout
} from './sync-sigue-lib.mjs'
import { createObraLookup, resolveObraId } from './lab-history-obra-map.mjs'

const prisma = new PrismaClient()

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const dryRun = !apply
const sinceArg = args.find(arg => arg.startsWith('--from='))
const requestedWindowFrom = sinceArg ? new Date(`${sinceArg.slice(7)}T00:00:00.000Z`) : null

function readMysqlRows(connection, sql, params) {
  return withTimeout(
    connection.query(sql, params).then(response => Array.isArray(response[0]) ? response[0] : response),
    70000,
    'MYSQL_QUERY'
  )
}

function escapeIdentifier(value) {
  const normalized = String(value).trim()
  if (!/^[A-Za-z0-9_$]+$/.test(normalized)) {
    throw new Error(`Identificador SIGUE inválido: ${normalized}`)
  }
  return normalized
}

async function quarantine(runId, entity, sourceKey, reason, payload, counters) {
  counters.quarantined += 1
  if (dryRun) return
  const serializedPayload = JSON.parse(JSON.stringify(payload))
  await prisma.$transaction([
    prisma.labSyncQuarantine.upsert({
      where: { source_entity_sourceKey: { source: SOURCE, entity, sourceKey } },
      create: { source: SOURCE, entity, sourceKey, reason, payload: serializedPayload },
      update: { reason, payload: serializedPayload, resolvedAt: null, attempts: { increment: 1 } }
    }),
    prisma.labSyncRun.update({ where: { id: runId }, data: { quarantined: counters.quarantined } })
  ])
}

async function acquireLock(token) {
  if (dryRun) return true
  const expires = new Date(Date.now() + 90 * 60 * 1000)
  await prisma.labSyncCheckpoint.upsert({
    where: { source: SOURCE },
    create: { source: SOURCE, lockToken: token, lockedUntil: expires },
    update: {}
  })
  const acquired = await prisma.labSyncCheckpoint.updateMany({
    where: {
      source: SOURCE,
      OR: [{ lockToken: null }, { lockedUntil: { lt: new Date() } }, { lockToken: token }]
    },
    data: { lockToken: token, lockedUntil: expires }
  })
  return acquired.count === 1
}

async function releaseLock(token) {
  if (dryRun) return
  await prisma.labSyncCheckpoint.updateMany({
    where: { source: SOURCE, lockToken: token },
    data: { lockToken: null, lockedUntil: null }
  })
}

async function syncOnce() {
  const config = requireSyncConfig()
  const driver = process.env.SIGUE_DB_DRIVER || 'mariadb'
  if (!Number.isInteger(config.windowDays) || config.windowDays < 1 || config.windowDays > 3650) {
    throw new Error('SIGUE_SYNC_WINDOW_DAYS debe estar entre 1 y 3650.')
  }
  if (config.workId && !/^\d+$/.test(config.workId)) {
    throw new Error('SIGUE_SYNC_WORK_ID debe ser un número de obra válido.')
  }
  const windowFrom = requestedWindowFrom && !Number.isNaN(requestedWindowFrom.getTime())
    ? requestedWindowFrom
    : getWindowFrom(config.windowDays)
  const token = randomUUID()
  if (!(await acquireLock(token))) {
    console.log(JSON.stringify({ status: 'SKIPPED', reason: 'Otra sincronización SIGUE está en ejecución.' }))
    return
  }

  let mysqlConnection
  let run
  const counters = {
    mastersRead: 0,
    mastersCreated: 0,
    mastersUpdated: 0,
    resultsRead: 0,
    resultsCreated: 0,
    resultsUpdated: 0,
    quarantined: 0,
    unchanged: 0
  }

  try {
    if (!dryRun) {
      run = await prisma.labSyncRun.create({
        data: { source: SOURCE, status: 'RUNNING', mode: 'apply', windowFrom }
      })
    }

    console.log(JSON.stringify({ status: 'CONNECTING', host: config.host, port: config.port, database: config.database }))
    mysqlConnection = driver === 'mysql-cli'
      ? createMysqlCliConnection(config)
      : await withTimeout(
        (driver === 'mysql2' ? mysql : mariadb).createConnection({
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        dateStrings: true,
        connectTimeout: 15000,
        metaAsArray: false
      }),
        20000,
        'MYSQL_CONNECT'
      )
    const mysqlDate = formatMysqlDate(windowFrom)
    const masterTable = process.env.SIGUE_DB_MASTER_TABLE || 'LBOTMAE'
    const resultTable = process.env.SIGUE_DB_RESULT_TABLE || 'LBRESULT'
    const qualifiedMasterTable = `${escapeIdentifier(config.database)}.${escapeIdentifier(masterTable)}`
    const qualifiedResultTable = `${escapeIdentifier(config.database)}.${escapeIdentifier(resultTable)}`
    console.log(JSON.stringify({
      status: 'SOURCE_READY',
      mysqlHost: config.host,
      mysqlPort: config.port,
      mysqlDatabase: config.database,
      driver,
      masterTable,
      resultTable,
      windowFrom
    }))
    const workFilter = config.workId ? ' AND OBRA = ?' : ''
    const windowParams = config.workId ? [mysqlDate, config.workId] : [mysqlDate]
    console.log(JSON.stringify({ status: 'READING_MASTERS' }))
    const rawMasters = await readMysqlRows(
      mysqlConnection,
      `SELECT CODIGO, ESTADO, OBRA, ITEMM, PROCEDE, UBICA, FEC_ING
       FROM ${qualifiedMasterTable}
       WHERE FEC_ING >= ?${workFilter}
       LIMIT 5000`,
      windowParams
    )
    console.log(JSON.stringify({ status: 'MASTERS_READ', count: rawMasters.length }))
    console.log(JSON.stringify({ status: 'READING_RESULTS' }))
    const rawResults = await readMysqlRows(
      mysqlConnection,
      `SELECT CLAVE, CODIGO, OBRA, FECHA, DEN_MIN, DEN_MAX, PROCTOR, HUMEDAD1
       FROM ${qualifiedResultTable}
       WHERE FECHA >= ?${workFilter}
       LIMIT 5000`,
      windowParams
    )
    console.log(JSON.stringify({ status: 'RESULTS_READ', count: rawResults.length }))
    console.log(JSON.stringify({ status: 'READING_LOCAL_WORKS' }))
    const obras = await prisma.obra.findMany({ select: { obraId: true, numeroObra: true } })
    console.log(JSON.stringify({ status: 'LOCAL_WORKS_READ', count: obras.length }))
    const masters = []
    const results = []
    for (const [index, row] of rawMasters.entries()) {
      try {
        masters.push(mapMaster(row))
      } catch (error) {
        await quarantine(
          run?.id,
          'master',
          String(row.CODIGO || `row-${index + 1}`),
          `REGISTRO_INVALIDO: ${error.message}`,
          row,
          counters
        )
      }
    }
    for (const [index, row] of rawResults.entries()) {
      try {
        results.push(mapResult(row))
      } catch (error) {
        await quarantine(
          run?.id,
          'result',
          String(row.CLAVE || `row-${index + 1}`),
          `REGISTRO_INVALIDO: ${error.message}`,
          row,
          counters
        )
      }
    }
    counters.mastersRead = rawMasters.length
    counters.resultsRead = rawResults.length
    const obrasByNumero = createObraLookup(obras)
    const mappedMasterKeys = new Map(masters.map(master => [`${master.numeroObra}::${master.codigo}`, master]))
    const missingCodes = [...new Set(results
      .filter(result => !mappedMasterKeys.has(`${result.numeroObra}::${result.codigo}`))
      .map(result => result.codigo))]
    let extraMastersCount = 0
    for (let offset = 0; offset < missingCodes.length; offset += 500) {
      const batch = missingCodes.slice(offset, offset + 500)
      const placeholders = batch.map(() => '?').join(',')
      const extraRows = await readMysqlRows(
        mysqlConnection,
        `SELECT CODIGO, ESTADO, OBRA, ITEMM, PROCEDE, UBICA, FEC_ING
         FROM ${qualifiedMasterTable}
         WHERE CODIGO IN (${placeholders})${config.workId ? ' AND OBRA = ?' : ''}
         LIMIT 500`,
        config.workId ? batch.concat(config.workId) : batch
      )
      for (const [index, row] of extraRows.entries()) {
        try {
          const master = mapMaster(row)
          masters.push(master)
          mappedMasterKeys.set(`${master.numeroObra}::${master.codigo}`, master)
          extraMastersCount += 1
        } catch (error) {
          await quarantine(
            run?.id,
            'master',
            String(row.CODIGO || `extra-row-${offset + index + 1}`),
            `REGISTRO_INVALIDO: ${error.message}`,
            row,
            counters
          )
        }
      }
    }
    counters.mastersRead += extraMastersCount

    const validMasters = []
    for (const master of masters) {
      const obra = resolveObraId(master.numeroObra, obrasByNumero)
      if (obra.status !== 'found') {
        await quarantine(
          run?.id,
          'master',
          master.codigo,
          obra.status === 'ambiguous' ? 'OBRA_AMBIGUA' : 'OBRA_NO_ENCONTRADA',
          master,
          counters
        )
        continue
      }
      if (!dryRun) {
        await prisma.labSyncQuarantine.updateMany({
          where: { source: SOURCE, entity: 'master', sourceKey: master.codigo, resolvedAt: null },
          data: { resolvedAt: new Date() }
        })
      }
      validMasters.push({ ...master, obraId: obra.obraId })
    }
    const masterByKey = new Map(validMasters.map(master => [`${master.obraId}::${master.codigo}`, master]))

    if (!dryRun) {
      for (const master of validMasters) {
        const current = await prisma.referenciaLbotmae.findUnique({
          where: { obraId_codigo: { obraId: master.obraId, codigo: master.codigo } }
        })
        if (!current) {
          await prisma.referenciaLbotmae.create({
            data: {
              obraId: master.obraId,
              codigo: master.codigo,
              estado: master.estado,
              item: master.item,
              procedencia: master.procedencia,
              ubicacion: master.ubicacion
            }
          })
          counters.mastersCreated += 1
        } else if (!sameMaster(current, master)) {
          await prisma.referenciaLbotmae.update({
            where: { id: current.id },
            data: {
              estado: master.estado,
              item: master.item,
              procedencia: master.procedencia,
              ubicacion: master.ubicacion
            }
          })
          counters.mastersUpdated += 1
        } else {
          counters.unchanged += 1
        }
      }
    }

    for (const result of results) {
      const obra = resolveObraId(result.numeroObra, obrasByNumero)
      if (obra.status !== 'found') {
        await quarantine(
          run?.id,
          'result',
          result.clave,
          obra.status === 'ambiguous' ? 'OBRA_AMBIGUA' : 'OBRA_NO_ENCONTRADA',
          result,
          counters
        )
        continue
      }
      const master = masterByKey.get(`${obra.obraId}::${result.codigo}`)
      if (!master) {
        await quarantine(run?.id, 'result', result.clave, 'MAESTRO_NO_ENCONTRADO', result, counters)
        continue
      }
      const incoming = {
        obraId: obra.obraId,
        codigo: result.codigo,
        fecha: result.fecha,
        proctor: result.proctor,
        humedad: result.humedad,
        densidadMin: result.densidadMin,
        densidadMax: result.densidadMax,
        item: master.item,
        procedencia: master.procedencia,
        ubicacion: master.ubicacion
      }
      if (dryRun) continue
      let current = await prisma.referenciaDensidad.findUnique({
        where: { source_sourceKey: { source: SOURCE, sourceKey: result.clave } }
      })
      if (!current) {
        current = await prisma.referenciaDensidad.findFirst({
          where: {
            obraId: obra.obraId,
            codigo: result.codigo,
            fecha: result.fecha,
            proctor: result.proctor,
            humedad: result.humedad,
            densidadMin: result.densidadMin,
            densidadMax: result.densidadMax,
            source: 'LEGACY',
            sourceKey: null
          }
        })
      }
      const data = {
        obraId: obra.obraId,
        codigo: result.codigo,
        source: SOURCE,
        sourceKey: result.clave,
        ...incoming
      }
      if (!current) {
        await prisma.referenciaDensidad.create({ data })
        counters.resultsCreated += 1
      } else if (current.source === 'LEGACY' || !sameResult(current, incoming)) {
        await prisma.referenciaDensidad.update({ where: { id: current.id }, data })
        counters.resultsUpdated += 1
      } else {
        counters.unchanged += 1
      }
      await prisma.labSyncQuarantine.updateMany({
        where: { source: SOURCE, entity: 'result', sourceKey: result.clave, resolvedAt: null },
        data: { resolvedAt: new Date() }
      })
    }

    if (!dryRun && run) {
      await prisma.$transaction([
        prisma.labSyncCheckpoint.update({
          where: { source: SOURCE },
          data: {
            windowFrom,
            lastMasterCode: masters.length > 0
              ? String(masters.reduce((max, row) => Math.max(max, Number(row.codigo)), 0))
              : undefined,
            lastMasterSyncedAt: new Date(),
            lastResultSyncedAt: new Date()
          }
        }),
        prisma.labSyncRun.update({
          where: { id: run.id },
          data: { status: 'COMPLETED', finishedAt: new Date(), ...counters }
        })
      ])
    }
    console.log(JSON.stringify({
      status: dryRun ? 'DRY_RUN' : 'COMPLETED',
      source: SOURCE,
      mysqlHost: config.host,
      mysqlPort: config.port,
      mysqlDatabase: config.database,
      driver,
      masterTable,
      resultTable,
      windowFrom,
      ...counters
    }))
    if (!dryRun) {
      const [quarantineByReason, unresolvedByReason] = await Promise.all([
        prisma.labSyncQuarantine.groupBy({
          by: ['reason'],
          where: { source: SOURCE },
          _count: { _all: true }
        }),
        prisma.labSyncQuarantine.groupBy({
          by: ['reason'],
          where: { source: SOURCE, resolvedAt: null },
          _count: { _all: true }
        })
      ])
      console.log(JSON.stringify({
        status: 'SUMMARY',
        runId: run.id,
        durationMs: Date.now() - new Date(run.startedAt).getTime(),
        created: counters.mastersCreated + counters.resultsCreated,
        updated: counters.mastersUpdated + counters.resultsUpdated,
        unchanged: counters.unchanged,
        quarantinedThisRun: counters.quarantined,
        quarantineTotal: quarantineByReason,
        quarantinePending: unresolvedByReason
      }))
    }
  } catch (error) {
    if (!dryRun && run) {
      await prisma.labSyncRun.update({
        where: { id: run.id },
        data: { status: 'FAILED', finishedAt: new Date(), error: String(error?.stack || error) }
      })
    }
    throw error
  } finally {
    if (mysqlConnection) await mysqlConnection.end().catch(() => {})
    await releaseLock(token)
  }
}

async function main() {
  await syncOnce()
}

main()
  .catch(error => {
    console.error('Error sincronizando SIGUE:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
