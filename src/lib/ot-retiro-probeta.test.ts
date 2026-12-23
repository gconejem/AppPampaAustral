import assert from 'node:assert/strict'
import {
  buildRetirosByMuestreoMap,
  isRetiroConfirmadoEstado,
  resolveOtEstadoRetiroProbeta
} from './ot-retiro-probeta'

const makeMuestreo = (overrides: Record<string, any> = {}) => ({
  clave: '197002',
  fklbdocver: 'R-12-39010',
  estado: 'COMPLETADA',
  estadoOriginal: 'C',
  numeroTarjeta: ['30306'],
  tipoOT: { codigo: 'R-12-39' },
  jsonOT: {
    FKLBDOCVER: 'R-12-39010',
    RESPUESTA: {
      cantidad_probetas: 3,
      probetas: [
        { dias: 7, cantidad: '1' },
        { dias: 28, cantidad: '2' }
      ],
      nTarjetaArray: ['30306']
    }
  },
  ...overrides
})

const run = () => {
  // 1. Estados confirmados de retiro
  assert.equal(isRetiroConfirmadoEstado('C'), true)
  assert.equal(isRetiroConfirmadoEstado('COMPLETADA'), true)
  assert.equal(isRetiroConfirmadoEstado('DISPONIBLE'), true)
  assert.equal(isRetiroConfirmadoEstado('CODIFICADA'), true)
  assert.equal(isRetiroConfirmadoEstado('CODIFICADA_PARCIAL'), true)
  assert.equal(isRetiroConfirmadoEstado('P'), false)
  assert.equal(isRetiroConfirmadoEstado('EN_PROCESO'), false)
  assert.equal(isRetiroConfirmadoEstado('A'), false)
  assert.equal(isRetiroConfirmadoEstado('X'), false)
  assert.equal(isRetiroConfirmadoEstado('CANCELADA'), false)
  assert.equal(isRetiroConfirmadoEstado('ANULADA'), false)
  assert.equal(isRetiroConfirmadoEstado('EN_REVISION'), false)

  // 2. OTs que NO son R-12-39 -> NO_APLICA
  const emptyMap = new Map()
  assert.equal(
    resolveOtEstadoRetiroProbeta({ fklbdocver: 'R-12-03010', tipoOT: { codigo: 'R-12-03' }, estado: 'C' }, emptyMap),
    'NO_APLICA'
  )
  assert.equal(
    resolveOtEstadoRetiroProbeta({ fklbdocver: 'R-12-99004', tipoOT: { codigo: 'R-12-99' }, estado: 'C' }, emptyMap),
    'NO_APLICA'
  )

  // 3. R-12-39 cancelada, anulada, sin probetas o con jsonOT de retiro -> NO_APLICA
  assert.equal(resolveOtEstadoRetiroProbeta(makeMuestreo({ estado: 'CANCELADA', estadoOriginal: 'X' }), emptyMap), 'NO_APLICA')
  assert.equal(resolveOtEstadoRetiroProbeta(makeMuestreo({ estado: 'ANULADA', estadoOriginal: 'ANULADA' }), emptyMap), 'NO_APLICA')
  assert.equal(
    resolveOtEstadoRetiroProbeta(
      makeMuestreo({
        jsonOT: { FKLBDOCVER: 'R-12-39010', RESPUESTA: { probetas: [], cantidad_probetas: 0 } }
      }),
      emptyMap
    ),
    'NO_APLICA'
  )
  assert.equal(
    resolveOtEstadoRetiroProbeta(
      makeMuestreo({
        jsonOT: { FKLBDOCVER: 'R-12-99004', RESPUESTA: { ot_muestreo: '123446' } }
      }),
      emptyMap
    ),
    'NO_APLICA'
  )

  // 4. R-12-39 sin retiros o solo con retiro pendiente/revisión/cancelado -> SIN_RETIRAR
  const retirosNoConfirmados = buildRetirosByMuestreoMap([
    { estado: 'P', jsonOT: { RESPUESTA: { ot_muestreo: '197002' } } },
    { estado: 'EN_REVISION', jsonOT: { RESPUESTA: { ot_muestreo: '197002' } } },
    { estado: 'X', jsonOT: { RESPUESTA: { ot_muestreo: '197002' } } }
  ])
  assert.equal(resolveOtEstadoRetiroProbeta(makeMuestreo(), emptyMap), 'SIN_RETIRAR')
  assert.equal(resolveOtEstadoRetiroProbeta(makeMuestreo(), retirosNoConfirmados), 'SIN_RETIRAR')

  // 5. R-12-39 con retiro confirmado (C, DISPONIBLE, CODIFICADA) -> RETIRADO
  for (const estadoRetiro of ['C', 'COMPLETADA', 'DISPONIBLE', 'CODIFICADA']) {
    const map = buildRetirosByMuestreoMap([
      {
        estado: estadoRetiro,
        numeroTarjeta: ['30306'],
        jsonOT: { RESPUESTA: { ot_muestreo: '197002', nTarjetaArray: ['30306'] } }
      }
    ])
    assert.equal(resolveOtEstadoRetiroProbeta(makeMuestreo(), map), 'RETIRADO')
  }

  // 6. Retiro parcial por tarjetas múltiples -> SIN_RETIRAR hasta cubrir todas
  const muestreoMultiTarjeta = makeMuestreo({
    clave: '300001',
    numeroTarjeta: ['50001', '50002'],
    jsonOT: {
      FKLBDOCVER: 'R-12-39010',
      RESPUESTA: { cantidad_probetas: 4, nTarjetaArray: ['50001', '50002'] }
    }
  })
  const retiroParcialTarjeta = buildRetirosByMuestreoMap([
    { estado: 'C', numeroTarjeta: ['50001'], jsonOT: { RESPUESTA: { ot_muestreo: '300001', nTarjetaArray: ['50001'] } } }
  ])
  assert.equal(resolveOtEstadoRetiroProbeta(muestreoMultiTarjeta, retiroParcialTarjeta), 'SIN_RETIRAR')
  const retiroCompletoTarjeta = buildRetirosByMuestreoMap([
    { estado: 'C', numeroTarjeta: ['50001'], jsonOT: { RESPUESTA: { ot_muestreo: '300001', nTarjetaArray: ['50001'] } } },
    { estado: 'DISPONIBLE', numeroTarjeta: ['50002'], jsonOT: { RESPUESTA: { ot_muestreo: '300001', nTarjetaArray: ['50002'] } } }
  ])
  assert.equal(resolveOtEstadoRetiroProbeta(muestreoMultiTarjeta, retiroCompletoTarjeta), 'RETIRADO')

  // 7. Retiro parcial por cantidad explícita -> SIN_RETIRAR hasta cubrir cantidad_probetas
  const retiroParcialCantidad = buildRetirosByMuestreoMap([
    { estado: 'C', jsonOT: { RESPUESTA: { ot_muestreo: '197002', cantidad_retirada: 2 } } }
  ])
  assert.equal(resolveOtEstadoRetiroProbeta(makeMuestreo(), retiroParcialCantidad), 'SIN_RETIRAR')
  const retiroCompletoCantidad = buildRetirosByMuestreoMap([
    { estado: 'C', jsonOT: { RESPUESTA: { ot_muestreo: '197002', cantidad_retirada: 2 } } },
    { estado: 'DISPONIBLE', jsonOT: { RESPUESTA: { ot_muestreo: '197002', cantidad_retirada: 1 } } }
  ])
  assert.equal(resolveOtEstadoRetiroProbeta(makeMuestreo(), retiroCompletoCantidad), 'RETIRADO')

  console.log('ot-retiro-probeta tests passed!')
}

run()
