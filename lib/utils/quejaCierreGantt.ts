import type { QuejaPlazoRun } from '@/lib/queries/useQuejaSeguimiento'
import { civilDate } from '@/lib/utils/dashboardQuejas'
import { esFechaCalendarioQms } from '@/lib/utils/qmsCalendar'

const DAY = 86_400_000
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const stamp = (value?: string | null) => value ? Date.parse(value) : NaN
const stages = [
  { id: 'quejas.evaluation', label: 'Recibido' },
  { id: 'quejas.investigation', label: 'Investigación' },
] as const

export function usaGanttCierre(estado: string, responsable: boolean) {
  return responsable ? estado === 'Resuelto' || estado === 'Finalizado'
    : estado === 'Finalizado' || estado === 'No Procede'
}

// El calendario QMS registra días civiles laborables, no horarios de oficina.
// Una fracción representa la porción real del día civil hábil transcurrida.
export function diasHabilesTranscurridos(start: number, end: number, snapshot: unknown): number | null {
  const calendar = obj(obj(snapshot).calendar)
  const weekdays = calendar.weekdays
  const holidays = Array.isArray(calendar.holidays) ? calendar.holidays.map(h => obj(h).date) : null
  if (!Array.isArray(weekdays) || !weekdays.length || !weekdays.every(n => Number.isInteger(n) && n >= 1 && n <= 7)
    || new Set(weekdays).size !== weekdays.length || !holidays || !holidays.every(esFechaCalendarioQms)
    || calendar.timezone !== 'America/Costa_Rica' || !Number.isFinite(start) || !Number.isFinite(end)
    || end < start || end - start > 3660 * DAY) return null
  const excluded = new Set(holidays)
  // Costa Rica mantiene UTC-06:00; cada medianoche civil es 06:00 UTC.
  let midnight = Date.parse(civilDate(new Date(start)) + 'T00:00:00-06:00')
  let total = 0
  for (; midnight < end; midnight += DAY) {
    const date = new Date(midnight - 6 * 3600000)
    if (weekdays.includes(date.getUTCDay() || 7) && !excluded.has(date.toISOString().slice(0, 10))) {
      total += Math.max(0, Math.min(end, midnight + DAY) - Math.max(start, midnight)) / DAY
    }
  }
  return total
}

export function calcularGanttCierre(
  queja: { estado: string; fecha: string; fecha_cierre?: string | null },
  runs: readonly QuejaPlazoRun[],
  aprobacion?: string | null,
) {
  const selected = stages.slice(0, queja.estado === 'No Procede' ? 1 : 2).map(stage => {
    // Igual que el tablero: primero localizar la última corrida cerrada pertinente,
    // luego validar su procedencia y transición. No sustituirla por una anterior favorable.
    const run = runs.filter(r => r.stage_id === stage.id && Number.isFinite(stamp(r.ended_at)))
      .sort((a, b) => stamp(b.started_at) - stamp(a.started_at) || a.id.localeCompare(b.id))[0]
    const start = stamp(run?.started_at), end = stamp(run?.ended_at), due = stamp(run?.expires_at)
    const rule = obj(obj(run?.snapshot).rule)
    const nominal = rule.day_type === 'business_days' && typeof rule.duration === 'number'
      && Number.isInteger(rule.duration) && rule.duration > 0 ? rule.duration : null
    const validEvent = stage.id === 'quejas.evaluation'
      ? run?.end_event === (queja.estado === 'No Procede' ? 'No Procede' : 'En Investigación')
      : run?.end_event === 'Resuelto' || run?.end_event === 'Pendiente de Revisión GC'
    const valid = run?.provenance === 'configured' && validEvent && Number.isFinite(start)
      && Number.isFinite(end) && Number.isFinite(due) && end >= start && due >= start
    const elapsed = valid ? diasHabilesTranscurridos(start, end, run.snapshot) : null
    return { ...stage, nominal, elapsed, status: !valid ? 'unknown' as const : end <= due ? 'ontime' as const : 'late' as const,
      start: valid ? start : null, end: valid ? end : null, due: valid ? due : null }
  })
  const starts = selected.flatMap(r => r.start === null ? [] : [r.start])
  const ends = selected.flatMap(r => r.end === null ? [] : [r.end])
  const limits = selected.flatMap(r => r.due === null ? [] : [r.due])
  const received = stamp(queja.fecha), closed = stamp(queja.fecha_cierre), approved = stamp(aprobacion)
  const actualStart = Number.isFinite(received) ? received : starts.length ? Math.min(...starts) : null
  const actualEnd = Number.isFinite(approved) ? approved : Number.isFinite(closed) ? closed : ends.length ? Math.max(...ends) : null
  const earliest = Math.min(...starts, actualStart ?? Infinity)
  const latest = Math.max(...ends, ...limits, actualEnd ?? -Infinity)
  // La cuadrícula comienza en medianoche civil y abarca también los límites,
  // aunque el expediente haya concluido antes. Sin fin conocido no hay escala.
  const midnight = (n: number) => Date.parse(civilDate(new Date(n)) + 'T00:00:00-06:00')
  const hasAxis = Number.isFinite(earliest) && Number.isFinite(latest) && latest >= earliest
  const origin = hasAxis ? midnight(earliest) : NaN
  const endAxis = hasAxis ? midnight(latest) + DAY : NaN
  const pct = (n: number | null) => n === null || !Number.isFinite(origin) || !Number.isFinite(endAxis)
    ? 0 : Math.min(100, Math.max(0, (n - origin) / Math.max(1, endAxis - origin) * 100))
  return { actualStart, actualEnd, axisStart: hasAxis ? origin : null, axisEnd: hasAxis ? endAxis : null, rows: selected.map(r => ({ ...r,
    offset: pct(r.start), width: Math.max(0, pct(r.end) - pct(r.start)), limit: pct(r.due),
  })) }
}

/** La escala no cambia al agrupar. Cada columna diaria o intervalo pertenece
 * a un mes; únicamente en históricos muy extensos se agrupan meses completos. */
export function columnasGantt(start: number | null, end: number | null, maxColumns: number) {
  type Column = { start: number; end: number; weight: number }
  type Month = Column & { count: number }
  if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end)
    || !Number.isInteger(maxColumns) || maxColumns < 1 || end <= start) {
    return { columns: [] as Column[], months: [] as Month[], step: 0, minStep: 0 }
  }
  const monthRanges: Column[] = []
  // Los extremos del eje son medianoches de Costa Rica (UTC-06).
  for (let first = start; first < end;) {
    const local = new Date(first - 6 * 3600000)
    const next = Math.min(end, Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1, 6))
    monthRanges.push({ start: first, end: next - 1, weight: (next - first) / DAY })
    first = next
  }
  const columns: Column[] = []
  const months: Month[] = []
  if (monthRanges.length > maxColumns) {
    // En históricos que abarcan más meses de los que caben, no inventar días.
    for (let i = 0; i < maxColumns; i++) {
      const first = monthRanges[Math.floor(i * monthRanges.length / maxColumns)]
      const last = monthRanges[Math.floor((i + 1) * monthRanges.length / maxColumns) - 1]
      const group = { start: first.start, end: last.end, weight: (last.end + 1 - first.start) / DAY }
      columns.push(group)
      months.push({ ...group, count: 1 })
    }
  } else {
    const count = Math.min(Math.ceil((end - start) / DAY), maxColumns)
    const allocation = monthRanges.map(() => 1)
    // Priorizar la división más larga, manteniendo siempre los cambios de mes.
    for (let remaining = count - allocation.length; remaining > 0; remaining--) {
      let best = -1
      for (let i = 0; i < monthRanges.length; i++) {
        if (allocation[i] >= monthRanges[i].weight) continue
        if (best < 0 || monthRanges[i].weight / allocation[i] > monthRanges[best].weight / allocation[best]) best = i
      }
      if (best < 0) break
      allocation[best]++
    }
    for (let i = 0; i < monthRanges.length; i++) {
      const range = monthRanges[i], count = allocation[i]
      months.push({ ...range, count })
      for (let j = 0; j < count; j++) {
        const first = range.start + Math.floor(j * range.weight / count) * DAY
        const next = Math.min(range.end + 1, range.start + Math.floor((j + 1) * range.weight / count) * DAY)
        columns.push({ start: first, end: next - 1, weight: (next - first) / DAY })
      }
    }
  }
  return { columns, months, step: Math.max(...columns.map(c => c.weight)), minStep: Math.min(...columns.map(c => c.weight)) }
}

export function formatoDuracionGantt(days: number | null) {
  if (days === null) return 'Sin datos evaluables'
  if (days < 1) return '< 1 día hábil'
  const rounded = Math.round(days * 10) / 10
  return (rounded === 1 && days !== 1 ? '≈ ' : '') + new Intl.NumberFormat('es-CR', { maximumFractionDigits: 1 }).format(rounded) + (rounded === 1 ? ' día hábil' : ' días hábiles')
}
