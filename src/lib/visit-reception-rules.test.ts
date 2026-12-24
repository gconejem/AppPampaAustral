import assert from 'node:assert/strict'

import {
  isActiveSuspensionTerrenoOt,
  normalizeOtEstado,
  resolveAgendaEstadoOnComprobante,
  resolveVisitReceptionOutcome,
  shouldPromoteAgendaToSuspendidaTerreno
} from './visit-reception-rules'

const run = () => {
  // 1. Todas las OTs Completadas -> RECIBIDA_OK, todas pasan a Disponible
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'COMPLETADA', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'C', tipoOT: { codigo: 'R-12-39' } }
    ])
    assert.equal(res.estadoResultante, 'RECIBIDA_OK')
    assert.deepEqual(res.otIdsALiberar, ['ot-1', 'ot-2'])
  }

  // 2. OTs Completadas y OTs Incompletas -> RECIBIDA_OK, solo Completadas a Disponible, incompletas bloqueadas
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'COMPLETADA', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'EN_PROCESO', tipoOT: { codigo: 'R-12-39' } },
      { id: 'ot-3', estado: 'P', tipoOT: { codigo: 'R-12-27' } },
      { id: 'ot-4', estado: 'A', tipoOT: { codigo: 'R-12-58' } }
    ])
    assert.equal(res.estadoResultante, 'RECIBIDA_OK')
    assert.deepEqual(res.otIdsALiberar, ['ot-1'])
    assert.equal(res.incompletasCount, 3)
  }

  // 3. OTs Completadas y OTs Canceladas -> RECIBIDA_OK, solo Completadas a Disponible, canceladas mantienen estado
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'C', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'CANCELADA', tipoOT: { codigo: 'R-12-39' } },
      { id: 'ot-3', estado: 'X', tipoOT: { codigo: 'R-12-27' } }
    ])
    assert.equal(res.estadoResultante, 'RECIBIDA_OK')
    assert.deepEqual(res.otIdsALiberar, ['ot-1'])
    assert.equal(res.canceladasCount, 2)
  }

  // 4. OTs Completadas y OTs Anuladas -> RECIBIDA_OK, solo Completadas a Disponible, anuladas quedan anuladas
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'COMPLETADA', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'ANULADA', tipoOT: { codigo: 'R-12-39' } }
    ])
    assert.equal(res.estadoResultante, 'RECIBIDA_OK')
    assert.deepEqual(res.otIdsALiberar, ['ot-1'])
    assert.equal(res.anuladasCount, 1)
  }

  // 5. OT de suspensión en terreno Completada -> SUSPENDIDA_TERRENO, funciona como OT completada (pasa a Disponible)
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-susp', estado: 'C', fklbdocver: 'X-1001', tipoOT: { codigo: 'X-1' } }
    ])
    assert.equal(res.estadoResultante, 'SUSPENDIDA_TERRENO')
    assert.deepEqual(res.otIdsALiberar, ['ot-susp'])
    assert.equal(res.tieneSuspensionCompletada, true)
  }

  // 6. [MARCADO EN ROJO] OTs Completadas y OTs En Revisión -> RECIBIDA_PARCIAL, Completadas a Disponible, observadas mantienen estado
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'COMPLETADA', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'EN_REVISION', tipoOT: { codigo: 'R-12-39' } }
    ])
    assert.equal(res.estadoResultante, 'RECIBIDA_PARCIAL')
    assert.deepEqual(res.otIdsALiberar, ['ot-1'])
    assert.equal(res.enRevisionCount, 1)
  }

  // 6b. Re-recepción desde RECIBIDA_PARCIAL: una ya DISPONIBLE y otra aún EN_REVISION -> sigue RECIBIDA_PARCIAL
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'DISPONIBLE', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'EN_REVISION', tipoOT: { codigo: 'R-12-39' } }
    ])
    assert.equal(res.estadoResultante, 'RECIBIDA_PARCIAL')
    assert.deepEqual(res.otIdsALiberar, [])
  }

  // 6c. Re-recepción desde RECIBIDA_PARCIAL tras resolver la OT observada a COMPLETADA -> pasa a RECIBIDA_OK y libera solo la nueva
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'DISPONIBLE', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'COMPLETADA', tipoOT: { codigo: 'R-12-39' } }
    ])
    assert.equal(res.estadoResultante, 'RECIBIDA_OK')
    assert.deepEqual(res.otIdsALiberar, ['ot-2'])
  }

  // 7. Todas las OTs pendientes de resolución -> EN_REVISION, no se liberan OTs
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'EN_REVISION', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'EN_REVISION', tipoOT: { codigo: 'R-12-39' } }
    ])
    assert.equal(res.estadoResultante, 'EN_REVISION')
    assert.deepEqual(res.otIdsALiberar, [])
    assert.equal(res.enRevisionCount, 2)
  }

  // 7b. OTs en revisión + incompleta/cancelada (sin ninguna completada ni liberada) -> EN_REVISION, no se liberan OTs
  {
    const res = resolveVisitReceptionOutcome([
      { id: 'ot-1', estado: 'EN_REVISION', tipoOT: { codigo: 'R-12-03' } },
      { id: 'ot-2', estado: 'P', tipoOT: { codigo: 'R-12-39' } }
    ])
    assert.equal(res.estadoResultante, 'EN_REVISION')
    assert.deepEqual(res.otIdsALiberar, [])
  }

  // Normalización de códigos raw
  assert.equal(normalizeOtEstado('c'), 'COMPLETADA')
  assert.equal(normalizeOtEstado('p'), 'EN_PROCESO')
  assert.equal(normalizeOtEstado('a'), 'AGENDADA')
  assert.equal(normalizeOtEstado('x'), 'CANCELADA')
  // 8. Sincronización automática de SUSPENDIDA_TERRENO por OT X-1
  {
    const otSuspActiva = { id: 'ot-s1', estado: 'C', fklbdocver: 'X-1001', tipoOT: { codigo: 'X-1' } }
    const otSuspCancelada = { id: 'ot-s2', estado: 'X', fklbdocver: 'X-1001', tipoOT: { codigo: 'X-1' } }
    const otSuspAnulada = { id: 'ot-s3', estado: 'ANULADA', fklbdocver: 'X-1001', tipoOT: { codigo: 'X-1' } }
    const otNormal = { id: 'ot-n1', estado: 'C', fklbdocver: 'R-12-03', tipoOT: { codigo: 'R-12-03' } }
    assert.equal(isActiveSuspensionTerrenoOt(otSuspActiva), true)
    assert.equal(isActiveSuspensionTerrenoOt(otSuspCancelada), false)
    assert.equal(isActiveSuspensionTerrenoOt(otSuspAnulada), false)
    assert.equal(isActiveSuspensionTerrenoOt(otNormal), false)
    // Promoción desde estados previos a recepción
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('CREADA', [otSuspActiva]), true)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('AGENDADA', [otSuspActiva]), true)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('COMPLETADA', [otNormal, otSuspActiva]), true)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('COMPLETADA', [otNormal, otSuspCancelada, otSuspAnulada]), false)
    // No sobreescribir estados post-recepción ni cerrados
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('SUSPENDIDA_TERRENO', [otSuspActiva]), false)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('EN_REVISION', [otSuspActiva]), false)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('RECIBIDA_PARCIAL', [otSuspActiva]), false)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('RECIBIDA_OK', [otSuspActiva]), false)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('CODIFICADA', [otSuspActiva]), false)
    assert.equal(shouldPromoteAgendaToSuspendidaTerreno('ANULADA', [otSuspActiva]), false)
    // Resolución al recibir comprobante (UpdateLBRUTAS / ACEPVISITA)
    assert.equal(resolveAgendaEstadoOnComprobante('AGENDADA', [otSuspActiva]), 'SUSPENDIDA_TERRENO')
    assert.equal(resolveAgendaEstadoOnComprobante('COMPLETADA', [otSuspActiva]), 'SUSPENDIDA_TERRENO')
    assert.equal(resolveAgendaEstadoOnComprobante('SUSPENDIDA_TERRENO', []), 'SUSPENDIDA_TERRENO')
    assert.equal(resolveAgendaEstadoOnComprobante('AGENDADA', [otNormal]), 'COMPLETADA')
    assert.equal(resolveAgendaEstadoOnComprobante('AGENDADA', [otSuspCancelada]), 'COMPLETADA')
    assert.equal(resolveAgendaEstadoOnComprobante('RECIBIDA_OK', [otNormal]), 'RECIBIDA_OK')
    assert.equal(resolveAgendaEstadoOnComprobante('CODIFICADA', [otSuspActiva]), 'CODIFICADA')
  }
  console.log('ALL visit-reception-rules TESTS PASSED')
}

run()
