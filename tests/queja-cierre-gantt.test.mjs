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
  assert.equal(formatoDuracionGantt(rows[0].elapsed), 'Mismo día')
  assert.equal(rows[1].status, 'late')
  assert.equal(rows[1].elapsed, 5)
  assert.equal(rows[1].nominal, 15)
  assert.notEqual(rows[0].limitDayIndex, rows[1].limitDayIndex)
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


test('caso rápido: 18 días hábiles desde el día posterior, días naturales y barra de una celda', () => {
  const received = '2026-11-25T14:00:00Z'
  const closed = '2026-11-25T20:00:00Z'
  const a = run('a', 'evaluation', received, '2026-11-25T16:00:00Z', '2026-12-01T05:59:59.999Z', 'En Investigación')
  const b = run('b', 'investigation', a.ended_at, closed, '2026-12-17T05:59:59.999Z', 'Resuelto')
  const q = { estado: 'Finalizado', fecha: received, fecha_cierre: closed }
  const data = calcularGanttCierre(q, [a, b])
  assert.equal(data.axisStart, Date.parse('2026-11-25T00:00:00-06:00'))
  assert.equal(data.axisEnd, Date.parse('2026-12-22T00:00:00-06:00'))
  assert.equal(data.dayCount, 27)
  assert.equal(data.nonWorkingDays.slice(1).filter(x => x === false).length, 18)
  assert.equal(data.nonWorkingDays.filter(x => x === true).length, 8)
  for (const row of data.rows) {
    assert.equal(row.startDayIndex, 0)
    assert.equal(row.endDayIndex, 0)
    assert.equal(row.endDayIndex - row.startDayIndex + 1, 1)
    assert.equal(formatoDuracionGantt(row.elapsed), 'Mismo día')
    assert.equal(row.status, 'ontime')
  }
  assert.notEqual(data.rows[0].limitDayIndex, data.rows[1].limitDayIndex)
  assert.deepEqual(Array.from(data.rows[0].deadlineDays).flatMap((x,i) => x ? [i] : []), [1,2,5])
  assert.equal(data.rows[1].deadlineDays.filter(Boolean).length, 15)
  assert.equal(data.rows[0].limitDayIndex, 5) // 30 nov, tercer hábil posterior a recepción
  assert.equal(data.rows[1].limitDayIndex, 21) // 16 dic
  const axis = columnasGantt(data.axisStart, data.axisEnd)
  assert.equal(axis.weekly, false)
  assert.equal(axis.columns.length, 27)
  assert.deepEqual(Array.from(axis.months, m => m.weight), [6,21])
  assert.ok(axis.columns.every(c => c.weight === 1))
  const holiday = r => ({ ...r, snapshot: { ...r.snapshot, calendar: { ...r.snapshot.calendar, holidays: [{ date: '2026-12-01', description: 'Feriado' }] } } })
  const shifted = calcularGanttCierre(q, [holiday(a), holiday(b)])
  assert.equal(shifted.axisEnd, Date.parse('2026-12-23T00:00:00-06:00'))
  assert.equal(shifted.nonWorkingDays[6], true)
  const long = calcularGanttCierre({ ...q, fecha_cierre: '2027-01-12T20:00:00Z' }, [a, { ...b, ended_at: '2027-01-12T18:00:00Z' }])
  assert.equal(long.axisEnd, Date.parse('2027-01-13T00:00:00-06:00'))
  assert.equal(long.rows[1].status, 'late')
  assert.equal(long.rows[1].endDayIndex, long.dayCount - 1)
  const weeks = columnasGantt(long.axisStart, long.axisEnd)
  assert.equal(weeks.weekly, true)
  assert.equal(weeks.columns.reduce((sum,c) => sum + c.weight, 0), long.dayCount)
  assert.ok(weeks.columns.every(c => c.weight <= 7))
  for (const c of weeks.columns) assert.equal(c.index, (c.start - long.axisStart) / 86400000)
})

test('No Procede conserva tres días hábiles, fin de semana y una sola fila', () => {
  const q = { estado: 'No Procede', fecha: '2026-11-27T14:00:00Z', fecha_cierre: '2026-11-27T20:00:00Z' }
  const a = run('a', 'evaluation', q.fecha, q.fecha_cierre, '2026-12-03T05:59:59.999Z', 'No Procede')
  const data = calcularGanttCierre(q, [a])
  assert.equal(data.rows.length, 1)
  assert.equal(data.dayCount, 6)
  assert.equal(data.axisEnd, Date.parse('2026-12-03T00:00:00-06:00'))
  assert.deepEqual(Array.from(data.nonWorkingDays), [false,true,true,false,false,false])
  assert.equal(data.rows[0].limitDayIndex, 5)
  const historical = calcularGanttCierre(q, [])
  assert.equal(historical.rows[0].status, 'unknown')
  assert.equal(historical.rows[0].startDayIndex, null)
  assert.ok(historical.nonWorkingDays.every(day => day === null))
})

test('duraciones en lenguaje natural sin símbolos técnicos', () => {
  assert.equal(formatoDuracionGantt(1), '1 día hábil')
  assert.equal(formatoDuracionGantt(1.01), '1 día hábil')
  assert.equal(formatoDuracionGantt(.5), 'Mismo día')
  assert.equal(formatoDuracionGantt(2), '2 días hábiles')
  assert.equal(columnasGantt(null, null).columns.length, 0)
})

test('ambas etapas atrasadas: conserva límites, días hábiles por fila y extensión real', () => {
  const received = '2026-11-25T14:00:00Z'
  const a = run('a', 'evaluation', received, '2026-12-02T14:00:00Z', '2026-12-01T05:59:59.999Z', 'En Investigación')
  const b = run('b', 'investigation', a.ended_at, '2027-01-04T14:00:00Z', '2026-12-24T05:59:59.999Z', 'Resuelto')
  b.snapshot.calendar.holidays = [{ date: '2026-12-01', description: 'Feriado' }]
  const data = calcularGanttCierre({ estado: 'Finalizado', fecha: received, fecha_cierre: b.ended_at }, [a,b])
  assert.deepEqual(Array.from(data.rows, r => r.status), ['late','late'])
  assert.ok(data.rows.every(r => r.endDayIndex > r.limitDayIndex))
  assert.equal(data.rows[0].deadlineDays.filter(Boolean).length, 3)
  assert.equal(data.rows[1].deadlineDays.filter(Boolean).length, 15)
  assert.equal(data.rows[0].nonWorkingDays[6], false)
  assert.equal(data.rows[1].nonWorkingDays[6], true)
  assert.equal(data.rows[1].endDayIndex, data.dayCount - 1)
  assert.equal(data.axisEnd, Date.parse('2027-01-05T00:00:00-06:00'))
})
