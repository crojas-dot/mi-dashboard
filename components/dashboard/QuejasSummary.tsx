'use client'

import { useState, type ReactNode } from 'react'
import type { DashboardMetrics } from '@/lib/utils/dashboardQuejas'

const fmt = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 })
const monthFmt = new Intl.DateTimeFormat('es-CR', { month: 'short', timeZone: 'UTC' })
const primary = 'var(--color-qms-primary)', success = 'var(--color-qms-success)', danger = 'var(--color-qms-brand-red)', track = 'var(--color-qms-border)'
const colors = [primary, '#719AC9', '#D3A028', success, '#91A49B', '#A5ABB3', '#D7DCE2']
const shortStates = ['Recibido', 'Investigación', 'Revisión GC', 'Por publicar', 'Finalizado', 'No procede', 'Otros']
const pct = (value: number | null) => value === null ? '—' : fmt.format(value) + '%'
const days = (value: number) => value < 1 ? '< 1 día hábil' : fmt.format(value) + (Math.round(value) === 1 ? ' día hábil' : ' días hábiles')
const caption = 'mt-1 text-sm text-qms-muted'
export const CARD = 'min-w-0 rounded-card border border-qms-border bg-qms-surface p-4 sm:p-5 print:p-3 print:rounded-lg print:border-slate-200 print:bg-white print:shadow-none print:break-inside-avoid'
export const KPI_GRID = 'grid grid-cols-1 gap-4 @min-[768px]:grid-cols-3 print:grid-cols-3 print:gap-3'
export const MAIN_GRID = 'grid grid-cols-1 gap-4 @min-[1000px]:grid-cols-[minmax(0,13fr)_minmax(0,7fr)] print:grid-cols-[1.65fr_1fr] print:gap-3'
export const LOWER_GRID = 'grid grid-cols-1 gap-4 lg:grid-cols-2 print:grid-cols-2 print:gap-3'
const KPI_HEIGHT = 'min-h-[208px] sm:py-4'
const MAIN_HEIGHT = 'min-h-[350px]'
const LOWER_HEIGHT = 'min-h-[270px]'
export const dashboardGeometry = { kpi: KPI_HEIGHT, main: MAIN_HEIGHT, lower: LOWER_HEIGHT }

function Card({ title, height, children }: { title: string; height: string; children: ReactNode }) {
  return <section className={CARD + ' ' + height}>
    <h2 className="text-lg font-semibold leading-snug text-qms-dark">{title}</h2>
    {children}
  </section>
}
function Bar({ value, max, color, background = track }: { value: number | null; max: number; color: string; background?: string }) {
  const width = value === null || max <= 0 ? 0 : Math.min(100, value / max * 100)
  return <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: background }}>
    <div className="h-full" style={{ width: width + '%', backgroundColor: color }} />
  </div>
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
}

function Kpis({ data }: { data: DashboardMetrics }) {
  const { total, good } = data.procedure
  const share = total ? Math.round(good / total * 100) : null
  return <div className={KPI_GRID}>
    <Card title="Procedencia de solicitudes" height={KPI_HEIGHT}>
      <p className={caption}>{total} {total === 1 ? 'solicitud evaluada' : 'solicitudes evaluadas'}</p>
      {total ? <div className="mt-5 space-y-2">
        <div className="flex justify-between font-semibold tabular-nums"><span className="text-qms-primary">{pct(share)}</span><span>{pct(100 - share!)}</span></div>
        <Bar value={good} max={total} color={primary} />
        <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-sm">
          <span className="flex items-center gap-1.5"><Dot color={primary} />{good} {good === 1 ? 'procede' : 'proceden'}</span>
          <span className="flex items-center gap-1.5"><Dot color={colors[5]} />{total - good} {total - good === 1 ? 'no procede' : 'no proceden'}</span>
        </div>
      </div> : <p className="mt-5 text-qms-muted">Sin datos evaluables</p>}
    </Card>
    <Card title="Tiempo promedio de respuesta" height={KPI_HEIGHT}>
      <p className={caption}>De recepción a aprobación de Calidad</p>
      <p className="my-3 text-2xl font-semibold tabular-nums text-qms-dark">{data.average === null ? '—' : days(data.average)}</p>
      <Bar value={data.average} max={18} color={data.average !== null && data.average > 18 ? danger : success} />
      <div className="mt-2 flex flex-wrap justify-between gap-x-2 text-xs text-qms-muted">
        <span>{data.durationTotal ? data.durationTotal + (data.durationTotal === 1 ? ' caso resuelto' : ' casos resueltos') : 'Sin datos evaluables'}</span>
        <span>Plazo esperado: 18 días</span>
      </div>
    </Card>
    <Card title="Expedientes activos" height={KPI_HEIGHT}>
      <div className="my-2 flex flex-wrap items-center justify-between gap-2">
        <strong className="text-4xl tabular-nums">{data.active}</strong>
        <div className="flex gap-1 text-[12px] font-medium">
          <span className="whitespace-nowrap rounded-full bg-soft-green-bg px-2 py-1 text-qms-success">{data.current} al día</span>
          <span className="whitespace-nowrap rounded-full bg-soft-red-bg px-2 py-1 text-qms-brand-red">{data.overdue} {data.overdue === 1 ? 'vencido' : 'vencidos'}</span>
        </div>
      </div>
      <Bar value={data.current} max={data.active} color={success} background={data.active ? danger : track} />
      <div data-dashboard-active-legend className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] @min-[900px]:text-[12px]">
        {data.distribution.slice(0, 4).map((state, i) => <span key={state.state} className="flex items-center gap-0.5 whitespace-nowrap rounded-md border border-qms-border bg-[#F8FAFC] px-1 py-1 @min-[900px]:gap-1 @min-[900px]:px-1.5">
          <Dot color={colors[i]} /><span>{shortStates[i]}</span><strong className="ml-auto tabular-nums">{state.count}</strong>
        </span>)}
      </div>
    </Card>
  </div>
}

function Trend({ data, report = false }: { data: DashboardMetrics; report?: boolean }) {
  const [focused, setFocused] = useState<string | null>(null)
  const active = data.monthly.find(m => m.month === focused)
  const max = Math.max(1, ...data.monthly.flatMap(m => [m.received, m.resolvedOnTime, m.resolvedLate]))
  const step = Math.max(1, Math.ceil(max / 3)), top = step * 3
  const width = report ? 940 : 620, base = 218, plot = 180, left = 43, slot = (width - left - 10) / data.monthly.length
  const bar = Math.min(report ? 36 : 23, slot * .24)
  const labelSize = Math.min(12, Math.max(8, (bar + 2) / Math.max(1, String(max).length) / .62))
  const label = (month: string) => monthFmt.format(new Date(month + '-01T00:00:00Z')).replace('.', '')
  const description = (m: DashboardMetrics['monthly'][number]) =>
    label(m.month) + ': ' + m.received + ' recibidas, ' + (m.resolvedOnTime + m.resolvedLate ? m.resolvedOnTime + ' a tiempo y ' + m.resolvedLate + ' vencidas' : 'sin resoluciones evaluables')
  return <Card title="Tendencia mensual" height={MAIN_HEIGHT}>
    <div data-dashboard-trend-legend className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-qms-muted">
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-qms-primary" />Recibidas</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-qms-success" />A tiempo</span>
      <span className="flex items-center gap-1.5"><Dot color={danger} />Vencidas</span>
    </div>
    <div data-dashboard-trend-frame className="mt-3">
    <svg data-dashboard-trend viewBox={`0 0 ${width} 250`} className="block h-auto w-full" role="group" aria-label="Volumen mensual por fecha de recepción y resolución">
      {[0, 1, 2, 3].map(n => <g key={n}><line x1={left} y1={base - n * plot / 3} x2={width - 10} y2={base - n * plot / 3} stroke={track} /><text x="34" y={base - n * plot / 3 + 4} textAnchor="end" className="fill-qms-muted text-[14px]">{n * step}</text></g>)}
      {data.monthly.map((m, i) => {
        const x = left + slot * (i + .5)
        const series = [{ count: m.received, color: primary }, { count: m.resolvedOnTime, color: success }, { count: m.resolvedLate, color: danger }]
        return <g key={m.month} tabIndex={0} role="img" aria-label={description(m)} className="cursor-default"
          onMouseEnter={() => setFocused(m.month)} onMouseLeave={() => setFocused(null)} onFocus={() => setFocused(m.month)} onBlur={() => setFocused(null)}>
          <title>{description(m)}</title>
          <rect x={x - slot / 2 + 2} y="24" width={slot - 4} height="197" rx="5" fill={focused === m.month ? '#F0F4F8' : 'transparent'} />
          {series.map(({ count, color }, j) => {
            if (!count) return null
            const center = x + (j - 1) * (bar + 1)
            const h = count / top * plot
            return <g key={color}><rect x={center - bar / 2} y={base - h} width={bar} height={h} rx="2" fill={color} />
              <text x={center} y={base - h - 5} textAnchor="middle" fontSize={labelSize} className="fill-qms-dark font-medium tabular-nums">{count}</text></g>
          })}
          <text x={x} y="240" textAnchor="middle" className="fill-qms-muted text-[14px]">{label(m.month)}</text>
        </g>
      })}
    </svg>
    </div>
    <p data-dashboard-trend-note aria-live="polite" className="mt-2 min-h-5 text-center text-sm text-qms-muted">{active ? description(active) : data.resolution.total ? '' : 'Sin resoluciones evaluables en el período'}</p>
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
        {data.distribution.map((s, i) => {
          return <li key={s.state} className="flex min-w-0 items-center gap-1.5 text-sm text-qms-muted"><span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[i] }} /><span className="flex-1">{shortStates[i]}</span><strong className="tabular-nums text-qms-dark">{fmt.format(s.count)}</strong><span className="w-10 text-right tabular-nums">{pct(total ? s.count / total * 100 : null)}</span></li>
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
function Stage({ label, metric }: { label: string; metric: DashboardMetrics['evaluation'] }) {
  const { average, limit, good, total } = metric
  const comparison = average === null ? '—' : (average < 1 ? '< 1 día hábil' : fmt.format(average)) + ' de ' + fmt.format(limit) + (Math.round(limit) === 1 ? ' día hábil' : ' días hábiles')
  return <div>
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 text-sm"><span>{label}</span><strong>{comparison}</strong></div>
    <Bar value={average} max={limit} color={average !== null && average > limit ? danger : success} />
    <p className="mt-1 text-sm text-qms-muted">{total ? good + ' de ' + total + ' a tiempo' : 'Sin datos evaluables'}</p>
  </div>
}
function StageTimes({ data }: { data: DashboardMetrics }) {
  return <Card title="Tiempo promedio por etapa" height={LOWER_HEIGHT}>
    <p className={caption}>Duración habitual frente al plazo permitido</p>
    <div data-dashboard-stages className="mt-4 space-y-5"><Stage label="Evaluación inicial" metric={data.evaluation} /><Stage label="Investigación" metric={data.investigation} /></div>
  </Card>
}

export default function QuejasSummary({ data }: { data: DashboardMetrics }) {
  return <div data-dashboard-graphics className="@container space-y-4 print:space-y-3">
    <Kpis data={data} />
    <div className={MAIN_GRID}><Trend data={data} /><Distribution data={data} /></div>
    <div className={LOWER_GRID}><Areas data={data} /><StageTimes data={data} /></div>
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
      <div data-dashboard-report-stages><StageTimes data={data} /></div>
      <ReportFooter page={2} />
    </div>
  </div>
}
