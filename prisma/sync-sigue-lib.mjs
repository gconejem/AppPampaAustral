import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export const SOURCE = 'SIGUE'

export function clean(value) {
  return String(value ?? '').trim()
}

export function parseDate(value, field = 'fecha') {
  if (!value) return null
  const normalized = value instanceof Date ? value.toISOString().slice(0, 10) : clean(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error(`${field} inválida: ${value}`)
  }
  return new Date(`${normalized}T00:00:00.000Z`)
}

export function parseNumber(value) {
  if (value === null || value === undefined || clean(value) === '') return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) throw new Error(`Valor numérico inválido: ${value}`)
  return parsed
}

export function mapMaster(row) {
  const codigo = clean(row.CODIGO)
  const numeroObra = clean(row.OBRA)
  const estado = clean(row.ESTADO)
  if (!codigo || !/^\d+$/.test(numeroObra)) {
    throw new Error(`Maestro inválido: CODIGO=${codigo || '(vacío)'}, OBRA=${numeroObra || '(vacío)'}`)
  }
  if (!['A', 'F'].includes(estado)) {
    throw new Error(`Maestro ${codigo}: estado inesperado ${estado || '(vacío)'}`)
  }
  return {
    codigo,
    numeroObra,
    estado,
    item: clean(row.ITEMM) || null,
    procedencia: clean(row.PROCEDE) || null,
    ubicacion: clean(row.UBICA) || null,
    fechaIngreso: parseDate(row.FEC_ING, 'FEC_ING')
  }
}

export function mapResult(row) {
  const clave = clean(row.CLAVE)
  const codigo = clean(row.CODIGO)
  const numeroObra = clean(row.OBRA)
  if (!clave || !codigo || !/^\d+$/.test(numeroObra)) {
    throw new Error(`Resultado inválido: CLAVE=${clave || '(vacío)'}, CODIGO=${codigo || '(vacío)'}, OBRA=${numeroObra || '(vacío)'}`)
  }
  return {
    clave,
    codigo,
    numeroObra,
    fecha: parseDate(row.FECHA, 'FECHA'),
    proctor: parseNumber(row.PROCTOR),
    humedad: parseNumber(row.HUMEDAD1),
    densidadMin: parseNumber(row.DEN_MIN),
    densidadMax: parseNumber(row.DEN_MAX)
  }
}

export function sameMaster(current, incoming) {
  return ['estado', 'item', 'procedencia', 'ubicacion'].every(field => (current[field] ?? null) === (incoming[field] ?? null))
}

export function sameResult(current, incoming) {
  const sameDate = current.fecha instanceof Date && incoming.fecha instanceof Date
    ? current.fecha.getTime() === incoming.fecha.getTime()
    : current.fecha === incoming.fecha
  return sameDate &&
    ['obraId', 'codigo', 'proctor', 'humedad', 'densidadMin', 'densidadMax', 'item', 'procedencia', 'ubicacion'].every(
      field => (current[field] ?? null) === (incoming[field] ?? null)
    )
}

export function getWindowFrom(days, now = new Date()) {
  const from = new Date(now)
  from.setUTCDate(from.getUTCDate() - days)
  from.setUTCHours(0, 0, 0, 0)
  return from
}

export function formatMysqlDate(value) {
  return value.toISOString().slice(0, 10)
}

function quoteMysqlValue(value) {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number' || typeof value === 'bigint') return String(value)
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`
}

function interpolateMysql(sql, params = []) {
  let index = 0
  return sql.replace(/\?/g, () => {
    if (index >= params.length) throw new Error('Faltan parámetros para la consulta MySQL.')
    return quoteMysqlValue(params[index++])
  })
}

function decodeMysqlBatchValue(value) {
  if (value === 'NULL' || value === '\\N') return null
  return value
    .replace(/\\0/g, '\0')
    .replace(/\\t/g, '\t')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\\\/g, '\\')
}

function parseMysqlBatch(output) {
  const lines = String(output).trimEnd().split(/\r?\n/).filter(Boolean)
  if (lines.length === 0) return []
  const headers = lines[0].split('\t')
  return lines.slice(1).map(line => {
    const values = line.split('\t')
    return Object.fromEntries(headers.map((header, index) => [header, decodeMysqlBatchValue(values[index] ?? '')]))
  })
}

export function createMysqlCliConnection(config) {
  const executable = process.env.SIGUE_DB_CLI ||
    ['/usr/bin/mariadb', '/usr/bin/mysql'].find(path => existsSync(path)) ||
    'mariadb'
  return {
    type: 'mysql-cli',
    async query(sql, params = []) {
      const args = [
        `--host=${config.host}`,
        `--port=${config.port}`,
        `--user=${config.user}`,
        `--database=${config.database}`,
        '--protocol=TCP',
        '--batch',
        '--column-names',
        '--connect-timeout=10',
        `--execute=${interpolateMysql(sql, params)}`
      ]
      const { stdout } = await execFileAsync(executable, args, {
        env: { ...process.env, MYSQL_PWD: config.password },
        timeout: 70000,
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true
      })
      return parseMysqlBatch(stdout)
    },
    async end() {}
  }
}

export function withTimeout(promise, timeoutMs, label) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}_TIMEOUT después de ${timeoutMs} ms.`)), timeoutMs)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

export function resolveTableName(rows, expectedName) {
  const expected = clean(expectedName).toLowerCase()
  const match = rows.find(row => clean(row.TABLE_NAME).toLowerCase() === expected)
  return match ? clean(match.TABLE_NAME) : null
}

export function requireSyncConfig(env = process.env) {
  const required = ['SIGUE_DB_HOST', 'SIGUE_DB_NAME', 'SIGUE_DB_USER', 'SIGUE_DB_PASSWORD']
  const missing = required.filter(key => !clean(env[key]))
  if (missing.length > 0) {
    throw new Error(`Faltan variables de entorno SIGUE: ${missing.join(', ')}`)
  }
  return {
    host: env.SIGUE_DB_HOST,
    port: Number(env.SIGUE_DB_PORT || 3306),
    database: env.SIGUE_DB_NAME,
    user: env.SIGUE_DB_USER,
    password: env.SIGUE_DB_PASSWORD,
    windowDays: Number(env.SIGUE_SYNC_WINDOW_DAYS || 30),
    scheduleTime: env.SIGUE_SYNC_SCHEDULE_TIME || '18:30',
    timeZone: env.SIGUE_SYNC_TIMEZONE || 'America/Santiago',
    workId: clean(env.SIGUE_SYNC_WORK_ID) || null
  }
}
