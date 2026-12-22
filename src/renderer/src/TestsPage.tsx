import { ChevronRight, FileText, ListChecks, Play, RotateCcw, Search, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BROWSER_LABEL } from '../../shared/browsers'
import type { Method } from '../../shared/methods'
import type { TestCase } from '../../shared/steps'
import type { Bug, Draft, Settings, TestProgress } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { describeBatch, MAX_PARALLEL, type BatchProgress } from '../../shared/schedule'
import { BrowserSelect } from './BrowserSelect'
import { plain } from '../../shared/network'
import { tagsOf } from '../../shared/tags'
import { isUnstable, type PastRun } from '../../shared/history'
import { MethodsPage } from './MethodsPage'
import { ReportPanel } from './ReportPanel'
import { VideoOption } from './VideoOption'
import { ScheduleForm } from './ScheduleForm'
import { TestDetail } from './TestDetail'
import { StatusIcon, type Tone } from './ui/Badge'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { ago } from './ui/time'
import { Views } from './ui/Views'

export interface Props {
  selected: number | null
  select: (id: number) => void
  progress: TestProgress[]
  batch: BatchProgress | null
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice | null) => void
  goToAgent: () => void
  goToBrowser: () => void
  openBug: (id: number) => void
}

const RESULTS = {
  '': 'Resultado',
  passou: 'Passou',
  falhou: 'Falhou',
  instavel: 'Instável',
  'nao-executado': 'Não executado',
} as const
type Result = keyof typeof RESULTS

function hasResult({ lastRun }: TestCase, past: PastRun[], result: Result): boolean {
  if (result === 'instavel') return isUnstable(past)
  if (result === 'nao-executado') return !lastRun
  return !result || lastRun?.ok === (result === 'passou')
}

export function testStatus({ lastRun }: TestCase, running: boolean): { label: string; tone: Tone } {
  if (running) return { label: 'Executando', tone: 'andamento' }
  if (!lastRun) return { label: 'Não executado', tone: 'neutro' }
  return lastRun.ok ? { label: 'Passou', tone: 'ok' } : { label: 'Falhou', tone: 'erro' }
}

export function TestsPage({ selected, select, progress, batch, settings, save, notify, goToAgent, goToBrowser, openBug }: Props) {
  const [tests, setTests] = useState<TestCase[] | null>(null)
  const [methods, setMethods] = useState<Method[]>([])
  const [showMethods, setShowMethods] = useState(false)
  const [history, setHistory] = useState<Record<number, PastRun[]>>({})
  const [bugs, setBugs] = useState<Bug[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [feature, setFeature] = useState('')
  const [search, setSearch] = useState('')
  const [result, setResult] = useState<Result>('')
  const [tag, setTag] = useState('')
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () =>
    Promise.all([sentinel.listTests(), sentinel.testHistory(), sentinel.listBugs(), sentinel.listMethods()])
      .then(([list, runs, saved, shared]) => {
        setMethods(shared)
        setBugs(saved)
        setTests(list)
        setHistory(runs)
      })
      .catch(fail)

  // Um teste também roda por agendamento ou pela IDE: ao fim de cada um, a lista traz o resultado.
  useEffect(() => void load(), [progress.length, batch?.done])
  // Um relato que não foi salvo termina ao ser trocado ou ao sair da página.
  useEffect(() => () => void (draft && sentinel.discardDraft(draft.id)), [draft])

  /** Um teste que a pessoa pediu para ver não pode ficar escondido por um filtro. */
  const showAll = () => {
    setSearch('')
    setFeature('')
    setResult('')
    setTag('')
  }
  if (!tests) return <Skeleton />
  const views = methods.length > 0 && (
    <Views
      label="Testes e métodos"
      options={['Testes', `Métodos (${methods.length})`]}
      active={showMethods ? 1 : 0}
      change={(index) => setShowMethods(index === 1)}
    />
  )
  if (showMethods && methods.length > 0) {
    return (
      <MethodsPage
        methods={methods}
        tests={tests}
        settings={settings}
        busy={progress.length > 0}
        views={views}
        notify={notify}
        reload={load}
        openTest={(id) => {
          setShowMethods(false)
          showAll()
          select(id)
        }}
      />
    )
  }
  if (tests.length === 0) {
    return (
      <EmptyState
        Icon={ListChecks}
        title="Nenhum teste salvo"
        text="Peça um teste ao agente ou grave você mesmo no navegador. Depois, reexecute quando quiser, sem usar IA."
      >
        <button className="primary" onClick={goToAgent}>
          Pedir um teste
        </button>
        <button onClick={goToBrowser}>Gravar no navegador</button>
      </EmptyState>
    )
  }
  const features = [...new Set(tests.map((item) => item.feature))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  // A funcionalidade escolhida pode ter sido renomeada ou excluída.
  const chosen = features.includes(feature) ? feature : ''
  const tags = tagsOf(tests)
  const chosenTag = tags.includes(tag) ? tag : ''
  const listed = tests.filter(
    (item) =>
      (!chosen || item.feature === chosen) &&
      (!chosenTag || item.tags?.includes(chosenTag)) &&
      hasResult(item, history[item.id] ?? [], result) &&
      plain(`${item.name} ${item.feature} ${item.id}`).includes(plain(search.trim())),
  )
  const broken = listed.filter(({ lastRun }) => lastRun && !lastRun.ok)
  const groups = [...new Set(listed.map((item) => item.feature))].map((name) => ({
    name,
    items: listed.filter((item) => item.feature === name),
  }))
  const test = listed.find(({ id }) => id === selected) ?? groups[0]?.items[0]
  const setup = [BROWSER_LABEL[settings.testBrowser], settings.environment, settings.schedule.enabled && 'agendado']
    .filter(Boolean)
    .join(', ')
  const run = (items: TestCase[]) =>
    sentinel
      .runTests(items.map(({ id }) => id))
      .then((result) => notify({ kind: result.failed.length ? 'erro' : 'ok', text: describeBatch(result) }))
      .catch(fail)

  return (
    <div className={draft ? 'bugs reporting' : 'bugs'}>
      <div className="list-pane">
        <header className="list-head">
          <div className="row">
            <h2>Testes</h2>
            <span className="hint">{listed.length === tests.length ? tests.length : `${listed.length} de ${tests.length}`}</span>
            <div className="spacer" />
            <button
              className="icon"
              aria-label="Relatório"
              title="Salvar relatório em HTML dos testes listados"
              onClick={() =>
                sentinel
                  .exportReport(listed.map(({ id }) => id))
                  .then((file) => file && notify({ kind: 'ok', text: `Relatório salvo em ${file}` }))
                  .catch(fail)
              }
            >
              <FileText size={16} />
            </button>
          </div>
          {views}
          <label className="search">
            <Search size={14} aria-hidden />
            <input
              type="search"
              aria-label="Buscar testes"
              placeholder="Buscar por nome ou número"
              value={search}
              onChange={({ target }) => setSearch(target.value)}
            />
          </label>
          {features.length > 1 && (
            <select aria-label="Funcionalidade" value={chosen} onChange={({ target }) => setFeature(target.value)}>
              <option value="">Todas as funcionalidades</option>
              {features.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          )}
          <div className="row">
            <select aria-label="Resultado" value={result} onChange={({ target }) => setResult(target.value as Result)}>
              {Object.entries(RESULTS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            {tags.length > 0 && (
              <select aria-label="Etiqueta" value={chosenTag} onChange={({ target }) => setTag(target.value)}>
                <option value="">Etiqueta</option>
                {tags.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            )}
          </div>
          {batch && (
            <div className="batch">
              <div className="row">
                <span>
                  {batch.done} de {batch.total} concluídos
                </span>
                {batch.failed > 0 && <span className="error-text">{batch.failed === 1 ? '1 falhou' : `${batch.failed} falharam`}</span>}
              </div>
              <progress aria-label="Andamento da execução em grupo" max={batch.total} value={batch.done} />
              <button onClick={() => void sentinel.stopTests()}>
                <Square size={13} aria-hidden /> Interromper todos
              </button>
            </div>
          )}
          <div className="row" hidden={batch !== null}>
            <button className="grow" disabled={progress.length > 0 || listed.length === 0} onClick={() => run(listed)}>
              <Play size={14} aria-hidden /> Executar todos
            </button>
            {broken.length > 0 && (
              <button className="grow" disabled={progress.length > 0} onClick={() => run(broken)}>
                <RotateCcw size={14} aria-hidden /> Repetir {broken.length === 1 ? 'a falha' : `as ${broken.length} falhas`}
              </button>
            )}
          </div>
        </header>
        <details className="run-options">
          <summary>
            <ChevronRight size={14} aria-hidden /> <span>Como executar</span> <small>{setup}</small>
          </summary>
          <div className="fold-body">
            {settings.environments.length > 0 && (
              <label>
                Ambiente
                <select value={settings.environment} onChange={({ target }) => void save({ environment: target.value })}>
                  <option value="">Endereços gravados no teste</option>
                  {settings.environments.map(({ name }) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            )}
            <BrowserSelect
              label="Navegador"
              value={settings.testBrowser}
              onChange={(testBrowser) => void save({ testBrowser })}
              notify={notify}
            />
            {settings.testBrowser === 'embutido' ? (
              <p className="hint">O navegador embutido executa um teste por vez e não grava vídeo.</p>
            ) : (
              <>
                <label>
                  Testes ao mesmo tempo
                  <select value={settings.testParallel} onChange={({ target }) => void save({ testParallel: Number(target.value) })}>
                    {Array.from({ length: MAX_PARALLEL }, (_, index) => index + 1).map((count) => (
                      <option key={count}>{count}</option>
                    ))}
                  </select>
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={settings.testWindow}
                    onChange={({ target }) => void save({ testWindow: target.checked })}
                  />
                  Mostrar a janela
                </label>
                <label className="check">
                  <input type="checkbox" checked={settings.testLogin} onChange={({ target }) => void save({ testLogin: target.checked })} />
                  Usar o login do navegador embutido
                </label>
                <VideoOption checked={settings.testVideo} onChange={(testVideo) => save({ testVideo })} notify={notify} />
              </>
            )}
            <ScheduleForm
              schedule={settings.schedule}
              features={features}
              tags={tags}
              embedded={settings.testBrowser === 'embutido'}
              save={(schedule) => void save({ schedule })}
            />
          </div>
        </details>
        <ul className="bug-list scroll">
          {groups.flatMap(({ name, items }) => [
            <li key={`f ${name}`} className="group">
              {name}
            </li>,
            ...items.map((item) => {
              const { label, tone } = testStatus(
                item,
                progress.some(({ testId }) => testId === item.id),
              )
              const past = history[item.id] ?? []
              return (
                <li key={item.id}>
                  <button aria-current={item.id === test?.id ? 'true' : undefined} onClick={() => select(item.id)}>
                    <StatusIcon tone={tone} />
                    <div>
                      <span>{item.name}</span>
                      <small>
                        {label}
                        {isUnstable(past) && ', instável'}, nº {item.id}
                        {item.lastRun && `, ${ago(item.lastRun.startedAt)}`}
                      </small>
                    </div>
                    {past.length > 1 && (
                      <i className="spark" title={`Últimas ${past.length} execuções`} aria-hidden>
                        {past.toReversed().map(({ startedAt, ok }) => (
                          <b key={startedAt} className={ok ? 'ok' : 'erro'} />
                        ))}
                      </i>
                    )}
                  </button>
                </li>
              )
            }),
          ])}
        </ul>
      </div>
      {!test ? (
        <div className="empty">
          <p>Nenhum teste com estes filtros.</p>
          <button onClick={showAll}>Mostrar todos</button>
        </div>
      ) : (
        <TestDetail
          key={test.id}
          test={test}
          methods={methods}
          history={history[test.id] ?? []}
          progress={progress}
          settings={settings}
          notify={notify}
          reload={load}
          bugs={bugs.filter(({ evidence }) => evidence.test?.id === test.id)}
          reporting={draft !== null}
          report={() => sentinel.reportTest(test.id).then(setDraft).catch(fail)}
          openBug={openBug}
          replace={(next) => setTests(tests.map((item) => (item.id === next.id ? next : item)))}
          open={async (id) => {
            showAll()
            await load()
            select(id)
          }}
        />
      )}
      {draft && (
        <ReportPanel
          key={draft.id}
          draft={draft}
          settings={settings}
          save={save}
          zoom
          onSaved={(bug) => {
            setDraft(null)
            notify({ kind: 'ok', text: `Bug ${bug.id} salvo.` })
            void load()
          }}
          onDiscard={() => setDraft(null)}
        />
      )}
    </div>
  )
}
