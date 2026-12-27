import assert from 'node:assert/strict'
import {
  COMPROBANTE_OT_SNAPSHOT_KEY,
  buildComprobanteOtStatusSnapshot,
  extractComprobanteOtStatusSnapshot,
  mapAppTerrenoCodeToComprobanteEstado,
  resolveComprobanteOtEstado
} from './comprobante-visita-ot-status'

const run = () => {
  // 1. Mapeo estricto de los 3 códigos de App Terreno
  assert.equal(mapAppTerrenoCodeToComprobanteEstado('C'), 'Completada')
  assert.equal(mapAppTerrenoCodeToComprobanteEstado('P'), 'Incompleta')
  assert.equal(mapAppTerrenoCodeToComprobanteEstado('X'), 'Cancelada')
  assert.equal(mapAppTerrenoCodeToComprobanteEstado('c'), 'Completada')
  assert.equal(mapAppTerrenoCodeToComprobanteEstado('DISPONIBLE'), null)
  assert.equal(mapAppTerrenoCodeToComprobanteEstado('CODIFICADA'), null)

  // 2. Prioriza jsonOT.ESTADO aunque el estado operativo en plataforma haya avanzado
  assert.equal(
    resolveComprobanteOtEstado({
      id: 'ot-1',
      clave: 'CLAVE-1',
      estado: 'CODIFICADA',
      estadoOT: { estado: 'CODIFICADA' },
      jsonOT: { ESTADO: 'C' }
    }),
    'Completada'
  )
  assert.equal(
    resolveComprobanteOtEstado({
      id: 'ot-2',
      clave: 'CLAVE-2',
      estado: 'EN_REVISION',
      estadoOT: { estado: 'EN_PROCESO' },
      jsonOT: { ESTADO: 'P' }
    }),
    'Incompleta'
  )
  assert.equal(
    resolveComprobanteOtEstado({
      id: 'ot-3',
      clave: 'CLAVE-3',
      estado: 'ANULADA',
      jsonOT: JSON.stringify({ ESTADO: 'X' })
    }),
    'Cancelada'
  )

  // 3. Prioridad absoluta del snapshot congelado al enviar el comprobante al cliente
  const snapshot = buildComprobanteOtStatusSnapshot([
    { id: 'ot-1', clave: 'CLAVE-1', estado: 'C', jsonOT: { ESTADO: 'C' } },
    { id: 'ot-2', clave: 'CLAVE-2', estado: 'P', jsonOT: { ESTADO: 'P' } },
    { id: 'ot-3', clave: 'CLAVE-3', estado: 'X', jsonOT: { ESTADO: 'X' } }
  ])
  const parsedSnapshot = extractComprobanteOtStatusSnapshot({
    ACEPVISITA: { hora_llegada: '10:00' },
    [COMPROBANTE_OT_SNAPSHOT_KEY]: snapshot
  })
  assert.ok(parsedSnapshot)
  assert.equal(
    resolveComprobanteOtEstado(
      { id: 'ot-2', clave: 'CLAVE-2', estado: 'DISPONIBLE', jsonOT: { ESTADO: 'C' } },
      parsedSnapshot
    ),
    'Incompleta'
  )
  assert.equal(
    resolveComprobanteOtEstado(
      { id: 'ot-other', clave: 'CLAVE-3', estado: 'DISPONIBLE', jsonOT: { ESTADO: 'C' } },
      parsedSnapshot
    ),
    'Cancelada'
  )

  // 4. Fallback limpio sin filtrar estados internos cuando jsonOT no trae ESTADO
  assert.equal(resolveComprobanteOtEstado({ estado: 'DISPONIBLE', jsonOT: null }), 'Completada')
  assert.equal(resolveComprobanteOtEstado({ estado: 'CODIFICADA', jsonOT: {} }), 'Completada')
  assert.equal(resolveComprobanteOtEstado({ estado: 'EN_PROCESO', jsonOT: null }), 'Incompleta')
  assert.equal(resolveComprobanteOtEstado({ estado: 'ANULADA', jsonOT: null }), 'Cancelada')

  console.log('comprobante-visita-ot-status.test.ts: ALL PASSED')
}

run()
