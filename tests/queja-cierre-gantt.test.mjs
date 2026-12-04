import test from 'node:test'
import assert from 'node:assert/strict'
import { loadModule } from './load-module.mjs'
const { calcularGanttCierre, formatoDuracionGantt, usaGanttCierre, columnasGantt } = loadModule('lib/utils/quejaCierreGantt.ts')
const q = { estado: 'Finalizado', fecha: '2026-11-02T12:00:00Z', fecha_cierre: '2026-11-20T12:00:00Z' }
const run = (id, stage, start, end, due, event, overrides = {}) => ({
  id, stage_id: 'quejas.' + stage, started_at: start, ended_at: end, expires_at: due, end_event: event, provenance: 'configured',
  snapshot: { rule: { duration: stage === 'evaluation' ? 3 : 15, day_type: 'business_days' },
    calendar: { timezone: 'America/Costa_Rica', weekdays: [1,2,3,4,5], holidays: [{ date: '2026-11-03', description: 'Feriado sintético' }] } }, ...overrides,
})
const ev = run('e', 'evaluation', q.fecha, '2026-11-02T18:00:00Z', '2026-11-06T05:59:59Z', 'En Investigación')
const inv = run('i', 'investigation', '2026-11-02T18:00:00Z', '2026-11-10T18:00:00Z', '2026-11-09T12:00:00Z', 'Resuelto')

test('plazos exactos, calendario persistido, fracción hábil y marcas separadas', () => {
  const { rows } = calcularGanttCierre(q, [ev, inv])
  assert.equal(rows[0].status, 'ontime')
  assert.equal(rows[0].elapsed, .25)
  assert.equal(formatoDuracionGantt(rows[0].elapsed), '< 1 día hábil')
  assert.equal(rows[1].status, 'late')
  assert.equal(rows[1].elapsed, 5)
  assert.equal(rows[1].nominal, 15)
  assert.notEqual(rows[0].limit, rows[1].limit)
  const equal = calcularGanttCierre(q, [{ ...ev, ended_at: ev.expires_at }])
  assert.equal(equal.rows[0].status, 'ontime')
})

test('No Procede no inventa investigación; históricos y plazo ausente quedan neutros', () => {
  const no = calcularGanttCierre({ ...q, estado: 'No Procede' }, [{ ...ev, end_event: 'No Procede' }, inv])
  assert.equal(no.rows.length, 1)
  assert.equal(no.rows[0].status, 'ontime')
  for (const runs of [[], [{ ...ev, expires_at: null }], [{ ...ev, provenance: 'legacy_unknown' }]]) {
    const row = calcularGanttCierre(q, runs).rows[0]
    assert.equal(row.status, 'unknown')
    assert.equal(row.elapsed, null)
    assert.equal(row.due, null)
  }
  const noCalendar = calcularGanttCierre(q, [{ ...ev, snapshot: {} }]).rows[0]
  assert.equal(noCalendar.elapsed, null)
  assert.equal(noCalendar.nominal, null)
})

test('reapertura usa la última corrida cerrada sin acreditar dos ni rescatar una anterior favorable', () => {
  const newer = run('r', 'investigation', '2026-11-12T12:00:00Z', '2026-11-16T12:00:00Z', '2026-11-19T12:00:00Z', 'Resuelto')
  assert.equal(calcularGanttCierre(q, [newer, inv, ev]).rows[1].status, 'ontime')
  assert.equal(calcularGanttCierre(q, [inv, { ...newer, expires_at: null }]).rows[1].status, 'unknown')
  assert.equal(calcularGanttCierre(q, [inv, { ...newer, ended_at: null }]).rows[1].status, 'late')
})

test('contrato por rol y estado', () => {
  for (const [estado, calidad, responsable] of [
    ['Resuelto', false, true], ['Finalizado', true, true], ['No Procede', true, false],
    ['En Investigación', false, false], ['Pendiente de Revisión GC', false, false],
  ]) {
    assert.equal(usaGanttCierre(estado, false), calidad)
    assert.equal(usaGanttCierre(estado, true), responsable)
  }
})


test('escala civil CR compartida, fechas agrupadas y columnas sin huecos', () => {
  const data = calcularGanttCierre(q, [ev, inv])
  assert.equal(data.axisStart, Date.parse('2026-11-02T00:00:00-06:00'))
  assert.equal(data.axisEnd, Date.parse('2026-11-21T00:00:00-06:00'))
  for (const max of [4, 8, 14]) {
    const axis = columnasGantt(data.axisStart, data.axisEnd, max)
    const cols = axis.columns
    assert.equal(cols.length, max)
    assert.equal(cols[0].start, data.axisStart)
    assert.equal(cols.at(-1).end + 1, data.axisEnd)
    assert.equal(cols.reduce((sum, c) => sum + c.weight, 0), 19)
    assert.ok(axis.step - axis.minStep <= 1)
    for (let i = 1; i < cols.length; i++) assert.equal(cols[i].start, cols[i - 1].end + 1)
  }
  assert.equal(data.rows[0].offset + data.rows[0].width, data.rows[1].offset)
  assert.equal(columnasGantt(null, null, 4).columns.length, 0)
})


test('duración redondeada a uno conserva concordancia singular y explicita aproximación', () => {
  assert.equal(formatoDuracionGantt(1), '1 día hábil')
  assert.equal(formatoDuracionGantt(1.01), '≈ 1 día hábil')
  assert.equal(formatoDuracionGantt(.5), '< 1 día hábil')
})


test('meses agrupados sin cruzar su límite y días consecutivos cuando hay espacio', () => {
  const start = Date.parse('2026-11-27T00:00:00-06:00')
  const end = Date.parse('2026-12-22T00:00:00-06:00')
  const full = columnasGantt(start, end, 26)
  assert.equal(full.columns.length, 25)
  assert.equal(full.months.length, 2)
  assert.equal(full.months[0].count, 4)
  assert.equal(full.months[1].count, 21)
  assert.ok(full.columns.every(c => c.weight === 1))
  for (const max of [4, 10]) {
    const narrow = columnasGantt(start, end, max)
    assert.equal(narrow.columns.length, max)
    assert.equal(narrow.months.length, 2)
    assert.equal(narrow.columns.reduce((sum, c) => sum + c.weight, 0), 25)
    assert.ok(narrow.columns.some(c => c.start === Date.parse('2026-12-01T00:00:00-06:00')))
    for (let i = 1; i < narrow.columns.length; i++) assert.equal(narrow.columns[i].start, narrow.columns[i - 1].end + 1)
  }
  const historical = columnasGantt(start, Date.parse('2028-01-01T00:00:00-06:00'), 4)
  assert.equal(historical.months.length, 4)
  assert.equal(historical.columns.at(-1).end + 1, Date.parse('2028-01-01T00:00:00-06:00'))
})


test('el calendario termina en el período real y no añade un mes por un vencimiento futuro', () => {
  const received = '2026-11-27T14:00:00Z'
  const completed = '2026-11-30T20:00:00Z'
  const a = run('a', 'evaluation', received, '2026-11-30T16:00:00Z', '2026-12-02T23:00:00Z', 'En Investigación')
  const b = run('b', 'investigation', a.ended_at, completed, '2026-12-21T23:00:00Z', 'Resuelto')
  const closed = { estado: 'Finalizado', fecha: received, fecha_cierre: completed }
  const data = calcularGanttCierre(closed, [a, b])
  assert.equal(data.axisEnd, Date.parse('2026-12-01T00:00:00-06:00'))
  assert.equal(columnasGantt(data.axisStart, data.axisEnd, 26).months.length, 1)
  assert.equal(columnasGantt(data.axisStart, data.axisEnd, 26).columns.length, 4)
  assert.ok(data.rows.every(row => row.status === 'ontime' && row.limit === null))
  assert.equal(data.rows[1].due, Date.parse(b.expires_at))
  const crossing = calcularGanttCierre({ ...closed, fecha_cierre: '2026-12-03T19:00:00Z' }, [a, { ...b, ended_at: '2026-12-03T18:00:00Z' }])
  assert.equal(columnasGantt(crossing.axisStart, crossing.axisEnd, 26).months.length, 2)
  assert.notEqual(crossing.rows[0].limit, null)
  assert.equal(crossing.rows[1].limit, null)
})
