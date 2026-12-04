import { ArrowRight, CalendarDays, FileText } from 'lucide-react'
import Button from '@/components/ui/Button'
import type { QuejaPlazoRun } from '@/lib/queries/useQuejaSeguimiento'
import { calcularGanttCierre, formatoDuracionGantt } from '@/lib/utils/quejaCierreGantt'
import { caseDate } from './quejaExpedienteModel'

const date = new Intl.DateTimeFormat('es-CR', { timeZone: 'America/Costa_Rica', day: '2-digit', month: '2-digit', year: '2-digit' })
const shortDate = (value: number | null) => value === null ? '—' : date.format(value)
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
  return <section data-case-close-gantt className="@container min-w-0 px-4 py-5 sm:px-7">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-qms-border pb-3">
      <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-qms-dark"><CalendarDays aria-hidden="true" className="size-4 shrink-0 text-qms-muted" />Tiempos del expediente</h3>
      <span className="text-xs tabular-nums text-qms-muted">{shortDate(data.actualStart)} – {shortDate(data.actualEnd)}</span>
    </header>
    {aprobacion && <p className="mt-3 text-xs text-qms-muted">Aprobación de Calidad: {caseDate(aprobacion)}</p>}
    <div className="my-4 space-y-3">
      {data.rows.map((row, index) => {
        const known = row.status !== 'unknown'
        const status = known ? row.status === 'ontime' ? 'A tiempo' : 'Fuera de plazo'
          : error ? 'Plazo no disponible' : loading ? 'Consultando plazo…' : 'Sin registro de plazo'
        return <button type="button" key={row.id} data-gantt-stage={row.id} onClick={() => onOpen(index)}
          aria-label={row.label + ': ' + status + '. Ver resumen'}
          className="grid w-full min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-button border border-transparent px-1 py-2 text-left hover:border-qms-border hover:bg-qms-hover-bg/30 focus-visible:outline-2 focus-visible:outline-qms-primary @min-[540px]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
          <span className="min-w-0"><span className="block text-sm font-semibold text-qms-dark">{row.label}</span>
            <span className="block text-xs text-qms-muted">{row.nominal === null ? 'Plazo no registrado' : 'Plazo: ' + row.nominal + (row.nominal === 1 ? ' día hábil' : ' días hábiles')}</span></span>
          <span data-gantt-track className="relative col-span-2 row-start-2 h-5 min-w-0 overflow-hidden rounded-full bg-qms-hover-bg @min-[540px]:col-span-1 @min-[540px]:col-start-2 @min-[540px]:row-start-1"
            title={known ? 'Inicio: ' + shortDate(row.start) + ' · Fin: ' + shortDate(row.end) + ' · Límite: ' + shortDate(row.due) : status}>
            {known && <>
              <span data-gantt-bar className={'absolute inset-y-1 min-w-[4px] rounded-full ' + (row.status === 'ontime' ? 'bg-[#198754]' : 'bg-[#DE4041]')}
                style={{ left: 'min(' + row.offset + '%, calc(100% - 4px))', width: row.width + '%' }} />
              <span data-gantt-limit className="absolute inset-y-0 border-r border-dashed border-qms-muted" style={{ left: 'min(' + row.limit + '%, calc(100% - 1px))' }} />
            </>}
          </span>
          <span className="col-start-2 row-start-1 min-w-0 text-right @min-[540px]:col-start-3">
            <span className="block text-xs font-semibold tabular-nums text-qms-dark">{known ? formatoDuracionGantt(row.elapsed) : '—'}</span>
            <span className={'block text-xs ' + (row.status === 'ontime' ? 'text-qms-success' : row.status === 'late' ? 'text-qms-danger' : 'text-qms-muted')}>{status}</span>
          </span>
        </button>
      })}
    </div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-qms-muted">
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#198754]" />A tiempo</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#DE4041]" />Fuera de plazo</span>
      <span className="flex items-center gap-1.5"><span className="h-3 border-r border-dashed border-qms-muted" />Límite del plazo</span>
    </div>
    <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-qms-border pt-3">
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-qms-muted"><FileText aria-hidden="true" className="size-4 shrink-0" />{adjuntosLoading ? 'Consultando archivos…' : adjuntosError ? 'Archivos no disponibles' : archivos ? archivos + (archivos === 1 ? ' archivo' : ' archivos') : 'Sin archivos'}</span>
      <Button size="sm" variant="secondary" onClick={() => onOpen(0)}>Ver resumen <ArrowRight aria-hidden="true" className="size-4" /></Button>
    </footer>
  </section>
}
