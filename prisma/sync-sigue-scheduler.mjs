import 'dotenv/config'
import { spawn } from 'node:child_process'

import { requireSyncConfig } from './sync-sigue-lib.mjs'

const enabled = String(process.env.SIGUE_SYNC_ENABLED || 'false').toLowerCase() === 'true'
const config = enabled
  ? requireSyncConfig()
  : {
      scheduleTime: process.env.SIGUE_SYNC_SCHEDULE_TIME || '18:30',
      timeZone: process.env.SIGUE_SYNC_TIMEZONE || 'America/Santiago'
    }
const scheduleMatch = config.scheduleTime.match(/^(\d{2}):(\d{2})$/)
const [scheduledHour, scheduledMinute] = scheduleMatch ? scheduleMatch.slice(1).map(Number) : [NaN, NaN]
if (!scheduleMatch || !Number.isInteger(scheduledHour) || !Number.isInteger(scheduledMinute) ||
    scheduledHour < 0 || scheduledHour > 23 || scheduledMinute < 0 || scheduledMinute > 59) {
  throw new Error('SIGUE_SYNC_SCHEDULE_TIME debe usar formato HH:mm.')
}
let running = false
let lastRunDate = ''

function currentChileParts() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date())
  const get = type => parts.find(part => part.type === type)?.value
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')),
    minute: Number(get('minute'))
  }
}

function runSync() {
  if (running) return
  running = true
  const child = spawn(process.execPath, ['prisma/sync-sigue.mjs', '--apply'], { stdio: 'inherit', env: process.env })
  child.on('exit', code => {
    running = false
    if (code !== 0) console.error(`Sincronización SIGUE finalizó con código ${code}.`)
  })
  child.on('error', error => {
    running = false
    console.error('No se pudo iniciar la sincronización SIGUE:', error)
  })
}

function checkSchedule() {
  if (!enabled) return
  const now = currentChileParts()
  if (now.hour === scheduledHour && now.minute === scheduledMinute && lastRunDate !== now.date) {
    lastRunDate = now.date
    runSync()
  }
}

console.log(JSON.stringify({
  status: enabled ? 'READY' : 'DISABLED',
  schedule: config.scheduleTime,
  timeZone: config.timeZone
}))
checkSchedule()
setInterval(checkSchedule, 30_000)
