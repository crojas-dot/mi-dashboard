import { tipoVisible } from '@/lib/constants/quejas'
import { diasHabilesTranscurridos } from '@/lib/utils/qmsCalendar'

export type PeriodChoice = 'year' | 'six' | 'previous'
export interface DashboardPeriod { start: string; end: string; months: string[]; label: string; year: number }
export interface DashboardCase { id: string; fecha: string; tipo?: string | null; categoria?: string | null; estado: string; area_afectada: string | null; plazo_filtro?: 'por_vencer' | 'vencidos' | 'sin_plazo' | 'completados' | null }
export interface DashboardRun { id: string; case_id: string; stage_id: string; started_at: string; expires_at: string | null; ended_at: string | null; end_event: string | null; provenance: string; snapshot?: unknown }
export interface DashboardEvent { id: number; case_id: string; occurred_at: string }
export interface DashboardSentResponse { id: string; queja_id: string; created_at: string; sent_at: string | null; status: string; tipo: string }
export interface CountMetric { good: number; total: number }
export interface StageMetric extends CountMetric { average: number | null; nominal: number | null; durationTotal: number; averageOnTime: boolean | null }
export const OPEN_STATES = ['Recibido', 'En Investigación', 'Pendiente de Revisión GC', 'Resuelto'] as const
export const STATES = [...OPEN_STATES, 'Finalizado', 'No Procede', 'Otros'] as const
const clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit' })
const monthName = new Intl.DateTimeFormat('es-CR', { month: 'short', year: 'numeric', timeZone: 'UTC' })
export function civilDate(value: string | Date) {
  const parts = Object.fromEntries(clock.formatToParts(new Date(value)).map(p => [p.type, p.value]))
  return parts.year + '-' + parts.month + '-' + parts.day
}
function monthAt(index: number) {
  return new Date(Date.UTC(Math.floor(index / 12), index % 12, 1)).toISOString().slice(0, 7)
}
export function dashboardPeriod(choice: PeriodChoice, now = new Date()): DashboardPeriod {
  const [y, m] = civilDate(now).split('-').map(Number)
  const current = y * 12 + m - 1
  const first = choice === 'six' ? current - 5 : (y - (choice === 'previous' ? 1 : 0)) * 12
  const last = choice === 'previous' ? y * 12 - 1 : current
  const months = Array.from({ length: last - first + 1 }, (_, i) => monthAt(first + i))
  const label = choice === 'six' ? monthName.format(new Date(months[0] + '-01T00:00:00Z')) + ' – ' + monthName.format(new Date(months[months.length - 1] + '-01T00:00:00Z')) : String(choice === 'previous' ? y - 1 : y)
  return { start: months[0] + '-01T00:00:00-06:00', end: monthAt(last + 1) + '-01T00:00:00-06:00', months, label, year: y }
}
const inPeriod = (value: string, p: DashboardPeriod) => Date.parse(value) >= Date.parse(p.start) && Date.parse(value) < Date.parse(p.end)
const validRun = (r: DashboardRun) => r.provenance === 'configured' && !!r.ended_at && !!r.expires_at &&
  Number.isFinite(Date.parse(r.started_at)) && Number.isFinite(Date.parse(r.expires_at)) && Date.parse(r.ended_at) >= Date.parse(r.started_at)
const evaluable = (r: DashboardRun) => validRun(r) && (
  r.stage_id === 'quejas.evaluation' && ['En Investigación', 'No Procede'].includes(r.end_event ?? '') ||
  r.stage_id === 'quejas.investigation' && ['Pendiente de Revisión GC', 'Resuelto'].includes(r.end_event ?? ''))
const onTime = (r: DashboardRun) => Date.parse(r.ended_at!) <= Date.parse(r.expires_at!)
const eligibleDecision = (q: DashboardCase) => tipoVisible(q) !== 'Felicitación' && tipoVisible(q) !== '—' &&
  [...OPEN_STATES.slice(1), 'Finalizado', 'No Procede'].includes(q.estado)
const proceeds = (q: DashboardCase) => eligibleDecision(q) && q.estado !== 'No Procede'

export function summarizeDashboard(period: DashboardPeriod, cases: DashboardCase[], events: DashboardEvent[], runs: DashboardRun[], responses: DashboardSentResponse[] = []) {
  const cohort = cases.filter(q => inPeriod(q.fecha, period))
  const byId = new Map(cases.map(q => [q.id, q]))
  const monthly = period.months.map(month => ({ month, received: 0, resolvedOnTime: 0, resolvedLate: 0, resolvedEvaluable: 0 }))
  const byMonth = new Map(monthly.map(m => [m.month, m]))
  const distribution = STATES.map(state => ({ state, count: cohort.filter(q => state === 'Otros' ? !(STATES.slice(0, -1) as readonly string[]).includes(q.estado) : q.estado === state).length }))
  const decisions = cohort.filter(eligibleDecision)
  const areas = new Map<string, number>()
  for (const q of cohort) {
    const m = byMonth.get(civilDate(q.fecha).slice(0, 7)); if (m) m.received++
    if (proceeds(q) && q.area_afectada?.trim()) {
      const area = q.area_afectada.trim(); areas.set(area, (areas.get(area) ?? 0) + 1)
    }
  }
  const runsByCase = new Map<string, DashboardRun[]>()
  for (const r of runs) { const group = runsByCase.get(r.case_id) ?? []; group.push(r); runsByCase.set(r.case_id, group) }
  let resolutionTotal = 0, resolutionGood = 0, sumDays = 0, durationTotal = 0, observed = 0
  const consumed = new Set<string>()
  // Una resolución observada puede cerrar un caso ingresado en otro período.
  // Una ejecución de investigación no puede acreditar dos resoluciones.
  for (const event of [...events].sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at) || a.id - b.id)) {
    if (!inPeriod(event.occurred_at, period)) continue
    const q = byId.get(event.case_id); if (!q) continue
    observed++
    const matching = (runsByCase.get(event.case_id) ?? [])
      .filter(r => r.stage_id === 'quejas.investigation' && !!r.ended_at && Date.parse(r.ended_at) <= Date.parse(event.occurred_at))
      .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at) || a.id.localeCompare(b.id))[0]
    if (!matching || consumed.has(matching.id) || !evaluable(matching)) continue
    consumed.add(matching.id)
    resolutionTotal++
    const m = byMonth.get(civilDate(event.occurred_at).slice(0, 7)); if (m) m.resolvedEvaluable++
    if (Date.parse(event.occurred_at) <= Date.parse(matching.expires_at!)) {
      resolutionGood++; if (m) m.resolvedOnTime++
    } else if (m) m.resolvedLate++
  }
  // La aprobación interna no equivale al envío. Anclar al momento de creación
  // del correo final evita atribuirlo a una investigación reabierta después.
  const countedResponses = new Set<string>()
  const countedRuns = new Set<string>()
  for (const response of [...responses].sort((a,b) => Date.parse(a.sent_at ?? '') - Date.parse(b.sent_at ?? '') || a.id.localeCompare(b.id))) {
    if (response.tipo !== 'final' || response.status !== 'sent' || !response.sent_at || !inPeriod(response.sent_at, period)
      || countedResponses.has(response.id)) continue
    const q = byId.get(response.queja_id)
    const created = Date.parse(response.created_at)
    const sent = Date.parse(response.sent_at)
    if (!q || !Number.isFinite(created) || created > sent || created < Date.parse(q.fecha)) continue
    const candidates = (runsByCase.get(q.id) ?? []).filter(r => !!r.ended_at && Date.parse(r.ended_at) <= created
      && (r.stage_id === 'quejas.investigation' || r.stage_id === 'quejas.evaluation' && r.end_event === 'No Procede'))
      .sort((a,b) => Date.parse(b.ended_at!) - Date.parse(a.ended_at!) || Date.parse(b.started_at) - Date.parse(a.started_at) || a.id.localeCompare(b.id))
    const matching = candidates[0]
    if (!matching || !evaluable(matching) || countedRuns.has(matching.id)) continue
    const elapsed = diasHabilesTranscurridos(Date.parse(q.fecha), sent, matching.snapshot)
    if (elapsed === null) continue
    countedResponses.add(response.id); countedRuns.add(matching.id)
    sumDays += elapsed; durationTotal++
  }
  const stageMetric = (stage: string): StageMetric => {
    const completed = runs.filter(r => r.stage_id === stage && r.ended_at && inPeriod(r.ended_at, period) && evaluable(r))
    const durations = completed.flatMap(r => {
      const elapsed = diasHabilesTranscurridos(Date.parse(r.started_at), Date.parse(r.ended_at!), r.snapshot)
      const rule = (r.snapshot as { rule?: { duration?: unknown; day_type?: unknown } } | null)?.rule
      const nominal = rule?.day_type === 'business_days' && typeof rule.duration === 'number' && Number.isInteger(rule.duration) && rule.duration > 0 ? rule.duration : null
      return elapsed === null ? [] : [{ elapsed, nominal }]
    })
    const average = durations.length ? durations.reduce((sum, d) => sum + d.elapsed, 0) / durations.length : null
    // No presentar un plazo único si en el período coexistieron versiones distintas.
    const limits = new Set(durations.map(d => d.nominal))
    const nominal = limits.size === 1 ? durations[0].nominal : null
    return { good: completed.filter(onTime).length, total: completed.length, average, nominal,
      durationTotal: durations.length, averageOnTime: average !== null && nominal !== null ? average <= nominal : null }
  }
  const activeCases = cohort.filter(q => (OPEN_STATES as readonly string[]).includes(q.estado))
  const overdue = activeCases.filter(q => q.estado !== 'Resuelto' && q.plazo_filtro === 'vencidos').length
  const current = activeCases.filter(q => q.estado === 'Resuelto' || q.plazo_filtro === 'por_vencer').length
  return {
    received: cohort.length, distribution, monthly,
    active: activeCases.length, overdue, current, unknownDeadline: activeCases.length - overdue - current,
    procedure: { good: decisions.filter(proceeds).length, total: decisions.length },
    resolution: { good: resolutionGood, total: resolutionTotal }, observed,
    average: durationTotal ? sumDays / durationTotal : null, durationTotal,
    evaluation: stageMetric('quejas.evaluation'), investigation: stageMetric('quejas.investigation'),
    areas: [...areas].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area, 'es-CR')).slice(0, 5),
  }
}
export type DashboardMetrics = ReturnType<typeof summarizeDashboard>
