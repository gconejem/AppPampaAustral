import assert from 'node:assert/strict'
import test from 'node:test'

import {
  formatMysqlDate,
  getWindowFrom,
  mapMaster,
  mapResult,
  resolveTableName,
  sameMaster,
  sameResult,
  withTimeout
} from './sync-sigue-lib.mjs'

test('mapea maestro activo conservando el código y la obra', () => {
  const master = mapMaster({
    CODIGO: 207720,
    ESTADO: 'A',
    OBRA: '9594',
    ITEMM: 'relleno',
    PROCEDE: 'cantera',
    UBICA: 'sector 1',
    FEC_ING: '2026-12-16'
  })
  assert.equal(master.codigo, '207720')
  assert.equal(master.numeroObra, '9594')
  assert.equal(master.fechaIngreso.toISOString(), '2026-12-16T00:00:00.000Z')
})

test('conserva CLAVE como identidad de cada resultado', () => {
  const result = mapResult({
    CLAVE: 'R  2077202026121500390',
    CODIGO: 207720,
    OBRA: '9594',
    FECHA: '2026-12-15',
    DEN_MIN: 95.2,
    DEN_MAX: 97.1,
    PROCTOR: 1710.5,
    HUMEDAD1: 8.2
  })
  assert.equal(result.clave, 'R  2077202026121500390')
  assert.equal(result.codigo, '207720')
  assert.equal(result.densidadMax, 97.1)
})

test('detecta anulaciones y correcciones del mismo registro', () => {
  assert.equal(sameMaster({ estado: 'A', item: 'a' }, { estado: 'F', item: 'a' }), false)
  const current = {
    obraId: 9367,
    codigo: '207720',
    fecha: new Date('2026-12-15T00:00:00.000Z'),
    proctor: 1710,
    humedad: 8,
    densidadMin: 95,
    densidadMax: 97
  }
  assert.equal(sameResult(current, { ...current }), true)
  assert.equal(sameResult(current, { ...current, densidadMax: 98 }), false)
})

test('construye una ventana diaria estable de 30 días', () => {
  const windowFrom = getWindowFrom(30, new Date('2026-12-17T18:30:00.000Z'))
  assert.equal(formatMysqlDate(windowFrom), '2026-11-17')
})

test('resuelve nombres físicos de tablas sin depender de mayúsculas', () => {
  const tables = [{ TABLE_NAME: 'LBOTMAE' }, { TABLE_NAME: 'lbresult' }]
  assert.equal(resolveTableName(tables, 'lbotmae'), 'LBOTMAE')
  assert.equal(resolveTableName(tables, 'LBRESULT'), 'lbresult')
  assert.equal(resolveTableName(tables, 'missing'), null)
})

test('corta operaciones que no responden antes del límite', async () => {
  await assert.rejects(
    withTimeout(new Promise(() => {}), 5, 'MYSQL_CONNECT'),
    /MYSQL_CONNECT_TIMEOUT/
  )
})
