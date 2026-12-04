import { ArrowRight, CalendarDays, FileText } from 'lucide-react'
import Button from '@/components/ui/Button'
import type { QuejaPlazoRun } from '@/lib/queries/useQuejaSeguimiento'
import { calcularGanttCierre, columnasGantt, formatoDuracionGantt } from '@/lib/utils/quejaCierreGantt'
import { caseDate } from './quejaExpedienteModel'

const date = new Intl.DateTimeFormat('es-CR', { timeZone: 'America/Costa_Rica', day: '2-digit', month: '2-digit', year: '2-digit' })
const dateTick = new Intl.DateTimeFormat('es-CR', { timeZone: 'America/Costa_Rica', day: '2-digit', month: '2-digit' })
const shortDate = (value: number | null) => value === null ? '—' : date.format(value)
const tickDate = (value: number | null) => value === null ? '—' : dateTick.format(value)
interface Props {
  queja: { estado: string; fecha: string; fecha_cierre?: string | null }
  runs: readonly QuejaPlazoRun[]
  loading?: boolean
  error?: boolean
  aprobacion?: string | null
  archivos: number
  adjuntosLoading: boolean
  adjuntosError: boolean
  onOpen: (step: number) => void
}

// Las variantes cambian la densidad de las columnas, nunca la escala temporal.
const densities = [
  { count: 3, classes: 'grid @min-[480px]:hidden' },
  { count: 6, classes: 'hidden @min-[480px]:grid @min-[850px]:hidden' },
  { count: 10, classes: 'hidden @min-[850px]:grid' },
] as const

export default function QuejaCierreGantt({ queja, runs, loading, error, aprobacion, archivos, adjuntosLoading, adjuntosError, onOpen }: Props) {
  const data = calcularGanttCierre(queja, runs, aprobacion)
  const axes = densities.map(density => ({ ...density, ...columnasGantt(data.axisStart, data.axisEnd, density.count) }))
  const hasAxis = data.axisStart !== null && data.axisEnd !== null
  const rowLayout = 'grid grid-cols-[minmax(100px,36%)_minmax(0,1fr)] @min-[480px]:grid-cols-[minmax(138px,28%)_minmax(0,1fr)] @min-[850px]:grid-cols-[minmax(190px,22%)_minmax(0,1fr)]'
  const gridColumns = (columns: typeof axes[number]['columns']) => ({ gridTemplateColumns: columns.map(column => 'minmax(0,' + column.weight + 'fr)').join(' ') })
  return <section data-case-close-gantt className="@container min-w-0 px-3 py-4 sm:px-5 sm:py-5">
    <header className="flex flex-wrap items-center justify-between gap-2 pb-4">
      <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-qms-dark"><CalendarDays aria-hidden="true" className="size-4 shrink-0 text-qms-muted" />Tiempos del expediente</h3>
      <span className="text-xs tabular-nums text-qms-muted">{shortDate(data.actualStart)} – {shortDate(data.actualEnd)}</span>
    </header>
    {aprobacion && <p className="mb-3 text-xs text-qms-muted">Aprobación de Calidad: {caseDate(aprobacion)}</p>}
    <div data-gantt-grid className="min-w-0 overflow-hidden rounded-card border border-qms-border bg-qms-surface">
      <div className={rowLayout + ' bg-qms-primary-soft/50'}>
        <div className="flex items-center border-r border-qms-border px-2 py-3 text-sm font-semibold text-qms-dark @min-[420px]:px-3">Etapas</div>
        <div className="min-w-0">
          <div className="border-b border-qms-border px-2 py-2 text-center text-xs font-semibold text-qms-primary">Calendario de ejecución</div>
          {hasAxis ? axes.map(axis => <div key={axis.count} data-gantt-axis={axis.count} className={axis.classes + ' min-w-0'} style={gridColumns(axis.columns)}>
            {axis.columns.map((column, index) => <div key={column.start} data-gantt-date
              title={shortDate(column.start) + ' – ' + shortDate(column.end)}
              className={'min-w-0 break-words py-2 text-center text-[10px] font-medium tabular-nums leading-tight text-qms-dark @min-[480px]:text-[11px] @min-[1000px]:text-[12px] ' + (index ? 'border-l border-qms-border' : '')}>
              {dateTick.format(column.start)}
            </div>)}
          </div>) : <p className="px-2 py-2 text-center text-xs text-qms-muted">Sin fechas verificables</p>}
        </div>
      </div>
      {data.rows.map((row, index) => {
        const known = row.status !== 'unknown'
        const status = known ? row.status === 'ontime' ? 'A tiempo' : 'Fuera de plazo'
          : error ? 'Plazo no disponible' : loading ? 'Consultando plazo…' : 'Sin registro de plazo'
        const tone = row.status === 'ontime' ? 'text-qms-success' : row.status === 'late' ? 'text-qms-danger' : 'text-qms-muted'
        return <button type="button" key={row.id} data-gantt-stage={row.id} onClick={() => onOpen(index)}
          aria-label={row.label + ': ' + status + '. Ver resumen'}
          className={rowLayout + ' group w-full min-w-0 cursor-pointer border-t border-qms-border text-left hover:bg-qms-hover-bg/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-qms-primary'}>
          <span className="flex min-w-0 flex-col justify-center gap-1 border-r border-qms-border px-2 py-2.5 @min-[420px]:px-3">
            <span className="break-words text-sm font-semibold leading-tight text-qms-dark">{row.label}</span>
            <span className="text-[12px] leading-tight text-qms-muted">{row.nominal === null ? 'Plazo no registrado' : 'Plazo: ' + row.nominal + (row.nominal === 1 ? ' día hábil' : ' días hábiles')}</span>
            <span className="text-[12px] font-medium leading-tight text-qms-dark">{known ? formatoDuracionGantt(row.elapsed) : '—'}</span>
            <span className={'text-[12px] font-medium leading-tight ' + tone}>{status}</span>
            {known && <span className="text-[11px] tabular-nums text-qms-muted">{tickDate(row.start)} – {tickDate(row.end)}</span>}
          </span>
          <span data-gantt-track className="relative min-w-0 self-stretch overflow-hidden"
            title={known ? 'Inicio: ' + shortDate(row.start) + ' · Fin: ' + shortDate(row.end) + ' · Límite: ' + shortDate(row.due) : status}>
            {hasAxis && axes.map(axis => <span aria-hidden="true" key={axis.count} className={axis.classes + ' pointer-events-none absolute inset-0'} style={gridColumns(axis.columns)}>
              {axis.columns.map((column, cell) => <span key={column.start} data-gantt-cell className={(cell ? 'border-l border-qms-border ' : '') + (cell % 2 ? 'bg-qms-hover-bg/45' : '')} />)}
            </span>)}
            {known && <>
              <span data-gantt-bar className={'absolute top-1/2 h-[55%] max-h-10 min-w-[4px] -translate-y-1/2 rounded-sm ' + (row.status === 'ontime' ? 'bg-[#198754]' : 'bg-[#DE4041]')}
                style={{ left: 'min(' + row.offset + '%, calc(100% - 4px))', width: row.width + '%' }} />
              <span data-gantt-limit className="absolute inset-y-1 border-r-2 border-dashed border-qms-dark/70" style={{ left: 'min(' + row.limit + '%, calc(100% - 2px))' }} />
            </>}
            {!known && <span className="absolute inset-0 flex items-center justify-center px-2 text-center text-[12px] text-qms-muted">Sin datos evaluables</span>}
          </span>
        </button>
      })}
    </div>
    {hasAxis && <div className="mt-2 text-xs text-qms-muted">{axes.map(axis => <span key={axis.count} className={axis.count === 3 ? 'block @min-[480px]:hidden' : axis.count === 6 ? 'hidden @min-[480px]:block @min-[850px]:hidden' : 'hidden @min-[850px]:block'}>
      {axis.step === 1 ? 'Cada columna: 1 día calendario' : 'Columnas de ' + (axis.minStep === axis.step ? axis.step : axis.minStep + '–' + axis.step) + ' días calendario'} · Inicio de cada período
    </span>)}</div>}
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-qms-muted">
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#198754]" />A tiempo</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#DE4041]" />Fuera de plazo</span>
      <span className="flex items-center gap-1.5"><span className="h-3 border-r-2 border-dashed border-qms-dark/70" />Límite del plazo</span>
    </div>
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-qms-border pt-3">
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-qms-muted"><FileText aria-hidden="true" className="size-4 shrink-0" />{adjuntosLoading ? 'Consultando archivos…' : adjuntosError ? 'Archivos no disponibles' : archivos ? archivos + (archivos === 1 ? ' archivo' : ' archivos') : 'Sin archivos'}</span>
      <Button size="sm" variant="secondary" onClick={() => onOpen(0)}>Ver resumen <ArrowRight aria-hidden="true" className="size-4" /></Button>
    </footer>
  </section>
}
