import {
  Blocks,
  ChevronRight,
  CircleDot,
  Download,
  FileCode,
  FileJson,
  FileText,
  Folder,
  FolderInput,
  ListChecks,
  ListPlus,
  Bot,
  Play,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Square,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { reportsOf } from '../../shared/bug-merge'
import { isAppTest, type Method } from '../../shared/methods'
import type { Contract } from '../../shared/contract'
import type { VersionsView } from '../../shared/versions'
import type { PickedElement, SiteScreen } from '../../shared/screens'
import type { TestCase } from '../../shared/steps'
import type { AndroidState } from '../../shared/android'
import type { Bug, Draft, PageState, ProjectView, Settings, TestProgress } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { dataNames } from '../../shared/data'
import { useTip } from './shortcuts'
import { describeBatch, type BatchProgress, type BatchResult } from '../../shared/schedule'
import { hasWords } from '../../shared/network'
import { foldersOf, inFolder, tagsOf } from '../../shared/tags'
import { isUnstable, passedOnRetry, type PastRun } from '../../shared/history'
import { matchesResult, RESULTS, resultOf, sortTests, type Result } from '../../shared/test-list'
import { FolderForm } from './FolderForm'
import { editTest, newTest, type Building } from './building'
import { DataPage } from './DataPage'
import { networkIn } from '../../shared/condition'
import { RunBand } from './EnvironmentBand'
import { FlowsPage } from './FlowsPage'
import { ScreensPage, type ScreenPlace } from './ScreensPage'
import { SuitesPage } from './SuitesPage'
import { TestBuilder } from './TestBuilder'
import { codeState, DamagedFiles } from './ProjectCode'
import { ReportPanel } from './ReportPanel'
import { TestDetail } from './TestDetail'
import { canLeave } from './unsaved'
import { confirmAction } from './ui/Dialog'
import { Badge, StatusIcon, type Tone } from './ui/Badge'
import { Chips } from './ui/Chips'
import { useListKeys, useSelection } from './ui/list'
import { ContractDialog } from './ContractDialog'
import { ExportDialog } from './ExportDialog'
import { Menu, MenuItem } from './ui/Menu'
import { RunOptions } from './RunOptions'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { ago } from './ui/time'
import { Views } from './ui/Views'
export type TestsTab = 'testes' | 'fluxos' | 'telas' | 'suites' | 'dados'
/** Onde a pessoa estava na página. Fica no aplicativo, porque pegar um elemento leva ao Navegador e volta. */
export interface TestsPlace extends ScreenPlace {
  tab: TestsTab
}
export interface Props {
  place: TestsPlace
  setPlace: (place: TestsPlace) => void
  /** Relato da falha de um teste. Fica no aplicativo para sobreviver à troca de página. */
  draft: Draft | null
  setDraft: (draft: Draft | null) => void
  building: Building | null
  setBuilding: (building: Building | null) => void
  /** Há uma gravação em andamento. */
  recording: boolean
  /** Grava no Navegador a partir do passo aberto no construtor. */
  record: () => void
  /** Pega no Navegador um elemento para o teste aberto no construtor. */
  pickForTest: () => void
  pickHere: (after: number | null) => void
  site: PageState | null
  android: AndroidState
  pick: (title: string, use: (picked: PickedElement) => Promise<void>) => void
  show: (title: string, selectors: string[]) => void
  selected: number | null
  select: (id: number | null) => void
  progress: TestProgress[]
  batch: BatchProgress | null
  groupResult: BatchResult | null
  setGroupResult: (result: BatchResult | null) => void
  /** Testes que um aviso do computador pediu para mostrar. */
  showOnly: number[] | null
  shownOnly: () => void
  /** Projeto aberto. Chega um novo objeto a cada mudança na pasta. */
  project: ProjectView | null
  versions: VersionsView | null
  openVersions: () => void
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
const GROUPING_KEY = 'testes-agrupar'
type Grouping = 'pasta' | 'funcionalidade'
export function testStatus({ lastRun }: TestCase, running: TestProgress | undefined): { label: string; tone: Tone } {
  if (running) return { label: running.attempt > 1 ? `Repetindo, tentativa ${running.attempt} de ${running.attempts}` : 'Executando', tone: 'andamento' }
  if (!lastRun) return { label: 'Não executado', tone: 'neutro' }
  if (passedOnRetry(lastRun)) return { label: `Passou na ${lastRun.attempts}ª`, tone: 'aviso' }
  return lastRun.ok ? { label: 'Passou', tone: 'ok' } : { label: 'Falhou', tone: 'erro' }
}
/** Um teste que não pôde rodar pede atenção, mas não é uma falha do sistema testado. */
const batchTone = ({ failed, skipped, blocked, retriedIds }: BatchResult): Tone => (failed.length ? 'erro' : skipped || blocked || retriedIds ? 'aviso' : 'ok')
const TONE: Record<Result, Tone> = { falhou: 'erro', instavel: 'aviso', 'nao-executado': 'neutro', passou: 'ok' }
export function TestsPage({
  selected,
  select,
  progress,
  batch,
  groupResult,
  setGroupResult,
  showOnly,
  shownOnly,
  project,
  versions,
  openVersions,
  settings,
  save,
  notify,
  goToAgent,
  goToBrowser,
  watch,
  openBug,
  place,
  setPlace,
  draft,
  setDraft,
  building,
  setBuilding,
  recording,
  record,
  pickForTest,
  pickHere,
  site,
  android,
  pick,
  show,
}: Props) {
  const tip = useTip()
  const [tests, setTests] = useState<TestCase[] | null>(null)
  const [methods, setMethods] = useState<Method[]>([])
  const [screens, setScreens] = useState<SiteScreen[]>([])
  const [history, setHistory] = useState<Record<number, PastRun[]>>({})
  const [bugs, setBugs] = useState<Bug[]>([])
  const [screenRevision, setScreenRevision] = useState(0)
  const [feature, setFeature] = useState('')
  const [search, setSearch] = useState('')
  const [result, setResult] = useState<Result | ''>('')
  const [tag, setTag] = useState('')
  /** Só estes testes, os que falharam ou repetiram na execução em grupo. */
  const [only, setOnly] = useState<{ ids: number[]; label: string } | null>(null)
  /** Testes que a pessoa está exportando. */
  const [exporting, setExporting] = useState<number[] | null>(null)
  const [contract, setContract] = useState<Contract | null>(null)
  /** O que a barra de seleção está pedindo. */
  const [asking, setAsking] = useState<'pasta' | 'etiqueta' | null>(null)
  const [newTags, setNewTags] = useState('')
  const [grouping, setGrouping] = useState<Grouping>(localStorage.getItem(GROUPING_KEY) === 'funcionalidade' ? 'funcionalidade' : 'pasta')
  const [closed, setClosed] = useState<string[]>(closedFolders)
  /** Entre um teste e outro do grupo, a faixa continua com o ambiente da execução. */
  const lastRun = useRef<TestProgress | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () =>
    Promise.all([sentinel.listTests(), sentinel.testHistory(), sentinel.listBugs(), sentinel.listMethods(), sentinel.listScreens()])
      .then(([list, runs, saved, shared, places]) => {
        setScreens(places)
        setMethods(shared)
        setBugs(saved)
        setTests(list)
        setHistory(runs)
      })
      .catch(fail)
  // Um teste também roda por agendamento ou pela IDE: ao fim de cada um, a lista traz o resultado.
  useEffect(() => void load(), [progress.length, batch?.done, project])
  /** Um teste que a pessoa pediu para ver não pode ficar escondido por um filtro. */
  const showAll = () => {
    setSearch('')
    setFeature('')
    setResult('')
    setTag('')
    setOnly(null)
  }
  useEffect(() => {
    if (!showOnly) return
    showAll()
    if (showOnly.length) setOnly({ ids: showOnly, label: 'Falhas da última execução em grupo' })
    shownOnly()
  }, [showOnly])
  const all = tests ?? []
  const isApp = (item: TestCase) => isAppTest(item, methods)
  const past = (id: number) => history[id] ?? []
  const features = [...new Set(all.map((item) => item.feature))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  // A funcionalidade escolhida pode ter sido renomeada ou excluída.
  const chosenFeature = features.includes(feature) ? feature : ''
  const tags = tagsOf(all)
  const chosenTag = tags.includes(tag) ? tag : ''
  const matching = all.filter(
    (item) =>
      (!chosenFeature || item.feature === chosenFeature) &&
      (!chosenTag || item.tags?.includes(chosenTag)) &&
      hasWords(`${item.name} ${item.feature} ${item.folder ?? ''} ${item.id} ${item.tags?.join(' ') ?? ''} ${isApp(item) ? 'aplicativo' : ''}`, search),
  )
  const listed = sortTests(
    matching.filter((item) => (!only || only.ids.includes(item.id)) && (!result || matchesResult(item, past(item.id), result))),
    history,
  )
  const folders = foldersOf(all)
  /** Sem nenhuma pasta criada, um grupo só não diz nada. */
  const grouped = grouping === 'funcionalidade' || folders.length > 0
  const groupOf = (item: TestCase) => (grouping === 'pasta' ? (item.folder ?? '') : item.feature)
  const sections = grouped
    ? // Uma pasta só com subpastas também aparece, para ser executada inteira.
      [...new Set([...listed.map(groupOf), ...(grouping === 'pasta' ? foldersOf(listed) : [])])]
        // Sem pasta fica por último.
        .sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, 'pt-BR'))
        .map((name) => ({ name, items: listed.filter((item) => groupOf(item) === name) }))
    : [{ name: '', items: listed }]
  const isClosed = (name: string) => grouped && closed.includes(name)
  const ids = sections.flatMap(({ name, items }) => (isClosed(name) ? [] : items.map(({ id }) => id)))
  const { chosen, clear, all: markAll, toggle, toggleAll } = useSelection(ids)
  const test = all.find(({ id }) => id === selected) ?? null
  const open = async (id: number) => {
    if (id !== test?.id && (await canLeave())) select(id)
  }
  /** Construtor ou outra parte da página: as teclas da lista não valem. */
  const elsewhere = building !== null || place.tab !== 'testes'
  const listShown = useRef(false)
  useEffect(() => {
    listShown.current = !elsewhere
    return () => void (listShown.current = false)
  }, [elsewhere])
  const testing = progress.length > 0 || batch !== null
  const marked = listed.filter(({ id }) => chosen.includes(id))
  const closeDetail = useListKeys({
    ids,
    opened: elsewhere ? null : (test?.id ?? null),
    open,
    close: async () => {
      if (!(await canLeave())) return false
      select(null)
      return true
    },
    selectAll: elsewhere ? () => {} : markAll,
    run: elsewhere || !marked.length ? null : () => void (!testing && run(marked)),
  })
  if (!tests) return <Skeleton />
  const repeating = progress.filter(({ attempt }) => attempt > 1).length
  lastRun.current = progress[0] ?? (testing ? lastRun.current : null)
  const runsAt = lastRun.current ?? settings
  const run = (items: TestCase[]) => {
    if (settings.testBrowser === 'embutido' && settings.testWatch && !items.every(isApp)) watch()
    setGroupResult(null)
    return sentinel
      .runTests(items.map(({ id }) => id))
      .then((result) => {
        setGroupResult(result)
        // Com a lista à vista, o resumo dela basta.
        if (!listShown.current) notify({ kind: batchTone(result) === 'ok' ? 'ok' : 'erro', text: describeBatch(result) })
      })
      .catch(fail)
  }
  if (building) {
    return (
      <TestBuilder
        building={building}
        change={setBuilding}
        close={() => setBuilding(null)}
        saved={(saved, runIt) => {
          setBuilding(null)
          setPlace({ ...place, tab: 'testes' })
          setTests([...all.filter(({ id }) => id !== saved.id), saved])
          showAll()
          select(saved.id)
          void load()
          if (!runIt) return notify({ kind: 'ok', text: 'Teste salvo. Execute para conferir.' })
          if (settings.testBrowser === 'embutido' && settings.testWatch && !isApp(saved)) watch()
          void sentinel.runTest(saved.id).then(load).catch(fail)
        }}
        kept={(test) => {
          setTests([...all.filter(({ id }) => id !== test.id), test])
          void load()
          notify({ kind: 'ok', text: 'Teste salvo. A depuração continua de onde parou.' })
        }}
        record={record}
        pick={pickForTest}
        pickHere={pickHere}
        site={site}
        android={android}
        tests={all}
        methods={methods}
        screens={screens}
        settings={settings}
        busy={testing || recording}
        inProject={project !== null}
        notify={notify}
      />
    )
  }
  const TABS: { id: TestsTab; label: string; count: number }[] = [
    { id: 'testes', label: 'Testes', count: all.length },
    { id: 'fluxos', label: 'Fluxos', count: methods.length },
    { id: 'telas', label: 'Telas', count: screens.length },
    { id: 'suites', label: 'Suítes', count: settings.suites.length },
    { id: 'dados', label: 'Dados', count: dataNames(settings.environments, settings.data).length },
  ]
  const views = (
    <Views
      label="Partes do projeto"
      options={TABS.map(({ label }) => label)}
      counts={TABS.map(({ count }) => count)}
      active={TABS.findIndex(({ id }) => id === place.tab)}
      change={(index) =>
        void canLeave().then((yes) => {
          if (!yes) return
          setPlace({ ...place, tab: TABS[index]!.id })
          void load()
        })
      }
    />
  )
  const build = () => setBuilding(newTest(settings.testStyle.tags))
  const goToTest = (id: number) => {
    setPlace({ ...place, tab: 'testes' })
    showAll()
    select(id)
  }
  if (place.tab === 'fluxos') {
    if (methods.length > 0)
      return (
        <FlowsPage
          methods={methods}
          tests={tests}
          settings={settings}
          project={project}
          busy={progress.length > 0}
          views={views}
          notify={notify}
          reload={load}
          openTest={goToTest}
        />
      )
    return (
      <div className="register">
        <header className="register-head">
          <div className="row">
            <h2>Testes</h2>
            {views}
          </div>
        </header>
        <EmptyState
          Icon={Blocks}
          title="Nenhum fluxo"
          text="Um fluxo guarda passos que vários testes repetem, como entrar no sistema. O agente cria um quando percebe a repetição, e os testes salvos passam a usá-lo."
        >
          <button onClick={goToAgent}>Pedir ao agente</button>
        </EmptyState>
      </div>
    )
  }
  if (place.tab === 'telas') {
    return (
      <ScreensPage
        screens={screens}
        setScreens={setScreens}
        tests={tests}
        methods={methods}
        busy={testing}
        project={project}
        views={views}
        place={place}
        setPlace={(next) => setPlace({ ...place, ...next })}
        reload={load}
        pick={pick}
        show={show}
        notify={notify}
      />
    )
  }
  if (place.tab === 'suites') {
    return (
      <SuitesPage
        tests={tests}
        tags={tags}
        settings={settings}
        save={save}
        busy={testing}
        views={views}
        run={run}
        openTest={goToTest}
        notify={notify}
      />
    )
  }
  if (place.tab === 'dados') {
    return (
      <DataPage
        tests={tests}
        methods={methods}
        settings={settings}
        save={save}
        inProject={project !== null}
        views={views}
        notify={notify}
      />
    )
  }
  const readContract = () => void sentinel.readContract().then(setContract, fail)
  const contractDialog = contract && (
    <ContractDialog
      contract={contract}
      close={() => setContract(null)}
      done={({ created, repeated, folder }) => {
        setContract(null)
        void load()
        const kept = repeated ? ` ${repeated === 1 ? 'Um já existia e ficou' : `${repeated} já existiam e ficaram`} como ${repeated === 1 ? 'estava' : 'estavam'}.` : ''
        notify({ kind: 'ok', text: `${created === 0 ? 'Nenhum teste novo' : created === 1 ? 'Um teste criado' : `${created} testes criados`} na pasta ${folder}.${kept}` })
      }}
    />
  )
  if (tests.length === 0) {
    return (
      <div className="register">
        <header className="register-head">
          <div className="row">
            <h2>Testes</h2>
            {views}
          </div>
          <DamagedFiles project={project} notify={notify} />
        </header>
        <EmptyState
          Icon={ListChecks}
          title="Nenhum teste salvo"
          text="Peça um teste ao agente, monte escolhendo os passos ou grave enquanto usa o sistema. Depois, reexecute quando quiser, sem usar IA."
        >
          <button className="primary" onClick={goToAgent}>
            Pedir um teste
          </button>
          <button onClick={build}>Montar passos</button>
          <button onClick={goToBrowser}>Gravar no navegador</button>
          <button onClick={readContract}>Do contrato de uma API</button>
        </EmptyState>
        {contractDialog}
      </div>
    )
  }
  const broken = listed.filter(({ lastRun }) => lastRun && !lastRun.ok)
  const busy = testing
  const toggleGroup = (name: string) => {
    const next = closed.includes(name) ? closed.filter((item) => item !== name) : [...closed, name]
    setClosed(next)
    localStorage.setItem(CLOSED_KEY, JSON.stringify(next))
  }
  const finish = (list: TestCase[]) => {
    setTests(list)
    setAsking(null)
    setNewTags('')
    clear()
  }
  const removeChosen = async () => {
    const count = chosen.length
    const yes = await confirmAction({
      title: count === 1 ? 'Excluir o teste selecionado?' : `Excluir os ${count} testes selecionados?`,
      text: 'As capturas e os vídeos das falhas deles também serão apagados deste computador.',
      action: 'Excluir',
    })
    if (!yes) return
    if (test && chosen.includes(test.id)) select(null)
    await sentinel.deleteTests(chosen)
    clear()
    await load()
    notify({ kind: 'ok', text: count === 1 ? 'Teste excluído.' : `${count} testes excluídos.` })
  }
  const countOf = (id: Result | '') => (id ? matching.filter((item) => matchesResult(item, past(item.id), id)).length : matching.length)
  const coded = (id: number) => {
    const state = codeState(project, (item) => item.kind === 'teste' && item.test === id)
    return state && (state.manual ? 'código mantido, ' : <span className="warning-text">código alterado, </span>)
  }
  const bugsOf = (id: number) => bugs.filter((bug) => reportsOf(bug).some(({ evidence }) => evidence.test?.id === id))
  return (
    <div className="register">
      {contractDialog}
      {exporting && <ExportDialog ids={exporting} notify={notify} close={() => setExporting(null)} />}
      <header className="register-head">
        <div className="row">
          <h2>Testes</h2>
          {views}
          <div className="spacer" />
          <Menu label="Criar teste" icon={<Plus size={14} aria-hidden />}>
            <MenuItem icon={<ListPlus size={14} aria-hidden />} onClick={build}>
              Montar passos
            </MenuItem>
            <MenuItem icon={<CircleDot size={14} aria-hidden />} onClick={goToBrowser}>
              Gravar no navegador
            </MenuItem>
            <MenuItem icon={<Bot size={14} aria-hidden />} onClick={goToAgent}>
              Pedir ao agente
            </MenuItem>
            <MenuItem icon={<FileJson size={14} aria-hidden />} onClick={readContract}>
              Do contrato de uma API
            </MenuItem>
          </Menu>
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
          <button className="icon" aria-label="Exportar automação" title="Exportar o código dos testes listados" disabled={listed.length === 0} onClick={() => setExporting(listed.map(({ id }) => id))}>
            <FileCode size={16} />
          </button>
          <RunOptions settings={settings} save={save} features={features} tags={tags} apps={all.some(isApp)} notify={notify} />
          <button
            className={test ? undefined : 'primary'}
            title="Executa os testes listados"
            disabled={busy || listed.length === 0}
            onClick={() => run(listed)}
          >
            <Play size={14} aria-hidden /> Executar{' '}
            {listed.length === tests.length ? 'todos' : listed.length === 1 ? '1 teste' : `${listed.length} testes`}
          </button>
        </div>
        <RunBand environments={settings.environments} environment={runsAt.environment} network={networkIn(settings.testBrowser, runsAt.network)} running={lastRun.current !== null} />
        {batch && (
          <div className="row batch">
            <span>
              {batch.done} de {batch.total} concluídos
            </span>
            {batch.failed > 0 && <span className="error-text">{batch.failed === 1 ? '1 falhou' : `${batch.failed} falharam`}</span>}
            {repeating > 0 && <span>{repeating} repetindo</span>}
            <progress aria-label="Andamento da execução em grupo" max={batch.total} value={batch.done} />
            <button onClick={() => void sentinel.stopTests()}>
              <Square size={13} aria-hidden /> Interromper todos
            </button>
          </div>
        )}
        {!batch && groupResult && (
          <div className="row group-result" role="status" aria-label="Resultado da execução em grupo">
            <StatusIcon tone={batchTone(groupResult)} />
            <span title={describeBatch(groupResult)}>{describeBatch(groupResult)}</span>
            {groupResult.failed.length > 0 && (
              <button
                onClick={() => {
                  showAll()
                  setOnly({ ids: groupResult.failedIds ?? [], label: 'Falhas da última execução em grupo' })
                }}
              >
                Ver o que falhou
              </button>
            )}
            {groupResult.retriedIds && (
              <button
                onClick={() => {
                  showAll()
                  setOnly({ ids: groupResult.retriedIds ?? [], label: 'Passaram na repetição' })
                }}
              >
                Ver o que repetiu
              </button>
            )}
            <button className="icon" aria-label="Fechar o resultado" title="Fechar" onClick={() => setGroupResult(null)}>
              <X size={15} />
            </button>
          </div>
        )}
        <div className="row refine">
          <label className="search">
            <Search size={14} aria-hidden />
            <input
              type="search"
              {...tip('Buscar', 'buscar')}
              aria-label="Buscar testes"
              placeholder="Buscar nome, número ou etiqueta"
              value={search}
              onChange={({ target }) => setSearch(target.value)}
            />
          </label>
        {chosen.length > 0 ? (
          <div className="row wrap marked" role="group" aria-label="Testes selecionados">
            <strong>{chosen.length === 1 ? '1 selecionado' : `${chosen.length} selecionados`}</strong>
            {asking === 'pasta' ? (
              <FolderForm
                folders={folders}
                initial=""
                cancel={() => setAsking(null)}
                save={(folder) => void sentinel.moveTests(chosen, folder).then(finish).catch(fail)}
              />
            ) : asking === 'etiqueta' ? (
              <form
                className="row wrap tagging"
                onSubmit={(event) => {
                  event.preventDefault()
                  void sentinel.addTags(chosen, [newTags]).then(finish).catch(fail)
                }}
              >
                <input
                  autoFocus
                  required
                  aria-label="Etiquetas"
                  placeholder="fumaça, regressão"
                  value={newTags}
                  onChange={({ target }) => setNewTags(target.value)}
                />
                <button className="primary">Acrescentar etiquetas</button>
                <button type="button" onClick={() => setAsking(null)}>
                  Cancelar
                </button>
              </form>
            ) : (
              <>
                {chosen.length < ids.length && (
                  <button className="link" onClick={markAll}>
                    Marcar os {ids.length}
                  </button>
                )}
                <button className="link" onClick={clear}>
                  Limpar
                </button>
                <button {...tip('Executar os marcados', 'executar')} disabled={busy} onClick={() => void run(marked)}>
                  <Play size={14} aria-hidden /> Executar
                </button>
                <button onClick={() => setAsking('pasta')}>
                  <FolderInput size={14} aria-hidden /> Mover
                </button>
                <button onClick={() => setAsking('etiqueta')}>
                  <Tag size={14} aria-hidden /> Etiquetar
                </button>
                <button
                  title="Escolher a linguagem e a ferramenta"
                  onClick={() => setExporting(chosen)}
                >
                  <Download size={14} aria-hidden /> Exportar
                </button>
                <button className="danger" disabled={busy} onClick={() => void removeChosen().catch(fail)}>
                  <Trash2 size={14} aria-hidden /> Excluir
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            {only && (
              <button className="run-filter" aria-label="Mostrar todos os testes" onClick={() => setOnly(null)}>
                <span>{only.label}</span> <X size={13} aria-hidden />
              </button>
            )}
            <Chips
              label="Resultado"
              options={[
                { id: '' as Result | '', label: 'Todos', count: countOf('') },
                ...(Object.keys(RESULTS) as Result[]).map((id) => ({ id, label: RESULTS[id], count: countOf(id) })),
              ]}
              value={result}
              change={(next) => {
                setOnly(null)
                setResult(next)
              }}
            />
            {broken.length > 0 && (
              <button disabled={busy} onClick={() => run(broken)}>
                <RotateCcw size={14} aria-hidden /> Repetir {broken.length === 1 ? 'a falha' : `as ${broken.length} falhas`}
              </button>
            )}
            <div className="row selects">
              {features.length > 1 && (
                <select aria-label="Funcionalidade" value={chosenFeature} onChange={({ target }) => setFeature(target.value)}>
                  <option value="">Toda funcionalidade</option>
                  {features.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              )}
              {tags.length > 0 && (
                <select aria-label="Etiqueta" value={chosenTag} onChange={({ target }) => setTag(target.value)}>
                  <option value="">Toda etiqueta</option>
                  {tags.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              )}
              <select
                aria-label="Agrupar por"
                value={grouping}
                onChange={({ target }) => {
                  setGrouping(target.value as Grouping)
                  localStorage.setItem(GROUPING_KEY, target.value)
                }}
              >
                <option value="pasta">Por pasta</option>
                <option value="funcionalidade">Por funcionalidade</option>
              </select>
            </div>
          </>
        )}
        </div>
        <DamagedFiles project={project} notify={notify} />
      </header>
      <div className={`register-body${test ? ' open' : ''}${draft ? ' reporting' : ''}`}>
        <div className="register-list scroll">
          {!test && listed.length > 0 && (
            <div className="columns test-row" aria-hidden>
              <span />
              <span>Teste</span>
              <span className="extra">Funcionalidade</span>
              <span>Resultado</span>
              <span>Histórico</span>
              <span className="extra">Bugs</span>
              <span>Quando</span>
            </div>
          )}
          {listed.length === 0 && (
            <div className="empty">
              <p>Nenhum teste com estes filtros.</p>
              <button onClick={showAll}>Mostrar todos</button>
            </div>
          )}
          <ul className="bug-list rows">
            {sections.flatMap(({ name, items }) => {
              /** Só tem subpastas. */
              const parent = grouped && items.length === 0
              const within = parent ? listed.filter((item) => inFolder(item, name)) : items
              const members = within.map(({ id }) => id).filter((id) => !parent || ids.includes(id))
              const label = name || 'Sem pasta'
              return [
                grouped && (
                  <li key={`g ${name}`} className="folder">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar o grupo ${label}`}
                      checked={members.length > 0 && members.every((id) => chosen.includes(id))}
                      disabled={(!parent && isClosed(name)) || members.length === 0}
                      onChange={() => toggleAll(members)}
                    />
                    <button className="folder-name" aria-expanded={parent ? undefined : !isClosed(name)} disabled={parent} onClick={() => toggleGroup(name)}>
                      {!parent && <ChevronRight size={14} aria-hidden />}
                      {grouping === 'pasta' && <Folder size={14} aria-hidden />}
                      <span>{label}</span>
                      <small>{within.length}</small>
                    </button>
                    <button
                      className="run-group"
                      aria-label={grouping === 'pasta' && name ? `Executar a pasta ${name}` : `Executar ${label}`}
                      title={grouping === 'pasta' && name ? 'Executa a pasta e as que estão dentro dela' : undefined}
                      disabled={busy}
                      onClick={() => void run(grouping === 'pasta' && name ? listed.filter((item) => inFolder(item, name)) : items)}
                    >
                      <Play size={12} aria-hidden /> Executar
                    </button>
                  </li>
                ),
                ...(isClosed(name) ? [] : items).map((item) => {
                  const running = progress.find(({ testId }) => testId === item.id)
                  const state = resultOf(item, past(item.id))
                  const found = bugsOf(item.id).length
                  const foundText = found === 1 ? '1 bug' : `${found} bugs`
                  return (
                    <li key={item.id} className="test-row">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar o teste ${item.id}`}
                        checked={chosen.includes(item.id)}
                        onChange={() => {}}
                        onClick={(event) => toggle(item.id, event)}
                      />
                      <button
                        data-row={item.id}
                        aria-current={item.id === test?.id ? 'true' : undefined}
                        onClick={() => void open(item.id)}
                      >
                        <div className="what">
                          <strong className="title" title={item.name}>{item.name}</strong>
                          <small>
                            {coded(item.id)}nº {item.id}
                            {isApp(item) && (
                              <span className="on-app">
                                , <Smartphone size={12} aria-hidden /> aplicativo
                              </span>
                            )}
                            {item.lastRun && <span className="narrow">, {ago(item.lastRun.startedAt)}</span>}
                            {found > 0 && <b className="narrow few new">, {foundText}</b>}
                            {(item.tags?.length ?? 0) > 0 && <span className="wide">, {item.tags!.join(', ')}</span>}
                          </small>
                        </div>
                        <small className="wide extra">{item.feature}</small>
                        <Badge tone={running ? 'andamento' : TONE[state]}>
                          {running ? (
                            running.attempt > 1 ? `Tentativa ${running.attempt} de ${running.attempts}` : 'Executando'
                          ) : item.lastRun && passedOnRetry(item.lastRun) ? (
                            <>
                              Passou na {item.lastRun.attempts}ª<span className="sr-only"> tentativa</span>
                            </>
                          ) : item.lastRun && isUnstable(past(item.id)) ? (
                            `${item.lastRun.ok ? 'Passou' : 'Falhou'}, instável`
                          ) : (
                            RESULTS[state]
                          )}
                        </Badge>
                        <Spark past={past(item.id)} />
                        <small className="wide extra">{found > 0 && <b className="new">{foundText}</b>}</small>
                        <small className="wide">{item.lastRun ? ago(item.lastRun.startedAt) : ''}</small>
                      </button>
                    </li>
                  )
                }),
              ]
            })}
          </ul>
        </div>
        {test && (
          <TestDetail
            key={test.id}
            test={test}
            methods={methods}
            edit={() => void canLeave().then((yes) => yes && setBuilding(editTest(test)))}
            debug={() => void canLeave().then((yes) => yes && setBuilding({ ...editTest(test), debug: true }))}
            history={history[test.id] ?? []}
            project={project}
            versions={versions}
            openVersions={openVersions}
            progress={progress}
            settings={settings}
            save={save}
            folders={folders}
            screenRevision={screenRevision}
            watch={watch}
            keys={!marked.length}
            close={() => void closeDetail()}
            notify={notify}
            reload={load}
            bugs={bugsOf(test.id)}
            reporting={draft !== null}
            report={(first) => sentinel.reportTest(test.id, first).then(setDraft).catch(fail)}
            reportProblem={(index) => void sentinel.reportProblem(test.id, index).then(setDraft).catch(fail)}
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
            openBug={openBug}
            onSaved={(text) => {
              setDraft(null)
              notify({ kind: 'ok', text })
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
    </div>
  )
}
/** Da mais antiga para a mais nova. */
function Spark({ past }: { past: PastRun[] }) {
  return (
    <i className="spark" title={past.length ? `Últimas ${past.length} execuções` : undefined} aria-hidden>
      {past.toReversed().map((run) => (
        <b key={run.startedAt} className={passedOnRetry(run) ? 'aviso' : run.ok ? 'ok' : 'erro'} />
      ))}
    </i>
  )
}
