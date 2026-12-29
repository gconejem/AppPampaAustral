import assert from 'node:assert/strict'
import {
  formatLabFormularioOptionWithCode,
  getLabFormularioOptions,
  resolveLabFormularioOptionText
} from './lab-formularios'

const run = () => {
  // 1. Verificar las 12 opciones de Item en R-12-03001 (LBDOCVER)
  const expectedItems: Array<[string, string]> = [
    ['S401', 'Bases Granular'],
    ['S402', 'Cama de Apoyo'],
    ['S403', 'Cama de Arena'],
    ['S404', 'Mejoramiento'],
    ['S405', 'Relleno'],
    ['S466', 'Sello'],
    ['S410', 'Sub base'],
    ['S411', 'Sub rasante'],
    ['S412', 'Terraplen'],
    ['S413', 'Carpeta granular'],
    ['S414', 'Carpeta de rodado'],
    ['S415', 'Plataforma']
  ]
  const items = getLabFormularioOptions('R-12-03001', 'Item')
  assert.equal(items.length, expectedItems.length)
  for (const [erp, texto] of expectedItems) {
    assert.equal(resolveLabFormularioOptionText('R-12-03001', 'Item', erp), texto)
    assert.equal(formatLabFormularioOptionWithCode('R-12-03001', 'Item', erp), `${erp} · ${texto}`)
  }

  // 2. Verificar insensibilidad a mayúsculas, espacios y búsqueda por código de formulario
  assert.equal(resolveLabFormularioOptionText('R-12-03', 'item', ' s405 '), 'Relleno')
  assert.equal(formatLabFormularioOptionWithCode('R-12-03', 'item', ' s405 '), 'S405 · Relleno')

  // 3. Verificar fallback limpio cuando el código no existe en LBDOCVER o viene vacío
  assert.equal(resolveLabFormularioOptionText('R-12-03001', 'Item', '204-01'), '204-01')
  assert.equal(formatLabFormularioOptionWithCode('R-12-03001', 'Item', '204-01'), '204-01')
  assert.equal(formatLabFormularioOptionWithCode('R-12-03001', 'Item', ''), '')
  assert.equal(formatLabFormularioOptionWithCode('R-12-03001', 'Item', null), '')

  // 4. Verificar resolución de códigos ERP en R-12-39010 (Hormigón Fresco)
  assert.equal(resolveLabFormularioOptionText('R-12-39010', 'Tipo de Probeta', '3MATHORPCI'), 'Cilíndricas (300x150)')
  assert.equal(resolveLabFormularioOptionText('R-12-39010', 'Tipo de Probeta', '3MATHORC15'), 'Cúbica (150x150)')
  assert.equal(resolveLabFormularioOptionText('R-12-39010', 'Ensayo Solicitado', 'PH001'), 'Compresión')
  assert.equal(resolveLabFormularioOptionText('R-12-39010', 'Ensayo Solicitado', 'PH002'), 'Flexión')
  assert.equal(resolveLabFormularioOptionText('R-12-39010', 'Ensayo Solicitado', 'Otro ensayo'), 'Otro ensayo')

  console.log('lab-formularios.test.ts: ALL PASSED')
}

run()
