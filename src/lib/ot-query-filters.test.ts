import assert from 'node:assert/strict'
import { buildOtWhereFilter } from './ot-query-filters'

const run = () => {
  // 1. Con agendaIds válidos: prioriza agendaId y omite fechas y filtros generales
  const byAgendaIds = buildOtWhereFilter({
    agendaIds: '240, 238, abc, 256',
    fechaInicio: '2026-12-01',
    fechaFin: '2026-12-22',
    clienteId: '10',
    obraId: '20'
  })
  assert.deepEqual(byAgendaIds, {
    agendaId: { in: [240, 238, 256] }
  })

  // 2. Sin agendaIds: aplica rango de fechas sobre agenda.fechaInicio (no createdAt y sin filtrar estado de visita)
  const byDateRange = buildOtWhereFilter({
    fechaInicio: '2026-12-01',
    fechaFin: '2026-12-22'
  })
  assert.equal('createdAt' in byDateRange, false)
  assert.equal('estado' in (byDateRange.agenda || {}), false)
  assert.deepEqual(byDateRange, {
    agenda: {
      fechaInicio: {
        gte: new Date('2026-12-01T00:00:00.000Z'),
        lte: new Date('2026-12-22T23:59:59.999Z')
      }
    }
  })

  // 3. Solo fechaInicio o solo fechaFin
  assert.deepEqual(buildOtWhereFilter({ fechaInicio: '2026-12-01' }), {
    agenda: { fechaInicio: { gte: new Date('2026-12-01T00:00:00.000Z') } }
  })
  assert.deepEqual(buildOtWhereFilter({ fechaFin: '2026-12-22' }), {
    agenda: { fechaInicio: { lte: new Date('2026-12-22T23:59:59.999Z') } }
  })

  // 4. Combinación con filtros generales (simples y múltiples) sin estado de visita
  const combined = buildOtWhereFilter({
    fechaInicio: '2026-12-01',
    fechaFin: '2026-12-22',
    clienteId: '42',
    obraId: '99',
    sectorComercial: 'Construcción, Minería',
    comuna: 'Concepción'
  })
  assert.deepEqual(combined, {
    agenda: {
      fechaInicio: {
        gte: new Date('2026-12-01T00:00:00.000Z'),
        lte: new Date('2026-12-22T23:59:59.999Z')
      },
      clienteId: 42,
      obraId: 99,
      sectorComercial: { in: ['Construcción', 'Minería'] },
      comuna: 'Concepción'
    }
  })

  // 5. agendaIds inválido o vacío cae al modo general
  const invalidAgendaIds = buildOtWhereFilter({
    agendaIds: ' , nope ',
    fechaInicio: '2026-12-01',
    fechaFin: '2026-12-01'
  })
  assert.deepEqual(invalidAgendaIds, {
    agenda: {
      fechaInicio: {
        gte: new Date('2026-12-01T00:00:00.000Z'),
        lte: new Date('2026-12-01T23:59:59.999Z')
      }
    }
  })

  // 6. Sin parámetros retorna objeto vacío
  assert.deepEqual(buildOtWhereFilter({}), {})

  console.log('ot-query-filters.test.ts: all assertions passed')
}

run()
