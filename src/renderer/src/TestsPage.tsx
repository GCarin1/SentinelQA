import {
  ChevronRight,
  FileText,
  FolderInput,
  ListChecks,
  Play,
  RotateCcw,
  Search,
  Square,
  Square as SquareIcon,
  SquareCheck,
  Trash2,
} from 'lucide-react'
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
import { foldersOf, inFolder, tagsOf } from '../../shared/tags'
import { isUnstable, type PastRun } from '../../shared/history'
import { FolderForm } from './FolderForm'
import { MethodsPage } from './MethodsPage'
import { ReportPanel } from './ReportPanel'
import { VideoOption } from './VideoOption'
import { ScheduleForm } from './ScheduleForm'
import { TestDetail } from './TestDetail'
import { canLeave } from './unsaved'
import { confirmAction } from './ui/Dialog'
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
  /** Mostra na aba Navegador o teste em execução. */
  watch: () => void
  openBug: (id: number) => void
}

const CLOSED_KEY = 'pastas-fechadas'
const closedFolders = (): string[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.map(String) : []
  } catch {
    return []
  }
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

export function TestsPage({ selected, select, progress, batch, settings, save, notify, goToAgent, goToBrowser, watch, openBug }: Props) {
  const [tests, setTests] = useState<TestCase[] | null>(null)
  const [methods, setMethods] = useState<Method[]>([])
  const [showMethods, setShowMethods] = useState(false)
  const [history, setHistory] = useState<Record<number, PastRun[]>>({})
  const [bugs, setBugs] = useState<Bug[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [screenRevision, setScreenRevision] = useState(0)
  const [feature, setFeature] = useState('')
  const [search, setSearch] = useState('')
  const [result, setResult] = useState<Result>('')
  const [tag, setTag] = useState('')
  const [editing, setEditing] = useState(false)
  /** Testes marcados, ou null fora do modo de seleção. */
  const [marked, setMarked] = useState<number[] | null>(null)
  const [moving, setMoving] = useState(false)
  const [closed, setClosed] = useState<string[]>(closedFolders)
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
  useEffect(() => () => void (draft && sentinel.discardDraft(draft.id)), [draft?.id])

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
      change={(index) => void canLeave().then((yes) => yes && setShowMethods(index === 1))}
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
  const folders = foldersOf(tests)
  const sections = [...new Set(listed.map(({ folder = '' }) => folder))]
    // Sem pasta fica por último.
    .sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, 'pt-BR'))
    .map((folder) => {
      const inside = listed.filter((item) => (item.folder ?? '') === folder)
      const groups = [...new Set(inside.map((item) => item.feature))].map((name) => ({
        name,
        items: inside.filter((item) => item.feature === name),
      }))
      return { folder, count: inside.length, groups }
    })
  // Durante uma edição, um filtro não troca o teste aberto.
  const test = (editing ? tests : listed).find(({ id }) => id === selected) ?? sections[0]?.groups[0]?.items[0]
  const chosenTests = tests.filter(({ id }) => marked?.includes(id))
  const toggleFolder = (name: string) => {
    const next = closed.includes(name) ? closed.filter((item) => item !== name) : [...closed, name]
    setClosed(next)
    localStorage.setItem(CLOSED_KEY, JSON.stringify(next))
  }
  const stopMarking = () => {
    setMarked(null)
    setMoving(false)
  }
  const removeMarked = async () => {
    const count = chosenTests.length
    const yes = await confirmAction({
      title: count === 1 ? 'Excluir o teste selecionado?' : `Excluir os ${count} testes selecionados?`,
      text: 'As capturas e os vídeos das falhas deles também serão apagados deste computador.',
      action: 'Excluir',
    })
    if (!yes) return
    await sentinel.deleteTests(chosenTests.map(({ id }) => id))
    stopMarking()
    await load()
    notify({ kind: 'ok', text: count === 1 ? 'Teste excluído.' : `${count} testes excluídos.` })
  }
  const setup = [BROWSER_LABEL[settings.testBrowser], settings.environment, settings.schedule.enabled && 'agendado']
    .filter(Boolean)
    .join(', ')
  const run = (items: TestCase[]) => {
    if (settings.testBrowser === 'embutido' && settings.testWatch) watch()
    return sentinel
      .runTests(items.map(({ id }) => id))
      .then((result) => notify({ kind: result.failed.length ? 'erro' : 'ok', text: describeBatch(result) }))
      .catch(fail)
  }

  return (
    <div className={draft ? 'bugs reporting' : 'bugs'}>
      <div className="list-pane">
        <header className="list-head">
          <div className="row">
            <h2>Testes</h2>
            <span className="hint">{listed.length === tests.length ? tests.length : `${listed.length} de ${tests.length}`}</span>
            <div className="spacer" />
            <button className="link" aria-pressed={marked !== null} onClick={() => (marked ? stopMarking() : setMarked([]))}>
              {marked ? 'Cancelar seleção' : 'Selecionar'}
            </button>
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
          {marked && (
            <div className="marking" role="group" aria-label="Testes selecionados">
              <div className="row">
                <span>{marked.length === 1 ? '1 selecionado' : `${marked.length} selecionados`}</span>
                <button className="link" onClick={() => setMarked(marked.length === listed.length ? [] : listed.map(({ id }) => id))}>
                  {marked.length === listed.length ? 'Desmarcar todos' : 'Marcar todos'}
                </button>
              </div>
              {moving ? (
                <FolderForm
                  folders={folders}
                  initial=""
                  cancel={() => setMoving(false)}
                  save={(folder) =>
                    void sentinel
                      .moveTests(marked, folder)
                      .then((list) => {
                        setTests(list)
                        stopMarking()
                      })
                      .catch(fail)
                  }
                />
              ) : (
                <div className="row wrap">
                  <button disabled={!marked.length || progress.length > 0} onClick={() => void run(chosenTests)}>
                    <Play size={14} aria-hidden /> Executar
                  </button>
                  <button disabled={!marked.length} onClick={() => setMoving(true)}>
                    <FolderInput size={14} aria-hidden /> Mover
                  </button>
                  <button
                    className="danger"
                    disabled={!marked.length || progress.length > 0}
                    onClick={() => void removeMarked().catch(fail)}
                  >
                    <Trash2 size={14} aria-hidden /> Excluir
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="row" hidden={batch !== null || marked !== null}>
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
              <>
                <label className="check">
                  <input type="checkbox" checked={settings.testWatch} onChange={({ target }) => void save({ testWatch: target.checked })} />
                  Mostrar a execução na aba Navegador
                </label>
                <p className="hint">O navegador embutido executa um teste por vez e não grava vídeo.</p>
              </>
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
          {sections.flatMap(({ folder, count, groups }) => [
            folders.length > 0 && (
              <li key={`p ${folder}`} className="folder">
                <button aria-expanded={!closed.includes(folder)} onClick={() => toggleFolder(folder)}>
                  <ChevronRight size={14} aria-hidden />
                  <span>{folder || 'Sem pasta'}</span>
                  <small>{count}</small>
                </button>
                {folder && (
                  <button
                    className="icon"
                    aria-label={`Executar a pasta ${folder}`}
                    title="Executar a pasta e as que estão dentro dela"
                    disabled={progress.length > 0 || batch !== null}
                    onClick={() => void run(listed.filter((item) => inFolder(item, folder)))}
                  >
                    <Play size={13} aria-hidden />
                  </button>
                )}
              </li>
            ),
            ...(folders.length > 0 && closed.includes(folder) ? [] : groups).flatMap(({ name, items }) => [
              <li key={`f ${folder} ${name}`} className="group">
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
                    <button
                      aria-current={!marked && item.id === test?.id ? 'true' : undefined}
                      aria-pressed={marked ? marked.includes(item.id) : undefined}
                      onClick={() =>
                        marked
                          ? setMarked(marked.includes(item.id) ? marked.filter((id) => id !== item.id) : [...marked, item.id])
                          : void canLeave().then((yes) => yes && select(item.id))
                      }
                    >
                      {marked ? (
                        marked.includes(item.id) ? (
                          <SquareCheck size={15} aria-hidden />
                        ) : (
                          <SquareIcon size={15} aria-hidden />
                        )
                      ) : (
                        <StatusIcon tone={tone} />
                      )}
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
            ]),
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
          save={save}
          folders={folders}
          screenRevision={screenRevision}
          watch={watch}
          onEditing={(on) => {
            setEditing(on)
            if (on) select(test.id)
          }}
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
          onChange={(next) => {
            setDraft(next)
            // A tela guardada no teste também pode ter mudado.
            setScreenRevision((value) => value + 1)
          }}
          onDiscard={() => setDraft(null)}
        />
      )}
    </div>
  )
}
