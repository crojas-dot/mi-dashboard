import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadModule } from './load-module.mjs'

const { getCaseProcessCycle } = loadModule('app/quejas/components/quejaExpedienteModel.ts')
const { CaseCycle, CaseProcessHeader, CaseSidebarShortcut, CaseWorkspace, CaseAction, CaseRequestHeader } = loadModule('app/quejas/components/QuejaExpedientePanels.tsx')
const queja = { id: 'case', folio: '2026-001', cliente_nombre: 'Cliente de prueba', estado: 'En Investigación', estado_color: 'blue' }
const html = (Component, props) => renderToStaticMarkup(createElement(Component, props))

test('el ciclo de referencia muestra el recorrido completo sin modificar el expediente', () => {
  for (const [estado, position] of [['Recibido', 0], ['En Investigación', 1], ['Pendiente de Revisión GC', 2], ['Resuelto', 3], ['Finalizado', -1]]) {
    const input = Object.freeze({ estado })
    const flow = getCaseProcessCycle(input)
    assert.deepEqual(Array.from(flow.steps, step => step.label), ['Análisis', 'Investigación', 'Revisión de Calidad', 'Cierre'])
    assert.equal(flow.steps.findIndex(step => step.current), position)
    assert.equal(flow.steps.filter(step => step.completed).length, position < 0 ? 4 : position)
    assert.equal(input.estado, estado)
  }
  const rejected = getCaseProcessCycle({ estado: 'No Procede' })
  assert.deepEqual(Array.from(rejected.steps, step => step.label), ['Análisis', 'Cierre'])
  assert.ok(rejected.steps.every(step => step.completed))
  assert.ok(getCaseProcessCycle({ estado: 'Desconocido' }).steps.every(step => !step.current && !step.completed))
})

test('contraído presenta solo el paso actual y cuatro segmentos con el avance', () => {
  const result = html(CaseCycle, { queja, process: true, currentOnly: true })
  assert.match(result, /Investigación · paso 2 de 4/)
  assert.doesNotMatch(result, /Revisión de Calidad/)
  assert.equal((result.match(/h-1 flex-1/g) || []).length, 4)
  assert.equal((result.match(/bg-qms-success/g) || []).length, 1)
  assert.equal((result.match(/bg-qms-primary/g) || []).length, 1)
})

test('ampliado presenta las etapas con líneas bajo las etiquetas, sin checks ni círculos', () => {
  const result = html(CaseCycle, { queja, process: true })
  assert.match(result, /aria-current="step"/)
  assert.match(result, /Revisión de Calidad/)
  assert.match(result, /data-case-process-lines[^>]*w-full/)
  assert.equal((result.match(/data-case-cycle-line/g) || []).length, 4)
  assert.equal((result.match(/data-case-cycle-connector/g) || []).length, 0)
  assert.match(result, /data-case-cycle-line[^>]*bg-qms-success/)
  assert.match(result, /data-case-cycle-line[^>]*bg-qms-primary/)
})

test('las dos disposiciones conservan una sola instancia de acción, solicitud y documento', () => {
  for (const expanded of [false, true]) {
    const result = html(CaseWorkspace, { documentKey: 'case', presentation: 'reference', expanded,
      compact: createElement('span', null, 'Paso actual'), cycle: createElement('span', null, 'Ciclo completo'),
      action: createElement('button', null, 'Acción única'), request: createElement('div', null, 'Datos únicos'),
      children: createElement('textarea', { defaultValue: 'Borrador conservado' }),
    })
    assert.equal((result.match(/Acción única/g) || []).length, 1)
    assert.equal((result.match(/Datos únicos/g) || []).length, 1)
    assert.equal((result.match(/Borrador conservado/g) || []).length, 1)
    assert.match(result, expanded ? /Ciclo completo/ : /Paso actual/)
    assert.doesNotMatch(result, expanded ? /Paso actual/ : /Ciclo completo/)
    assert.doesNotMatch(result, /Estado del trámite/)
    assert.equal(/data-case-request-region="true" hidden=""/.test(result), !expanded)
  }
})

test('el escritorio ampliado separa el scroll del lienzo de los laterales', () => {
  const result = html(CaseWorkspace, {
    documentKey: 'case', presentation: 'reference', expanded: true, cyclePlacement: 'header',
    request: createElement('div', null, 'Datos'),
    requestFooter: createElement('div', null, 'Notas y archivos'),
    action: createElement('div', null, 'Acción'),
    compact: null, cycle: null, children: createElement('div', null, 'Documento extenso'),
  })
  assert.match(result, /data-case-stack-scroll[^>]*overflow-y-auto[^>]*@min-\[1100px\]:overflow-clip/)
  assert.match(result, /data-case-document-scroll[^>]*@min-\[1100px\]:overflow-y-auto/)
  assert.match(result, /<aside data-case-request-region[^>]*>[\s\S]*<\/aside><div[^>]*data-case-document-scroll/)
  assert.match(result, /<\/main><\/div><aside data-case-action/)
  assert.doesNotMatch(result, /data-case-top-cycle/)
})

test('Quejas y Mis Quejas recuperan los cuatro segmentos al contraer el modal', () => {
  for (const expanded of [false, true]) {
    const result = html(CaseWorkspace, {
      documentKey: 'case', presentation: 'reference', expanded, cyclePlacement: 'header',
      compact: createElement(CaseCycle, { queja, process: true, currentOnly: true }),
      cycle: createElement(CaseCycle, { queja, process: true }),
      request: createElement('span', null, 'Cliente'),
      requestFooter: createElement('div', null, 'Historial'),
      action: createElement('span', null, 'Acciones'),
      children: createElement('div', null, 'Documento'),
    })
    assert.equal((result.match(/data-case-top-cycle/g) || []).length, expanded ? 0 : 1)
    assert.equal((result.match(/data-case-cycle-compact/g) || []).length, expanded ? 0 : 1)
    if (!expanded) assert.match(result, /Investigación · paso 2 de 4/)
    assert.equal((result.match(/Historial/g) || []).length, 1)
    assert.equal((result.match(/Acciones/g) || []).length, 1)
  }
})

test('un único componente de progreso sirve para los encabezados de Quejas y Mis Quejas', () => {
  const result = html(CaseProcessHeader, { queja })
  assert.match(result, /data-case-process-header/)
  assert.match(result, /data-case-cycle-line/)
  assert.equal((result.match(/data-case-cycle-line/g) || []).length, 4)
  assert.match(result, /4\. Cierre/)
})

test('las tarjetas laterales conservan acciones accesibles sin duplicar botones del encabezado', () => {
  const card = html(CaseSidebarShortcut, {
    title: 'Historial y observaciones', description: 'Consultar movimientos',
    icon: createElement('span', null, 'Icono'), actionLabel: 'Ver actividad',
    onClick() {}, count: 7,
  })
  assert.match(card, /aria-label="Ver actividad"/)
  assert.match(card, /Historial y observaciones/)
  assert.match(card, /Consultar movimientos/)
  assert.match(card, />7<\/span>/)
})

test('el panel de referencia conserva el color configurado del estado sin añadir otro plazo al finalizar', () => {
  const result = html(CaseAction, { queja: { ...queja, estado: 'Finalizado' }, runs: [], presentation: 'reference' })
  assert.match(result, /Siguiente paso/)
  assert.match(result, /Finalizado/)
  assert.match(result, /bg-qms-primary text-white/)
  assert.match(result, /Por asignar/)
  assert.doesNotMatch(result, /Completado|Sin plazo|Plazo vigente/)
  const assigned = html(CaseAction, { queja, runs: [], presentation: 'reference', responsable: 'Administrador' })
  assert.match(assigned, /Administrador/)
})

test('la evaluación no muestra responsable; las etapas posteriores lo mantienen antes de sus acciones', () => {
  for (const estado of ['Recibido', 'En Investigación', 'Pendiente de Revisión GC', 'Resuelto', 'Finalizado', 'No Procede']) {
    const result = html(CaseAction, { queja: { ...queja, estado }, runs: [], presentation: 'reference', responsable: 'Persona responsable', children: createElement('button', null, 'Acción disponible') })
    assert.equal((result.match(/Persona responsable/g) || []).length, estado === 'Recibido' ? 0 : 1)
    if (estado !== 'Recibido') assert.ok(result.indexOf('Persona responsable') < result.indexOf('Acción disponible'))
  }
})

test('el paso 1 utiliza el mismo panel y los tokens QMS con dos acciones directas', () => {
  const result = renderToStaticMarkup(createElement(CaseAction, {
    queja: { ...queja, estado: 'Recibido', estado_nombre: 'Recibido', estado_color: 'blue' },
    runs: [], presentation: 'reference',
  }, createElement('button', { type: 'button' }, 'Procede'), createElement('button', { type: 'button' }, 'No Procede')))
  assert.match(result, /data-case-evaluation-actions/)
  assert.match(result, /Siguiente paso/)
  assert.match(result, /Análisis de procedencia/)
  assert.match(result, /bg-qms-primary text-white/)
  assert.ok(result.indexOf('Recibido') < result.indexOf('Análisis de procedencia'))
  assert.ok(result.indexOf('Procede') < result.indexOf('No Procede'))
  assert.match(result, /mt-3 flex min-w-0 flex-col gap-2/)
  assert.doesNotMatch(result, /Elegir|Tomar decisión/)
  assert.match(result, /data-case-evaluation-actions/)
  assert.doesNotMatch(result, /Tomar decisión|Persona responsable|Por asignar/)
  assert.doesNotMatch(result, /w-80|border-l border-gray-200|p-6 bg-gray-50|bg-blue-50|text-\[12px\]/)
  assert.equal((result.match(/<button type="button"/g) || []).length, 2)
})

test('las dos acciones tienen 48 px y cerrar No Procede no reabre la selección', () => {
  const source = readFileSync('app/quejas/components/QuejaDetalleModal.tsx', 'utf8')
  assert.match(source, /<button type="button" onClick=\{\(\) => openEvaluationDecision\('procede'\)\}/)
  assert.match(source, /<button type="button" onClick=\{\(\) => openEvaluationDecision\('no_procede'\)\}/)
  assert.equal((source.match(/className="group flex h-12 w-full/g) || []).length, 2)
  assert.match(source, /if \(respuestaNoProcede\) \{ setDecisionProcedencia\(null\); setDecisionOpen\(false\) \}/)
  assert.doesNotMatch(source, /if \(!completed\) setDecisionOpen\(true\)/)
})

test('Recibido y las etapas restantes respetan el color del catálogo', () => {
  for (const estado of ['Recibido', 'En Investigación', 'Pendiente de Revisión GC', 'Resuelto', 'Finalizado', 'No Procede']) {
    const result = html(CaseAction, { queja: { ...queja, estado, estado_color: 'warning', estado_nombre: 'Etiqueta configurada' }, runs: [], presentation: 'reference' })
    assert.match(result, /bg-qms-warning text-qms-warning-text/)
    assert.match(result, /Etiqueta configurada/)
  }
})

test('el contacto conserva los datos y muestra el nombre una sola vez sin el rótulo redundante', () => {
  for (const variant of ['details', 'panel']) {
    const result = html(CaseRequestHeader, { queja: { ...queja, email_cliente: 'persona@example.test', telefono: '00000000', fecha: '2026-11-10' }, reference: true, variant })
    assert.equal((result.match(/Cliente de prueba/g) || []).length, 1)
    assert.match(result, /persona@example.test/)
    assert.match(result, /00000000/)
    assert.doesNotMatch(result, /Datos de la solicitud/)
  }
})

test('el panel ampliado de dos columnas permite continuar la rueda al expediente', () => {
  for (const preserveEditorWidth of [false, true]) {
    const result = html(CaseWorkspace, {
      documentKey: 'case', presentation: 'reference', expanded: true,
      cyclePlacement: 'header', qualityTwoColumn: true, qualitySideGutters: true,
      preserveEditorWidth, compact: null, cycle: null, action: 'Acciones', children: 'Documento',
    })
    const aside = result.match(/<aside[^>]*data-case-coreui-docs-panel="true"[^>]*>/)?.[0] ?? ''
    assert.ok(aside.includes('@min-[1100px]:overflow-y-auto'))
    assert.ok(aside.includes('@min-[1100px]:overscroll-y-auto'))
    assert.ok(!aside.includes('overscroll-contain'))
    const outer = result.match(/<div[^>]*data-case-stack-scroll[^>]*>/)?.[0] ?? ''
    assert.ok(outer.includes('overflow-y-auto overscroll-contain'))
  }
})


test('Gantt de cierre conserva dos carriles, límite individual, acceso al resumen y neutralidad', () => {
  const { default: Gantt } = loadModule('app/quejas/components/QuejaCierreGantt.tsx')
  const props = { queja: { estado: 'Finalizado', fecha: '2026-11-02T12:00:00Z' }, runs: [], archivos: 2, adjuntosLoading: false, adjuntosError: false, onOpen() {} }
  const tree = Gantt(props)
  const nodes = value => Array.isArray(value) ? value.flatMap(nodes) : value?.props ? [value, ...nodes(value.props.children)] : []
  const all = nodes(tree)
  assert.equal(all.filter(n => n.props['data-gantt-stage']).length, 2)
  assert.equal(all.filter(n => n.props['data-gantt-bar'] !== undefined).length, 0)
  assert.equal(all.filter(n => n.props['data-gantt-limit'] !== undefined).length, 0)
  const opened = []
  const no = nodes(Gantt({ ...props, queja: { ...props.queja, estado: 'No Procede' }, onOpen: step => opened.push(step) }))
  const row = no.filter(n => n.props['data-gantt-stage'])
  assert.equal(row.length, 1)
  row[0].props.onClick()
  assert.deepEqual(opened, [0])
})


test('Gantt diario: meses, días completos, fines de semana, etiquetas y scroll localizado', () => {
  const { default: Gantt } = loadModule('app/quejas/components/QuejaCierreGantt.tsx')
  const q = { estado: 'Finalizado', fecha: '2026-11-25T12:00:00Z', fecha_cierre: '2026-11-25T20:00:00Z' }
  const snapshot = { rule: { duration: 3, day_type: 'business_days' }, calendar: { weekdays: [1,2,3,4,5], holidays: [], timezone: 'America/Costa_Rica' } }
  const run = { id: 'e', stage_id: 'quejas.evaluation', started_at: q.fecha, ended_at: '2026-11-25T14:00:00Z', expires_at: '2026-12-01T05:59:59.999Z', end_event: 'En Investigación', provenance: 'configured', snapshot }
  const inv = { ...run, id: 'i', stage_id: 'quejas.investigation', started_at: run.ended_at, ended_at: q.fecha_cierre, expires_at: '2026-12-17T05:59:59.999Z', end_event: 'Resuelto', snapshot: { ...snapshot, rule: { ...snapshot.rule, duration: 15 } } }
  const result = html(Gantt, { queja: q, runs: [run, inv], archivos: 1, adjuntosLoading: false, adjuntosError: false, onOpen() {} })
  assert.match(result, /data-gantt-grid[^>]*overflow-x-auto/)
  assert.match(result, /sticky left-0/)
  assert.match(result, /data-gantt-month[^>]*title="noviembre 2026"/)
  assert.match(result, /data-gantt-month[^>]*title="diciembre 2026"/)
  assert.match(result, /data-gantt-date[^>]*>25<\/div>/)
  assert.equal((result.match(/data-gantt-date=/g) || []).length, 27)
  assert.equal((result.match(/data-gantt-cell=/g) || []).length, 54)
  assert.equal((result.match(/data-gantt-nonworking="true"/g) || []).length, 16)
  assert.equal((result.match(/data-gantt-bar=[^>]*grid-column:2 \/ span 1/g) || []).length, 2)
  assert.equal((result.match(/data-gantt-limit=/g) || []).length, 2)
  assert.equal((result.match(/data-gantt-deadline-day="true"/g) || []).length, 18)
  assert.match(result, /Línea de tiempo del expediente/)
  assert.match(result, /Vencimiento: /)
  assert.match(result, /data-gantt-limit=[^>]*justify-self-center/)
  assert.match(result, /25 nov 2026/)
  assert.match(result, /Mismo día · /)
  assert.match(result, /Vencida/)
  assert.match(result, /Ver resumen/)
  assert.doesNotMatch(result, /Calendario de ejecución|Cada columna|Días agrupados|Fuera de plazo|&lt; 1 día|≈|Límite: /)
})


test('resumen Gantt ampliado ocupa ancho disponible y altura disponible, sin alterar hoja de trabajo', () => {
  const props = { documentKey: 'case', presentation: 'reference', expanded: true, cyclePlacement: 'header', qualityTwoColumn: true, qualitySideGutters: true, compact: null, cycle: null, action: 'Acciones', children: 'Contenido' }
  for (const preserveEditorWidth of [false, true]) {
    const summary = html(CaseWorkspace, { ...props, preserveEditorWidth, documentStyle: 'summary' })
    const main = summary.match(/<main data-case-document[^>]*>/)?.[0] ?? ''
    assert.match(main, /data-case-gantt-summary="true"/)
    assert.match(main, /w-full/)
    assert.match(main, /flex-col/)
    assert.doesNotMatch(main, /max-w-\[210mm\]|min-h-\[calc|pb-6/)
    assert.match(summary, /data-case-document-scroll[^>]*items-stretch[^>]*p-6/)
    const sheet = html(CaseWorkspace, { ...props, preserveEditorWidth, documentStyle: 'sheet' })
    assert.doesNotMatch(sheet, /data-case-gantt-summary=/)
    assert.match(sheet.match(/<main data-case-document[^>]*>/)?.[0] ?? '', /min-h-\[calc/)
  }
})


test('No Procede mantiene una fila y el límite real dentro de su horizonte', () => {
  const { default: Gantt } = loadModule('app/quejas/components/QuejaCierreGantt.tsx')
  const q = { estado: 'No Procede', fecha: '2026-11-27T12:00:00Z', fecha_cierre: '2026-11-27T20:00:00Z' }
  const snapshot = { rule: { duration: 3, day_type: 'business_days' }, calendar: { weekdays: [1,2,3,4,5], holidays: [], timezone: 'America/Costa_Rica' } }
  const run = { id: 'e', stage_id: 'quejas.evaluation', started_at: q.fecha, ended_at: q.fecha_cierre, expires_at: '2026-12-02T23:00:00Z', end_event: 'No Procede', provenance: 'configured', snapshot }
  const result = html(Gantt, { queja: q, runs: [run], archivos: 0, adjuntosLoading: false, adjuntosError: false, onOpen() {} })
  assert.equal((result.match(/data-gantt-stage=/g) || []).length, 1)
  assert.equal((result.match(/data-gantt-date=/g) || []).length, 6)
  assert.match(result, /data-gantt-limit=[^>]*grid-column:7 \/ span 1/)
  assert.doesNotMatch(result, /Investigación|Límite: /)
  assert.match(result, /A tiempo/)
})
