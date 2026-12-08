import { ArrowRight, CalendarDays, FileText } from 'lucide-react'
import Button from '@/components/ui/Button'
import type { QuejaPlazoRun } from '@/lib/queries/useQuejaSeguimiento'
import { calcularGanttCierre, columnasGantt, formatoDuracionGantt } from '@/lib/utils/quejaCierreGantt'
import { caseDate } from './quejaExpedienteModel'

const tz = 'America/Costa_Rica'
const date = new Intl.DateTimeFormat('es-CR', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' })
const dayNumber = new Intl.DateTimeFormat('es-CR', { timeZone: tz, day: 'numeric' })
const monthLong = new Intl.DateTimeFormat('es-CR', { timeZone: tz, month: 'long' })
const yearFormat = new Intl.DateTimeFormat('es-CR', { timeZone: tz, year: 'numeric' })
const dateParts = (value: number) => Object.fromEntries(date.formatToParts(value).map(part => [part.type, part.value]))
const dayMonth = (value: number) => {
  const parts = dateParts(value)
  return parts.day + ' ' + parts.month.replace('.', '')
}
const fullDate = (value: number) => dayMonth(value) + ' ' + yearFormat.format(value)
const shortDate = (value: number | null) => value === null ? '—' : fullDate(value)
function dateRange(start: number | null, end: number | null) {
  if (start === null || end === null) return shortDate(start ?? end)
  if (fullDate(start) === fullDate(end)) return fullDate(start)
  return (yearFormat.format(start) === yearFormat.format(end) ? dayMonth(start) : fullDate(start)) + ' – ' + fullDate(end)
}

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

export default function QuejaCierreGantt({ queja, runs, loading, error, aprobacion, archivos, adjuntosLoading, adjuntosError, onOpen }: Props) {
  const data = calcularGanttCierre(queja, runs, aprobacion)
  const axis = columnasGantt(data.axisStart, data.axisEnd)
  const hasAxis = data.dayCount > 0
  // Las semanas solo agrupan la cabecera: las pistas mantienen una unidad por
  // día para que una barra o un límite nunca se desplace dentro de una semana.
  const widths: number[] = Array.from({ length: data.dayCount }, () => axis.weekly ? 8 : 22)
  for (const month of axis.months) {
    const minimum = Math.ceil(82 / month.weight)
    for (let i = month.index; i < month.index + month.weight; i++) widths[i] = Math.max(widths[i], minimum)
  }
  if (axis.weekly) for (const column of axis.columns) {
    const minimum = Math.ceil(48 / column.weight)
    for (let i = column.index; i < column.index + column.weight; i++) widths[i] = Math.max(widths[i], minimum)
  }
  const leftWidth = 190
  const gridTemplateColumns = hasAxis ? leftWidth + 'px ' + widths.map(w => 'minmax(' + w + 'px,1fr)').join(' ') : leftWidth + 'px minmax(120px,1fr)'
  const minWidth = leftWidth + (hasAxis ? widths.reduce((sum, w) => sum + w, 0) : 120)
  const span = (index: number, length = 1) => (index + 2) + ' / span ' + length
  const boundaries = new Set(axis.columns.map(c => c.index + c.weight - 1))
  const sticky = 'sticky left-0 z-20 min-w-0 border-r border-qms-border'
  return <section data-case-close-gantt className="@container flex min-w-0 flex-1 flex-col px-3 py-4 sm:px-5 sm:py-5">
    <header className="flex flex-wrap items-center justify-between gap-2 pb-4">
      <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-qms-dark"><CalendarDays aria-hidden="true" className="size-4 shrink-0 text-qms-muted" />Línea de tiempo del expediente</h3>
      <span className="text-sm tabular-nums text-qms-muted">{dateRange(data.actualStart, data.actualEnd)}</span>
    </header>
    {aprobacion && <p className="mb-3 text-xs text-qms-muted">Aprobación de Calidad: {caseDate(aprobacion)}</p>}
    <div data-gantt-grid className="min-w-0 flex-1 overflow-x-auto rounded-card border border-qms-border bg-qms-surface">
      <div className="flex min-h-full w-full flex-col" style={{ minWidth }}>
        <div data-gantt-header className="grid shrink-0 bg-[#F0F2F5]" style={{ gridTemplateColumns }}>
          <div className={sticky + ' flex items-center bg-[#F0F2F5] px-3 py-3 text-sm font-semibold text-qms-dark'} style={{ gridColumn: 1, gridRow: '1 / span 2' }}>Etapas</div>
          {hasAxis ? <>
            {axis.months.map(month => <div key={month.start} data-gantt-month title={monthLong.format(month.start) + ' ' + yearFormat.format(month.start)}
              style={{ gridColumn: span(month.index, month.weight), gridRow: 1 }}
              className="min-w-0 border-b border-r border-qms-border bg-[#E7EDF5] px-1 py-2 text-center text-xs font-semibold capitalize text-qms-dark">
              {monthLong.format(month.start)}
            </div>)}
            {axis.columns.map(column => <div key={column.start} data-gantt-date title={dateRange(column.start, column.end)}
              style={{ gridColumn: span(column.index, column.weight), gridRow: 2 }}
              className={'min-w-[22px] border-r border-qms-border py-2 text-center text-xs font-medium tabular-nums text-qms-dark ' + (!axis.weekly && data.nonWorkingDays[column.index] === true ? 'bg-[#F8FAFC]' : '')}>
              {axis.weekly ? 'Sem ' + column.week : dayNumber.format(column.start)}
            </div>)}
          </> : <div className="px-3 py-3 text-center text-xs text-qms-muted" style={{ gridColumn: 2, gridRow: '1 / span 2' }}>Sin fechas verificables</div>}
        </div>
        {data.rows.map((row, index) => {
          const known = row.status !== 'unknown'
          const status = known ? row.status === 'ontime' ? 'A tiempo' : 'Vencida'
            : error ? 'Plazo no disponible' : loading ? 'Consultando plazo…' : 'Sin registro de plazo'
          const tone = row.status === 'ontime' ? 'text-qms-success' : row.status === 'late' ? 'text-qms-danger' : 'text-qms-muted'
          return <button type="button" key={row.id} data-gantt-stage={row.id} onClick={() => onOpen(index)}
            aria-label={row.label + ': ' + status + (known ? '. Vencimiento: ' + shortDate(row.due) : '') + '. Ver resumen'}
            className="group grid min-h-28 w-full min-w-0 flex-1 cursor-pointer border-t border-qms-border text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-qms-primary"
            style={{ gridTemplateColumns }}>
            <span className={sticky + ' flex flex-col justify-center gap-1.5 bg-white px-3 py-4 group-hover:bg-qms-hover-bg'} style={{ gridColumn: 1, gridRow: 1 }}>
              <span className="text-base font-semibold leading-tight text-qms-dark">{row.label}</span>
              <span className="text-xs font-medium leading-tight text-qms-dark">{known && <>{formatoDuracionGantt(row.elapsed)} · </>}<span className={tone}>{status}</span></span>
              <span className="text-xs leading-tight text-qms-muted">{row.nominal === null ? 'Plazo no registrado' : 'Plazo: ' + row.nominal + (row.nominal === 1 ? ' día hábil' : ' días hábiles')}</span>
              {known && <span className="text-xs leading-tight tabular-nums text-qms-muted">Vencimiento: <span className="font-medium text-qms-dark">{row.due === null ? '—' : dayMonth(row.due)}</span></span>}
            </span>
            {hasAxis && row.nonWorkingDays.map((nonWorking, day) => <span aria-hidden="true" key={day} data-gantt-cell data-gantt-nonworking={nonWorking === true || undefined}
              data-gantt-deadline-day={row.deadlineDays[day] || undefined}
              style={{ gridColumn: span(day), gridRow: 1 }}
              className={(boundaries.has(day) ? 'border-r border-qms-border ' : '') + (nonWorking === true ? 'bg-[#F8FAFC]' : 'bg-white')}>
              {row.deadlineDays[day] && <span className="block h-full bg-[#E7EDF5]/65" />}
            </span>)}
            {known && row.startDayIndex !== null && row.endDayIndex !== null && <span data-gantt-bar
              title={'Inicio: ' + shortDate(row.start) + ' · Fin: ' + shortDate(row.end)}
              className={'z-10 h-6 self-center rounded ' + (row.status === 'ontime' ? 'bg-[#198754]' : 'bg-[#DE4041]')}
              style={{ gridColumn: span(row.startDayIndex, row.endDayIndex - row.startDayIndex + 1), gridRow: 1 }} />}
            {known && row.limitDayIndex !== null && <span data-gantt-limit title={'Límite del plazo: ' + shortDate(row.due)}
              className="z-10 my-2 w-0 justify-self-center border-r-2 border-dashed border-qms-dark/70"
              style={{ gridColumn: span(row.limitDayIndex), gridRow: 1 }} />}
            {!known && <span className="z-10 self-center px-2 text-center text-xs text-qms-muted" style={{ gridColumn: '2 / -1', gridRow: 1 }}>Sin datos evaluables</span>}
          </button>
        })}
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-qms-muted">
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#198754]" />A tiempo</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#DE4041]" />Vencida</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#E7EDF5]" />Días hábiles del plazo</span>
      <span className="flex items-center gap-1.5"><span className="h-3 border-r-2 border-dashed border-qms-dark/70" />Vencimiento</span>
    </div>
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-qms-border pt-3">
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-qms-muted"><FileText aria-hidden="true" className="size-4 shrink-0" />{adjuntosLoading ? 'Consultando archivos…' : adjuntosError ? 'Archivos no disponibles' : archivos ? archivos + (archivos === 1 ? ' archivo' : ' archivos') : 'Sin archivos'}</span>
      <Button size="sm" variant="secondary" onClick={() => onOpen(0)}>Ver resumen <ArrowRight aria-hidden="true" className="size-4" /></Button>
    </footer>
  </section>
}
