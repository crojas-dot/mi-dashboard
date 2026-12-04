'use client'

import { useId, useState, type ReactNode } from 'react'
import type { StageMetric, DashboardMetrics } from '@/lib/utils/dashboardQuejas'

const fmt = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 })
const monthFmt = new Intl.DateTimeFormat('es-CR', { month: 'short', timeZone: 'UTC' })
const colors = ['#024796', '#719AC9', '#D3A028', '#198754', '#91A49B', '#A5ABB3', '#D7DCE2']
const primary = '#024796', success = '#198754', danger = '#DE4041', neutral = '#A5ABB3', track = '#E9EDF1'
const shortStates = ['Recibido', 'Investigación', 'Revisión GC', 'Por publicar', 'Finalizado', 'No procede', 'Otros']
const pct = (value: number | null) => value === null ? '—' : fmt.format(value) + '%'

export const CARD = 'min-w-0 rounded-card border border-qms-border bg-qms-surface p-4 sm:p-5 print:p-3 print:rounded-lg print:border-slate-200 print:bg-white print:shadow-none print:break-inside-avoid'
export const KPI_GRID = 'grid grid-cols-1 gap-4 md:grid-cols-3 @max-[980px]:grid-cols-1 print:grid-cols-3 print:gap-3'
export const MAIN_GRID = 'grid grid-cols-1 gap-4 @min-[1000px]:grid-cols-[minmax(0,13fr)_minmax(0,7fr)] print:grid-cols-[1.65fr_1fr] print:gap-3'
export const LOWER_GRID = 'grid grid-cols-1 gap-4 lg:grid-cols-2 print:grid-cols-2 print:gap-3'
const KPI_HEIGHT = 'min-h-[236px] sm:py-4'
const MAIN_HEIGHT = 'min-h-[350px]'
const LOWER_HEIGHT = 'min-h-[270px]'
export const dashboardGeometry = { kpi: KPI_HEIGHT, main: MAIN_HEIGHT, lower: LOWER_HEIGHT }

function Card({ title, height, children }: { title: string; height: string; children: ReactNode }) {
  return <section className={CARD + ' ' + height}>
    <h2 className="text-lg font-semibold leading-snug text-qms-dark">{title}</h2>
    {children}
  </section>
}
function Dot({ color }: { color: string }) {
  return <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
}
function SplitBar({ parts, total, label }: { parts: { count: number; color: string }[]; total: number; label: string }) {
  const id = useId()
  return <svg role="img" aria-label={label} viewBox="0 0 100 8" preserveAspectRatio="none" className="block h-3.5 w-full">
    <defs><clipPath id={id}><rect width="100" height="8" rx="4" /></clipPath></defs>
    <rect width="100" height="8" rx="4" fill={track} />
    <g clipPath={'url(#' + id + ')'}>{total > 0 && parts.map((part, i) => <rect key={i} x={parts.slice(0,i).reduce((sum, p) => sum + p.count, 0) / total * 100} width={part.count / total * 100} height="8" fill={part.color} />)}</g>
  </svg>
}
function DurationBar({ average, target, label }: { average: number | null; target: number | null; label: string }) {
  return <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="block h-3.5 w-full" role="img" aria-label={label}>
    <rect width="100" height="8" rx="4" fill={track} />
    {average !== null && target !== null && target > 0 && <rect width={Math.min(100, average / target * 100)} height="8" rx="4" fill={average <= target ? success : danger} />}
  </svg>
}
function duration(value: number | null) {
  if (value === null) return '—'
  if (value < 1) return '< 1 día hábil'
  const rounded = Math.round(value)
  return fmt.format(rounded) + (rounded === 1 ? ' día hábil' : ' días hábiles')
}
function Procedure({ data }: { data: DashboardMetrics }) {
  const { good, total } = data.procedure
  const no = total - good
  const p = total ? good / total * 100 : null
  return <Card title="Procedencia de solicitudes" height={KPI_HEIGHT}>
    <p className="mt-2 text-sm text-qms-muted">{total ? fmt.format(total) + ' solicitudes evaluadas' : 'Sin datos evaluables'}</p>
    <div className="mt-5 flex justify-between gap-2 text-xl font-semibold tabular-nums"><span className="text-qms-primary">{pct(p)}</span><span className="text-qms-muted">{pct(p === null ? null : 100 - p)}</span></div>
    <div className="mt-2"><SplitBar parts={[{count:good,color:primary},{count:no,color:neutral}]} total={total} label={total ? good + ' proceden, ' + no + ' no proceden' : 'Sin datos evaluables'} /></div>
    <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm text-qms-muted"><span className="flex items-center gap-1.5"><Dot color={primary}/>{fmt.format(good)} proceden</span><span className="flex items-center gap-1.5"><Dot color={neutral}/>{fmt.format(no)} no proceden</span></div>
  </Card>
}
function Average({ data }: { data: DashboardMetrics }) {
  return <Card title="Tiempo promedio de respuesta" height={KPI_HEIGHT}>
    <p className="mt-2 text-sm text-qms-muted">Desde recepción hasta envío de respuesta</p>
    <p className="mt-4 text-3xl font-semibold leading-tight tabular-nums text-qms-dark">{duration(data.average)}</p>
    <div className="mt-3"><DurationBar average={data.average} target={18} label={duration(data.average) + ', plazo esperado 18 días hábiles'} /></div>
    <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-qms-muted"><span>{data.durationTotal ? fmt.format(data.durationTotal) + (data.durationTotal === 1 ? ' respuesta enviada' : ' respuestas enviadas') : 'Sin datos evaluables'}</span><span>Plazo esperado: 18 días</span></div>
  </Card>
}
function Active({ data }: { data: DashboardMetrics }) {
  return <Card title="Expedientes activos" height={KPI_HEIGHT}>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><strong className="text-4xl font-semibold tabular-nums text-qms-dark">{fmt.format(data.active)}</strong>
      <div className="flex flex-wrap gap-1.5 text-xs font-medium"><span className="rounded-md bg-[#E8F4ED] px-2 py-1 text-[#146C43]">{fmt.format(data.current)} al día</span><span className="rounded-md bg-[#FCEBEC] px-2 py-1 text-[#B4232A]">{fmt.format(data.overdue)} vencidos</span>
      {data.unknownDeadline > 0 && <span className="rounded-md bg-qms-neutral-soft px-2 py-1 text-qms-muted">{fmt.format(data.unknownDeadline)} sin plazo</span>}</div>
    </div>
    <div className="mt-3"><SplitBar total={data.active} parts={[{count:data.current,color:success},{count:data.overdue,color:danger},{count:data.unknownDeadline,color:neutral}]} label={data.current + ' al día, ' + data.overdue + ' vencidos' + (data.unknownDeadline ? ', ' + data.unknownDeadline + ' sin plazo' : '')}/></div>
    <div data-dashboard-active-legend className="mt-3 grid grid-cols-2 gap-2 text-xs text-qms-muted">
      {data.distribution.slice(0, 4).map((s, i) => <span key={s.state} className="flex min-w-0 items-center gap-1 rounded-md border border-qms-border bg-[#F8FAFC] px-2 py-2"><Dot color={colors[i]}/><span className="flex-1 whitespace-nowrap">{shortStates[i]}</span><strong className="shrink-0 tabular-nums text-qms-dark">{fmt.format(s.count)}</strong></span>)}
    </div>
  </Card>
}
function Trend({ data, report = false }: { data: DashboardMetrics; report?: boolean }) {
  const [focused, setFocused] = useState<string | null>(null)
  const active = data.monthly.find(m => m.month === focused)
  const max = Math.max(1, ...data.monthly.flatMap(m => [m.received, m.resolvedOnTime, m.resolvedLate]))
  const step = Math.max(1, Math.ceil(max / 3)), top = step * 3
  const width = report ? 940 : 620, base = 218, plot = 180, left = 43, slot = (width - left - 10) / data.monthly.length
  const bar = Math.min(report ? 36 : 23, slot * .27)
  const labelSize = Math.min(12, Math.max(8, (bar + 2) / Math.max(1, String(max).length) / .62))
  const label = (month: string) => monthFmt.format(new Date(month + '-01T00:00:00Z')).replace('.', '')
  return <Card title="Tendencia mensual" height={MAIN_HEIGHT}>
    <div data-dashboard-trend-legend className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-qms-muted">
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-qms-primary" />Recibidas</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-qms-success" />A tiempo</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#DE4041]" />Vencidas</span>
    </div>
    <div data-dashboard-trend-frame className="mt-3">
    <svg data-dashboard-trend viewBox={`0 0 ${width} 250`} className="block h-auto w-full" role="group" aria-label="Volumen mensual por fecha de recepción y resolución">
      {[0, 1, 2, 3].map(n => <g key={n}><line x1={left} y1={base - n * plot / 3} x2={width - 10} y2={base - n * plot / 3} stroke={track} /><text x="34" y={base - n * plot / 3 + 4} textAnchor="end" className="fill-qms-muted text-[14px]">{n * step}</text></g>)}
      {data.monthly.map((m, i) => {
        const x = left + slot * (i + .5)
        const series = [{ value: m.received, color: primary }, { value: m.resolvedOnTime, color: success }, { value: m.resolvedLate, color: danger }]
        const description = label(m.month) + ': ' + m.received + ' recibidas; ' + m.resolvedOnTime + ' a tiempo; ' + m.resolvedLate + ' vencidas'
        return <g key={m.month} tabIndex={0} role="img" aria-label={description} className="cursor-default focus:outline-none"
          onMouseEnter={() => setFocused(m.month)} onMouseLeave={() => setFocused(null)} onFocus={() => setFocused(m.month)} onBlur={() => setFocused(null)}>
          <title>{description}</title>
          <rect x={x - slot / 2 + 2} y="24" width={slot - 4} height="197" rx="5" fill={focused === m.month ? '#F0F4F8' : 'transparent'} />
          {series.map((item, j) => {
            const h = item.value / top * plot
            const bx = x + (j - 1.5) * bar + (j - 1) * 2
            return item.value > 0 && <g key={j}><rect x={bx} y={base - h} width={bar} height={h} rx="2" fill={item.color}/><text x={bx + bar / 2} y={base - h - 5} textAnchor="middle" fontSize={labelSize} className="fill-qms-muted font-medium tabular-nums">{item.value}</text></g>
          })}
          <text x={x} y="240" textAnchor="middle" className="fill-qms-muted text-[14px]">{label(m.month)}</text>
        </g>
      })}
    </svg>
    </div>
    <p data-dashboard-trend-note aria-live="polite" className="mt-2 min-h-5 text-center text-sm text-qms-muted">{active ? label(active.month) + ': ' + active.received + ' recibidas, ' + active.resolvedOnTime + ' a tiempo, ' + active.resolvedLate + ' vencidas' : data.resolution.total ? '' : 'Sin resoluciones evaluables en el período'}</p>
  </Card>
}
function Distribution({ data }: { data: DashboardMetrics }) {
  const total = data.received
  return <Card title="Distribución por estado" height={MAIN_HEIGHT}>
    <div data-dashboard-distribution className="mt-5 flex flex-wrap items-center justify-center gap-5">
      <svg data-dashboard-donut viewBox="0 0 132 132" className="w-[200px] max-w-full shrink-0" role="img" aria-label={total + ' solicitudes del período'}>
        <circle cx="66" cy="66" r="54" fill="none" stroke={track} strokeWidth="11" />
        {data.distribution.map((s, i) => {
          const p = total ? s.count / total * 100 : 0
          const at = total ? data.distribution.slice(0, i).reduce((sum, item) => sum + item.count, 0) / total * 100 : 0
          return p > 0 && <circle key={s.state} cx="66" cy="66" r="54" fill="none" stroke={colors[i]} strokeWidth="11" pathLength="100" strokeDasharray={p + ' ' + (100 - p)} strokeDashoffset={-at} transform="rotate(-90 66 66)"><title>{shortStates[i] + ': ' + s.count + ', ' + pct(p)}</title></circle>
        })}
        <text x="66" y="60" textAnchor="middle" className="fill-qms-dark text-[26px] font-semibold">{fmt.format(total)}</text>
        <text x="66" y="78" textAnchor="middle" className="fill-qms-muted text-[10px]">Solicitudes</text>
      </svg>
      <ul data-dashboard-distribution-legend className="min-w-0 flex-1 basis-[180px] space-y-2">
        {data.distribution.map(s => {
          const i = data.distribution.indexOf(s)
          return <li key={s.state} className="flex min-w-0 items-center gap-1.5 text-sm text-qms-muted"><span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[i] }} /><span className="flex-1">{shortStates[i]}</span><span className="shrink-0 whitespace-nowrap tabular-nums text-qms-muted"><strong className="font-semibold text-qms-dark">{fmt.format(s.count)}</strong><span className="ml-3 inline-block min-w-10 text-right">{pct(total ? s.count / total * 100 : null)}</span></span></li>
        })}
      </ul>
    </div>
  </Card>
}
function Areas({ data }: { data: DashboardMetrics }) {
  const max = Math.max(1, ...data.areas.map(a => a.count))
  return <Card title="Top áreas afectadas" height={LOWER_HEIGHT}>
    <p data-dashboard-areas-caption className="mt-1 text-sm text-qms-muted">Solicitudes que proceden</p>
    {data.areas.length ? <ul data-dashboard-areas className="mt-4 space-y-3">{data.areas.map(a => <li key={a.area} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(64px,1fr)_auto] items-center gap-2 text-sm">
      <span data-dashboard-area-name className="truncate text-qms-dark" title={a.area}>{a.area}</span><svg role="img" aria-label={a.area + ': ' + a.count} viewBox="0 0 100 7" preserveAspectRatio="none" className="h-3.5 w-full"><rect width="100" height="7" rx="3.5" fill={track} /><rect width={a.count / max * 100} height="7" rx="3.5" fill={primary} /></svg><strong className="tabular-nums">{a.count}</strong>
    </li>)}</ul> : <p className="py-9 text-center text-sm text-qms-muted">Sin áreas registradas en solicitudes que proceden.</p>}
  </Card>
}
function Stage({ label, metric }: { label: string; metric: StageMetric }) {
  const value = metric.average === null ? '—' : metric.average < 1 ? '< 1' : fmt.format(Math.round(metric.average))
  const caption = metric.average === null ? '—' : metric.nominal === null ? duration(metric.average) : value + ' de ' + metric.nominal + ' días hábiles'
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-medium text-qms-dark">{label}</span><strong className="tabular-nums text-qms-dark">{caption}</strong></div>
    <div data-dashboard-stage-bar className="mt-2"><DurationBar average={metric.average} target={metric.nominal} label={label + ': ' + caption}/></div>
    <p className="mt-2 text-sm text-qms-muted">{metric.total ? metric.good + ' de ' + metric.total + ' a tiempo' : 'Sin datos evaluables'}</p>
  </div>
}
function Kpis({ data }: { data: DashboardMetrics }) {
  return <div className={KPI_GRID}><Procedure data={data}/><Average data={data}/><Active data={data}/></div>
}
function StageCompliance({ data }: { data: DashboardMetrics }) {
  return <Card title="Tiempo promedio por etapa" height={LOWER_HEIGHT}>
    <p className="mt-1 text-sm text-qms-muted">Duración habitual frente al plazo permitido</p>
    <div data-dashboard-stages className="mt-4 space-y-5"><Stage label="Evaluación inicial" metric={data.evaluation}/><Stage label="Investigación" metric={data.investigation}/></div>
  </Card>
}

export default function QuejasSummary({ data }: { data: DashboardMetrics }) {
  return <div data-dashboard-graphics className="@container space-y-4 print:space-y-3">
    <Kpis data={data} />
    <div className={MAIN_GRID}><Trend data={data} /><Distribution data={data} /></div>
    <div className={LOWER_GRID}><Areas data={data} /><StageCompliance data={data} /></div>
  </div>
}

function ReportFooter({ page }: { page: 1 | 2 }) {
  return <div data-dashboard-print-footer className="hidden print:flex items-center justify-between gap-3 border-t border-qms-border pt-2 text-qms-muted">
    <span>ECA-QMS · Sistema de Gestión de Calidad (ISO 9001)</span>
    <span className="whitespace-nowrap">Página {page} de 2</span>
  </div>
}

/** Solo impresión: reusa los mismos indicadores, sin consultas ni cálculos adicionales. */
export function DashboardPrintReport({ data, period, generated }: { data: DashboardMetrics; period: string; generated: string }) {
  return <div data-dashboard-report className="hidden print:block">
    <div data-dashboard-sheet="1" className="print:break-after-page print:p-[10mm] print:box-border print:w-full">
      <div data-dashboard-print-meta className="hidden print:flex items-center justify-between gap-4 border-b-2 border-[#024796] pb-2">
        <div className="min-w-0"><p className="font-bold text-qms-primary">ECA-QMS</p><h1 className="font-semibold text-qms-primary">Reporte de Indicadores del SGC · Quejas</h1></div>
        <div className="shrink-0 text-right text-qms-muted"><p>Período: {period}</p><p>Generado: {generated}</p></div>
      </div>
      <div data-dashboard-report-kpis><Kpis data={data} /></div>
      <div data-dashboard-report-trend><Trend data={data} report /></div>
      <ReportFooter page={1} />
    </div>
    <div data-dashboard-sheet="2" className="print:break-after-avoid print:p-[10mm] print:box-border print:w-full">
      <div data-dashboard-print-meta data-dashboard-print-secondary className="hidden print:flex items-center justify-between gap-4 border-b border-qms-border pb-2">
        <h1 className="font-semibold text-qms-primary">ECA-QMS · Indicadores de Quejas</h1>
        <p className="shrink-0 text-right text-qms-muted">Período: {period}</p>
      </div>
      <div data-dashboard-report-detail className="grid grid-cols-2 gap-5"><Distribution data={data} /><Areas data={data} /></div>
      <div data-dashboard-report-stages><StageCompliance data={data} /></div>
      <ReportFooter page={2} />
    </div>
  </div>
}
