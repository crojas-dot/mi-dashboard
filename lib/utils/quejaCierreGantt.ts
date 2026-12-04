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

type Calendar = { weekdays: number[]; holidays: Set<string> }
const midnight = (n: number) => Date.parse(civilDate(new Date(n)) + 'T00:00:00-06:00')

function calendarFrom(snapshot: unknown): Calendar | null {
  const calendar = obj(obj(snapshot).calendar)
  const weekdays = calendar.weekdays
  const holidays = Array.isArray(calendar.holidays) ? calendar.holidays.map(h => obj(h).date) : null
  if (!Array.isArray(weekdays) || !weekdays.length || !weekdays.every(n => Number.isInteger(n) && n >= 1 && n <= 7)
    || new Set(weekdays).size !== weekdays.length || !holidays || !holidays.every(esFechaCalendarioQms)
    || calendar.timezone !== 'America/Costa_Rica') return null
  return { weekdays, holidays: new Set(holidays) }
}

function isWorkingDay(day: number, calendar: Calendar) {
  const local = new Date(day - 6 * 3600000)
  return calendar.weekdays.includes(local.getUTCDay() || 7) && !calendar.holidays.has(local.toISOString().slice(0, 10))
}

// Igual que qms_due: el primer día contado es el posterior a la recepción.
function advanceBusinessDays(start: number, days: number, calendar: Calendar) {
  let day = midnight(start)
  for (let safety = 0; days > 0 && safety < 30000; safety++) {
    day += DAY
    if (isWorkingDay(day, calendar)) days--
  }
  return days === 0 ? day : null
}

// El calendario QMS registra días civiles laborables, no horarios de oficina.
export function diasHabilesTranscurridos(start: number, end: number, snapshot: unknown): number | null {
  const calendar = calendarFrom(snapshot)
  if (!calendar || !Number.isFinite(start) || !Number.isFinite(end) || end < start || end - start > 3660 * DAY) return null
  let total = 0
  for (let day = midnight(start); day < end; day += DAY) {
    if (isWorkingDay(day, calendar)) total += Math.max(0, Math.min(end, day + DAY) - Math.max(start, day)) / DAY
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
  const received = stamp(queja.fecha), closed = stamp(queja.fecha_cierre), approved = stamp(aprobacion)
  const actualStart = Number.isFinite(received) ? received : starts.length ? Math.min(...starts) : null
  const actualEnd = Number.isFinite(approved) ? approved : Number.isFinite(closed) ? closed : ends.length ? Math.max(...ends) : null
  const earliest = actualStart ?? Infinity
  // El horizonte es una referencia visual de 3 + 15 días hábiles, no un nuevo
  // vencimiento. Usar las versiones capturadas en las corridas originales.
  const originalCalendar = (stage: string) => runs
    .filter(r => r.stage_id === stage && r.provenance === 'configured' && Number.isFinite(stamp(r.started_at)))
    .sort((a, b) => stamp(a.started_at) - stamp(b.started_at))
    .map(r => calendarFrom(r.snapshot)).find((c): c is Calendar => c !== null) ?? null
  const evaluation = originalCalendar(stages[0].id)
  const investigation = originalCalendar(stages[1].id)
  const firstCalendar = evaluation ?? investigation
  const secondCalendar = investigation ?? evaluation
  const evaluationEnd = Number.isFinite(earliest) && firstCalendar ? advanceBusinessDays(earliest, 3, firstCalendar) : null
  const horizon = selected.length === 1 ? evaluationEnd
    : evaluationEnd !== null && secondCalendar ? advanceBusinessDays(evaluationEnd, 15, secondCalendar) : null
  const latest = Math.max(...ends, ...selected.flatMap(r => r.due === null ? [] : [r.due]), actualEnd ?? -Infinity, horizon ?? -Infinity)
  const hasAxis = Number.isFinite(earliest) && Number.isFinite(latest) && latest >= earliest
  const origin = hasAxis ? midnight(earliest) : NaN
  const endAxis = hasAxis ? midnight(latest) + DAY : NaN
  const dayCount = hasAxis ? Math.round((endAxis - origin) / DAY) : 0
  const dayIndex = (n: number | null) => n === null || !hasAxis || n < origin || n >= endAxis ? null : Math.floor((midnight(n) - origin) / DAY)
  const nonWorkingDays = Array.from({ length: dayCount }, (_, i) => {
    const day = origin + i * DAY
    const calendar = selected.length === 1 || evaluationEnd === null || day <= evaluationEnd ? firstCalendar : secondCalendar
    return calendar ? !isWorkingDay(day, calendar) : null
  })
  return { actualStart, actualEnd, axisStart: hasAxis ? origin : null, axisEnd: hasAxis ? endAxis : null, dayCount, nonWorkingDays, rows: selected.map(r => ({
    ...r, startDayIndex: dayIndex(r.start), endDayIndex: dayIndex(r.end), limitDayIndex: dayIndex(r.due),
  })) }
}

/** Cada celda diaria conserva su índice. En rangos largos, solo la cabecera
 * se agrupa por semanas dentro de cada mes; la escala diaria sigue intacta. */
export function columnasGantt(start: number | null, end: number | null) {
  const columns: { start: number; end: number; weight: number; index: number; week: number }[] = []
  const months: { start: number; end: number; weight: number; index: number }[] = []
  if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) return { columns, months, weekly: false }
  const days = Math.round((end - start) / DAY)
  const weekly = days > 35
  for (let first = start; first < end;) {
    const local = new Date(first - 6 * 3600000)
    const next = Math.min(end, Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1, 6))
    months.push({ start: first, end: next - 1, weight: (next - first) / DAY, index: (first - start) / DAY })
    let week = 1
    for (let day = first; day < next;) {
      const stop = Math.min(next, day + (weekly ? 7 : 1) * DAY)
      columns.push({ start: day, end: stop - 1, weight: (stop - day) / DAY, index: (day - start) / DAY, week: week++ })
      day = stop
    }
    first = next
  }
  return { columns, months, weekly }
}

export function formatoDuracionGantt(days: number | null) {
  if (days === null) return 'Sin datos evaluables'
  if (days < 1) return 'Mismo día'
  const rounded = Math.round(days * 10) / 10
  return new Intl.NumberFormat('es-CR', { maximumFractionDigits: 1 }).format(rounded) + (rounded === 1 ? ' día hábil' : ' días hábiles')
}
