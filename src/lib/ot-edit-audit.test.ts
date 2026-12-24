import assert from 'node:assert/strict'
import {
  OT_AUDIT_KEY,
  OT_OBSERVACIONES_KEY,
  appendOtEditAudit,
  detectModifiedJsonFields,
  extractOtEditAudit
} from './ot-edit-audit'

const run = () => {
  const originalDate = '2026-12-22T18:11:00.000Z'

  // 1. OT sin ediciones previas
  const initial = extractOtEditAudit({ CLAVE: '001291', ESTADO: 'C' }, originalDate)
  assert.deepEqual(initial.cleanJson, { CLAVE: '001291', ESTADO: 'C' })
  assert.equal(initial.audit.generacionOriginal, originalDate)
  assert.equal(initial.audit.ediciones.length, 0)

  // 2. Primera edición: guarda generacionOriginal y agrega Edición 1
  const afterFirst = appendOtEditAudit(
    { CLAVE: '001291', ESTADO: 'C', RESPUESTA: { t_ambiente: 26.5 } },
    { CLAVE: '001291', ESTADO: 'C' },
    originalDate,
    {
      fecha: '2026-12-22T19:03:00.000Z',
      usuario: 'recepcion.qa',
      usuarioId: 'u-1',
      descripcion: 'Se corrigió la hora de generación según el comprobante de terreno.',
      camposModificados: ['Hora de generación']
    }
  )
  assert.ok(afterFirst[OT_AUDIT_KEY])
  const extractedFirst = extractOtEditAudit(afterFirst, '2026-12-22T18:29:00.000Z')
  assert.equal(OT_AUDIT_KEY in extractedFirst.cleanJson, false)
  assert.equal(extractedFirst.audit.generacionOriginal, originalDate)
  assert.equal(extractedFirst.audit.ediciones.length, 1)
  assert.equal(extractedFirst.audit.ediciones[0].numero, 1)
  assert.equal(extractedFirst.audit.ediciones[0].usuario, 'recepcion.qa')

  // 3. Segunda edición: conserva generacionOriginal y acumula Edición 2
  const afterSecond = appendOtEditAudit(
    { CLAVE: '001291', ESTADO: 'C', RESPUESTA: { t_ambiente: 27.1 } },
    afterFirst,
    '2026-12-22T18:29:00.000Z',
    {
      fecha: '2026-12-22T19:18:00.000Z',
      usuario: 'usuario.qa',
      usuarioId: 'u-2',
      descripcion: 'Se corrigió T° ambiente.',
      camposModificados: ['JSON de la OT']
    }
  )
  const extractedSecond = extractOtEditAudit(afterSecond, '2026-12-22T18:29:00.000Z')
  assert.equal(extractedSecond.audit.generacionOriginal, originalDate)
  assert.equal(extractedSecond.audit.ediciones.length, 2)
  assert.equal(extractedSecond.audit.ediciones[1].numero, 2)
  assert.equal(extractedSecond.audit.ediciones[1].usuario, 'usuario.qa')
  assert.deepEqual(extractedSecond.audit.ediciones[1].camposModificados, ['JSON de la OT'])

  // 4. Detección de campos específicos modificados en el JSON
  const modifiedFields = detectModifiedJsonFields(
    {
      CLAVE: '256001',
      RESPUESTA: { codigo_equipo: 'D-0-09', t_ambiente: 25.0, item_obs: 'Obs 1', controles: [{ a: 1 }] }
    },
    {
      CLAVE: '256001',
      RESPUESTA: { codigo_equipo: 'D-0-10', t_ambiente: 27.1, item_obs: 'Obs 1', controles: [{ a: 2 }] }
    }
  )
  assert.deepEqual(modifiedFields, ['Código de equipo', 'T° ambiente (°C)', 'Controles'])

  // 5. Observaciones de la OT: se persisten fuera del JSON limpio y se preservan en ediciones posteriores
  const withObs = appendOtEditAudit(
    { CLAVE: '256001', ESTADO: 'C' },
    afterSecond,
    '2026-12-22T18:29:00.000Z',
    {
      fecha: '2026-12-22T19:30:00.000Z',
      usuario: 'usuario.qa',
      usuarioId: 'u-2',
      descripcion: 'Se agregó observación interna.',
      camposModificados: ['Observaciones de la OT']
    },
    'Cliente solicitó copia de respaldo'
  )
  const extractedObs = extractOtEditAudit(withObs, '2026-12-22T18:29:00.000Z')
  assert.equal(OT_OBSERVACIONES_KEY in extractedObs.cleanJson, false)
  assert.equal(extractedObs.observacionesOT, 'Cliente solicitó copia de respaldo')

  console.log('ot-edit-audit.test.ts: all assertions passed')
}

run()
