import 'dotenv/config'

import mariadb from 'mariadb'
import mysql from 'mysql2/promise'

import { createMysqlCliConnection } from './sync-sigue-lib.mjs'

const config = {
  host: process.env.SIGUE_DB_HOST,
  port: Number(process.env.SIGUE_DB_PORT || 3306),
  database: process.env.SIGUE_DB_NAME,
  user: process.env.SIGUE_DB_USER,
  password: process.env.SIGUE_DB_PASSWORD,
  connectTimeout: 10000
}

console.log(JSON.stringify({ status: 'CONNECTING', host: config.host, port: config.port, database: config.database }))
const timer = setTimeout(() => {
  console.error(JSON.stringify({ status: 'FAILED', reason: 'GLOBAL_TIMEOUT', timeoutMs: 15000 }))
  process.exit(2)
}, 15000)
let connection
const driver = process.env.SIGUE_DB_DRIVER || 'mariadb'

try {
  connection = driver === 'mysql-cli'
    ? createMysqlCliConnection(config)
    : driver === 'mysql2'
      ? await mysql.createConnection(config)
      : await mariadb.createConnection(config)
  const response = await connection.query(
    'SELECT 1 AS ok, @@hostname AS hostname, DATABASE() AS databaseName, CURRENT_USER() AS currentUser, USER() AS user'
  )
  const result = connection.type === 'mysql-cli'
    ? response[0]
    : Array.isArray(response[0]) ? response[0][0] : response[0]
  console.log(JSON.stringify({
    status: 'CONNECTED',
    driver,
    result: {
      ok: Number(result.ok),
      hostname: result.hostname,
      databaseName: result.databaseName,
      currentUser: result.currentUser,
      user: result.user
    }
  }))
  const grantsResponse = await connection.query('SHOW GRANTS')
  const grants = connection.type === 'mysql-cli'
    ? grantsResponse
    : Array.isArray(grantsResponse[0]) ? grantsResponse[0] : grantsResponse
  console.log(JSON.stringify({ status: 'GRANTS', driver, grants }))
  const tables = [
    process.env.SIGUE_DB_MASTER_TABLE || 'LBOTMAE',
    process.env.SIGUE_DB_RESULT_TABLE || 'LBRESULT'
  ]
  for (const table of tables) {
    const escapedSchema = String(config.database)
    const escapedTable = table
    try {
      const countResponse = await connection.query(`SELECT COUNT(*) AS total FROM ${escapedSchema}.${escapedTable}`)
      const count = connection.type === 'mysql-cli'
        ? countResponse[0]
        : Array.isArray(countResponse[0]) ? countResponse[0][0] : countResponse[0]
      console.log(JSON.stringify({
        status: 'COUNTED',
        driver,
        schema: config.database,
        table,
        total: count.total.toString()
      }))
    } catch (error) {
      console.log(JSON.stringify({
        status: 'TABLE_NOT_FOUND',
        schema: config.database,
        table,
        code: error.code,
        message: error.message
      }))
    }
  }
} catch (error) {
  console.error(JSON.stringify({
    status: 'FAILED',
    code: error.code,
    errno: error.errno,
    sqlState: error.sqlState,
    message: error.message
  }))
  process.exitCode = 1
} finally {
  clearTimeout(timer)
  if (connection) await connection.end().catch(() => {})
  process.exit(process.exitCode || 0)
}
