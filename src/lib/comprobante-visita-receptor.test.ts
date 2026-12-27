import assert from 'node:assert/strict'
import {
  extractAcepVisitaObject,
  extractComprobanteReceptorInfo,
  resolveComprobanteFirmaSrc
} from './comprobante-visita-receptor'

const run = () => {
  // 1. JSON plano con ACEPVISITA objeto
  const info1 = extractComprobanteReceptorInfo({
    comprobanteVisitaJSON: {
      ACEPVISITA: {
        rut_persona_recibe: '16062034-K',
        nombre_persona_recibe: 'Claudio Bahamonde'
      }
    }
  })
  assert.equal(info1.nombre, 'Claudio Bahamonde')
  assert.equal(info1.rut, '16.062.034-K')
  assert.equal(info1.firmaSrc, '')

  // 2. JSON con envoltura { data: [ { ACEPVISITA: { ... } } ] }
  const info2 = extractComprobanteReceptorInfo({
    comprobanteVisitaJSON: {
      data: [
        {
          CLAVE: '2025012133549PC-04',
          ACEPVISITA: {
            rut_persona_recibe: '16062034-K',
            nombre_persona_recibe: 'Claudio Bahamonde'
          }
        }
      ]
    }
  })
  assert.equal(info2.nombre, 'Claudio Bahamonde')
  assert.equal(info2.rut, '16.062.034-K')

  // 3. ACEPVISITA guardado como string JSON
  const { acepVisita } = extractAcepVisitaObject({
    ACEPVISITA: JSON.stringify({
      hora_llegada: '09:30',
      rut_persona_recibe: '17755838-9',
      nombre_persona_recibe: 'Marcela'
    })
  })
  assert.equal(acepVisita.hora_llegada, '09:30')
  assert.equal(acepVisita.rut_persona_recibe, '17755838-9')

  // 4. Fallback a ordenesTrabajo[].aceptacionVisita + formateo de RUT sin puntos/guion
  const infoFallback = extractComprobanteReceptorInfo({
    comprobanteVisitaJSON: { ACEPVISITA: '' },
    ordenesTrabajo: [
      {
        aceptacionVisita: {
          nombrePersonaRecibe: 'Diego Torres',
          rutPersonaRecibe: '17727853k'
        }
      }
    ]
  })
  assert.equal(infoFallback.nombre, 'Diego Torres')
  assert.equal(infoFallback.rut, '17.727.853-K')

  // 5. Firma en data URI, URL y base64 crudo PNG
  assert.equal(
    resolveComprobanteFirmaSrc({ firma: 'data:image/png;base64,AAAA' }, {}),
    'data:image/png;base64,AAAA'
  )
  assert.equal(
    resolveComprobanteFirmaSrc({}, { FIRMA: 'https://example.com/firma.png' }),
    'https://example.com/firma.png'
  )
  const rawPngBase64 = 'iVBORw0KGgo' + 'A'.repeat(80)
  assert.equal(
    resolveComprobanteFirmaSrc({ firma_persona_recibe: rawPngBase64 }, {}),
    `data:image/png;base64,${rawPngBase64}`
  )
  assert.equal(resolveComprobanteFirmaSrc({ firma: 'texto corto invalido' }, {}), '')

  console.log('comprobante-visita-receptor.test.ts: ALL PASSED')
}

run()
