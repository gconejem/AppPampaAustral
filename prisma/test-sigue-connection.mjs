import 'dotenv/config'

import mariadb from 'mariadb'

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

try {
  connection = await mariadb.createConnection(config)
  const [result] = await connection.query(
    'SELECT 1 AS ok, @@hostname AS hostname, DATABASE() AS databaseName, CURRENT_USER() AS currentUser, USER() AS user'
  )
  console.log(JSON.stringify({
    status: 'CONNECTED',
    result: {
      ok: Number(result.ok),
      hostname: result.hostname,
      databaseName: result.databaseName,
      currentUser: result.currentUser,
      user: result.user
    }
  }))
  const grants = await connection.query('SHOW GRANTS')
  console.log(JSON.stringify({ status: 'GRANTS', grants }))
  const tables = ['LBOTMAE', 'LBRESULT', 'lbotmae', 'lbresult']
  for (const table of tables) {
    const escapedSchema = `\`${String(config.database).replace(/`/g, '``')}\``
    const escapedTable = `\`${table.replace(/`/g, '``')}\``
    try {
      const [count] = await connection.query(`SELECT COUNT(*) AS total FROM ${escapedSchema}.${escapedTable}`)
      console.log(JSON.stringify({
        status: 'COUNTED',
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
