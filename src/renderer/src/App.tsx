import {
  BookOpen,
  Bot,
  Bug as BugIcon,
  ChartColumn,
  ClipboardCheck,
  ClipboardPen,
  Globe,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings as SettingsIcon,
  Smartphone,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type TestDraft, DEFAULT_SETTINGS, type Draft, type Settings } from '../../shared/types'
import type { ElementMeasures } from '../../shared/element-style'
import type { BatchResult } from '../../shared/schedule'
import type { NoticeTarget } from '../../shared/notices'
import { START_PAGES } from '../../shared/preferences'
import { DEFAULT_THEME } from '../../shared/themes'
import { FIXED_KEYS, keysOf, shortcutKeys, showKeys, type Place } from '../../shared/shortcuts'
import { isMac, messageOf, sentinel, useEvent } from './bridge'
import { BrowserPage } from './BrowserPage'
import { withElements, type PickedElement } from '../../shared/screens'
import type { TestCase } from '../../shared/steps'
import { NO_ANDROID } from '../../shared/android'
import { AgentGrid } from './AgentGrid'
import { AgentPanel } from './AgentPanel'
import { AgentPhone } from './AgentPhone'
import { AppPage } from './AppPage'
import { BugsPage, type Retest } from './BugsPage'
import { CoveragePage } from './CoveragePage'
import { IdeBar } from './IdeBar'
import { KnowledgePage } from './KnowledgePage'
import { ProjectBlock } from './ProjectBlock'
import { announceOpen, ProjectPage } from './ProjectPage'
import { ManualPage } from './ManualPage'
import { ObservabilityPage } from './ObservabilityPage'
import { OpenBrowserBar } from './OpenBrowser'
import { SettingsPage, type SettingsSection } from './SettingsPage'
import { insert, insertElement, isDirty, type Building } from './building'
import { SearchPanel, type Destination } from './SearchPanel'
import { Shortcuts, tipOf, useKeydown } from './shortcuts'
import { ShortcutsPanel } from './ShortcutsPanel'
import { SiteBar } from './SiteBar'
import { TestsPage, type TestsPlace } from './TestsPage'
import { pausePreview, setTheme } from './theme'
import { setMaskFields } from '../../shared/mask-fields'
import { canClose, canLeave, setPending, setUnsaved } from './unsaved'
import { VersionsPage } from './VersionsPage'
import { UpdateBar } from './UpdateBar'
import { WatchBar } from './WatchBar'
import { ConfirmHost, isAsking } from './ui/Dialog'
import { Toast } from './ui/Toast'

export type Page =
  'navegador' | 'aplicativo' | 'agente' | 'testes' | 'manual' | 'bugs' | 'observabilidade' | 'cobertura' | 'conhecimento' | 'configuracoes' | 'projeto' | 'versoes'

const GROUPS = [
  {
    title: 'Testar',
    pages: [
      { id: 'navegador', label: 'Navegador', Icon: Globe },
      { id: 'aplicativo', label: 'Aplicativo', Icon: Smartphone },
      { id: 'agente', label: 'Agente', Icon: Bot },
      { id: 'testes', label: 'Testes', Icon: ListChecks },
      { id: 'manual', label: 'Testes manuais', Icon: ClipboardPen },
      { id: 'bugs', label: 'Bugs', Icon: BugIcon },
    ],
  },
  {
    title: 'Acompanhar',
    pages: [
      { id: 'observabilidade', label: 'Observabilidade', Icon: ChartColumn },
      { id: 'cobertura', label: 'Cobertura', Icon: ClipboardCheck },
    ],
  },
  {
    title: 'Preparar',
    pages: [
      { id: 'conhecimento', label: 'Conhecimento', Icon: BookOpen },
      { id: 'configuracoes', label: 'Configurações', Icon: SettingsIcon },
    ],
  },
] as const

const isStart = (page: string): page is Page => page !== 'ultima' && START_PAGES.some((item) => item === page)
const firstPage = ({ startPage, lastPage }: Pick<Settings, 'startPage' | 'lastPage'>): Page =>
  startPage !== 'ultima' ? startPage : isStart(lastPage) ? lastPage : 'navegador'

export interface Notice {
  kind: 'ok' | 'erro'
  text: string
  /** O que resolve o aviso, a um clique. */
  action?: { label: string; run: () => void }
}

export function App() {
  const [page, setPage] = useState<Page>('navegador')
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  useMemo(() => setMaskFields(settings.maskFields), [settings.maskFields])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [openBug, setOpenBug] = useState<number | null>(null)
  /** Execução de agente cujos bugs a pessoa pediu para ver. */
  const [bugRun, setBugRun] = useState<{ id: string; name: string } | null>(null)
  const [openTest, setOpenTest] = useState<number | null>(null)
  const [showDoubts, setShowDoubts] = useState(false)
  const [retest, setRetest] = useState<Retest | null>(null)
  const unseenBugs = useEvent('unseenBugs', 0)
  const apiCapture = useEvent('apiCapture', null)
  const valueChange = useEvent('valueChange', null)
  const [measures, setMeasures] = useState<ElementMeasures | null>(null)
  /** Relato da falha de um teste, na página Testes. */
  const [failureDraft, setFailureDraft] = useState<Draft | null>(null)
  useEffect(() => () => void (failureDraft && sentinel.discardDraft(failureDraft.id)), [failureDraft?.id])
  const [testDraft, setTestDraft] = useState<TestDraft | null>(null)
  const [agentGoal, setAgentGoal] = useState<{ text: string; app?: string } | null>(null)
  const [appDraft, setAppDraft] = useState<Draft | null>(null)
  const update = useEvent('update')
  /** Onde as Configurações abrem. Cada pedido recomeça a página, mesmo com ela já aberta. */
  const [settingsAt, setSettingsAt] = useState<{ section: SettingsSection; id: string; round: number }>({ section: 'ia', id: '', round: 0 })
  const openSettings = (section: SettingsSection, id = '') => {
    setSettingsAt(({ round }) => ({ section, id, round: round + 1 }))
    setPage('configuracoes')
  }
  useEffect(() => {
    if (page !== 'configuracoes') setSettingsAt((at) => ({ ...at, section: 'ia', id: '' }))
  }, [page])
  // Só as páginas que podem abrir primeiro. Quem fecha em Configurações volta à página de antes.
  useEffect(() => void (ready && isStart(page) && sentinel.setSettings({ lastPage: page }).catch(() => {})), [page, ready])
  const project = useEvent('project', null)
  const versions = useEvent('versions', null)
  const [projectMenu, setProjectMenu] = useState(false)
  /** Versão que a pessoa deixou para depois, até fechar o aplicativo. */
  const [postponed, setPostponed] = useState<string | null>(null)
  /** A página voltou ao navegador para mostrar um teste. */
  const [watching, setWatching] = useState(false)
  const agents = useEvent('agents', [])
  const testProgress = useEvent('testProgress', [])
  const batch = useEvent('batch', null)
  /** Resultado da última execução em grupo pedida aqui, até a pessoa fechar ou rodar outra. */
  const [groupResult, setGroupResult] = useState<BatchResult | null>(null)
  const recording = useEvent('recording', null)
  const manual = useEvent('manual', null)
  /** Roteiro procurado ou trabalho que acabou de ser concluído. */
  const [manualAt, setManualAt] = useState<{ kind: 'roteiro' | 'feito'; id: number } | null>(null)
  useEffect(() => void (page !== 'manual' && setManualAt(null)), [page])
  const android = useEvent('android', NO_ANDROID)
  const site = useEvent('page')
  /** Teste aberto no construtor, que espera enquanto a pessoa grava ou pega um elemento no site. */
  const [building, setBuilding] = useState<Building | null>(null)
  const [testsPlace, setTestsPlace] = useState<TestsPlace>({ tab: 'testes', screen: null, element: null })
  /** O que a pessoa foi fazer no site a pedido da página Testes. */
  const [visit, setVisit] = useState<{ title: string; use: ((picked: PickedElement) => Promise<void>) | null } | null>(null)
  const siteRecording = recording?.where === 'site' ? recording : null
  const appRecording = recording?.where === 'aplicativo' ? recording : null
  const [previews, setPreviews] = useState<Record<number, string>>({})
  const [chosenAgent, setChosenAgent] = useState<number | null>(null)
  /** O que o agente em preparo vai testar. Null fora do formulário. */
  const [agentTarget, setAgentTarget] = useState<'site' | 'aplicativo' | null>(null)
  const agent = agents.find(({ id }) => id === chosenAgent) ?? agents.at(-1) ?? null
  const running = agents.filter((item) => item.running)
  /** Todos os agentes lado a lado. Liga sozinho quando um segundo começa. */
  const [allAgents, setAllAgents] = useState(false)
  const several = running.length > 1
  useEffect(() => void (several && setAllAgents(true)), [several])
  const showAll = allAgents && agents.length > 1
  const debugging = useEvent('debug', false)
  const embeddedInUse =
    debugging || running.some(({ browser }) => browser === 'embutido') || (testProgress.length > 0 && settings.testBrowser === 'embutido')

  const testing = testProgress.length > 0 || batch !== null
  const began = useRef(false)
  const asked = useRef(0)
  useEffect(() => {
    if (testing) began.current = true
    else if (watching && began.current) {
      setWatching(false)
      // Quem foi para outra página enquanto o teste rodava continua nela.
      setPage((now) => (now === 'navegador' ? 'testes' : now))
    }
    if (!testing) began.current = false
  }, [testing, watching])

  useEffect(() => setUnsaved(building && isDirty(building) ? 'o teste' : null), [building])

  const fail = (error: unknown) => setNotice({ kind: 'erro', text: messageOf(error) })
  /** Sai do que está aberto, depois de perguntar pelo que não foi salvo. */
  const leave = () =>
    canLeave().then((yes) => {
      if (!yes) return false
      setBuilding(null)
      setVisit(null)
      if (recording?.insert) void sentinel.discardRecording().catch(fail)
      return true
    })
  const go = (next: Page, section?: SettingsSection) => {
    // Montar um teste inclui ir ao site e voltar: isso não é sair dele.
    if (building && (next === 'testes' || next === 'navegador')) return setPage(next)
    void leave().then((yes) => yes && (section ? openSettings(section) : setPage(next)))
  }
  const recordHere = () => {
    setPage('navegador')
    setVisit(null)
    if (site?.url && building) void sentinel.startRecording({ empty: building.items.length === 0 }).catch(fail)
  }
  const pick = async (title: string, use: (picked: PickedElement) => Promise<void>) => {
    setPage('navegador')
    setVisit({ title, use })
    if (!site?.url) return
    try {
      const picked = await sentinel.pickElement()
      if (!picked) return
      await use(picked)
      setVisit(null)
      setPage('testes')
    } catch (error) {
      fail(error)
    }
  }
  /** Guarda o elemento na tela dele e o põe no teste aberto, depois do passo aberto ou de `after`. */
  const usePicked = async (picked: PickedElement, after: number | null = null) => {
    const { screen, names } = withElements(await sentinel.listScreens(), picked.url, picked.screen, [picked.element])
    const saved = await sentinel.saveScreen(screen)
    const element = saved.find(({ name }) => name === screen.name)?.elements.find(({ name }) => name === names[0])
    if (element) setBuilding((now) => now && insertElement({ ...now, open: now.open ?? after }, element))
  }
  const pickForTest = () => void pick('Pegar elemento para o teste', usePicked)
  /** Na depuração, a página já está ao lado do teste. */
  const pickHere = (after: number | null) =>
    void sentinel
      .pickElement()
      .then((picked) => picked && usePicked(picked, after))
      .catch(fail)
  const showOnSite = (title: string, selectors: string[]) => {
    setPage('navegador')
    setVisit({ title, use: null })
    void sentinel.showElement(selectors).catch(fail)
  }

  const reload = () =>
    sentinel
      .getSettings()
      .then(setSettings)
      .catch((error) => setNotice({ kind: 'erro', text: messageOf(error) }))

  /** Testes que um aviso pediu para mostrar, e se ele pediu a conversa com um agente. */
  const [showOnly, setShowOnly] = useState<number[] | null>(null)
  const [calledAgent, setCalledAgent] = useState(false)
  const openNotice = useRef<(target: NoticeTarget) => Promise<void>>(async () => {})
  openNotice.current = async ({ place, project: from }) => {
    // Na aba Navegador, o site cobriria a pergunta.
    if (building && page === 'navegador') setPage('testes')
    if (!(await leave())) return
    if (place.to === 'gastos') return openSettings('modelos')
    const here = (from?.id ?? null) === (project?.id ?? null)
    if (!here) setNotice({ kind: 'ok', text: from ? `Este aviso era do projeto ${from.name}.` : 'Este aviso era dos testes deste computador.' })
    if (place.to === 'agente') {
      if (place.agent !== null) setChosenAgent(place.agent)
      setAllAgents(place.agent === null)
      setCalledAgent(true)
      return setPage('agente')
    }
    setOpenTest(null)
    setTestsPlace({ tab: 'testes', screen: null, element: null })
    if (here) setGroupResult(place.result)
    setShowOnly(here ? (place.result?.failedIds ?? []) : [])
    setPage('testes')
    if (here && place.error) setNotice({ kind: 'erro', text: place.error })
  }

  // Ambientes, dados e suítes vêm do projeto aberto. O teste aberto era do anterior.
  const projectId = project?.id ?? null
  useEffect(() => void (ready && reload()), [project])
  useEffect(() => {
    setOpenTest(null)
    setFailureDraft(null)
    setBuilding(null)
    setVisit(null)
    setGroupResult(null)
    setPage((now) => (now === 'versoes' ? 'testes' : now))
    setTestsPlace({ tab: 'testes', screen: null, element: null })
  }, [projectId])
  const changeProject = (work: () => Promise<unknown>) =>
    void canLeave().then((yes) => {
      if (!yes) return
      if (recording?.insert) void sentinel.discardRecording().catch(fail)
      void work().catch(fail)
    })

  useEffect(() => {
    // A página escolhida entra antes de qualquer outra aparecer.
    void sentinel
      .getSettings()
      .then((loaded) => {
        setSettings(loaded)
        setPage(firstPage(loaded))
      })
      .catch(fail)
      .finally(() => setReady(true))
    // O site também aparece na página Agente, onde o painel do lado é outro.
    const toBrowser = () => setPage((now) => (now === 'agente' ? 'navegador' : now))
    const stops = [
      sentinel.on('draft', (next) => {
        setDraft(next)
        setMeasures(null)
        toBrowser()
      }),
      sentinel.on('apiCapture', (capture) => {
        // Uma chamada nova da página atualiza o painel, mas não muda de tela.
        if (!capture || capture.asked === asked.current) return
        asked.current = capture.asked
        setMeasures(null)
        toBrowser()
      }),
      sentinel.on('valueChange', (value) => {
        if (!value) return
        setMeasures(null)
        toBrowser()
      }),
      sentinel.on('measures', (next) => {
        setMeasures(next)
        toBrowser()
      }),
      sentinel.on('testDraft', (next) => {
        setTestDraft(next)
        setMeasures(null)
        toBrowser()
      }),
      sentinel.on('agentGoal', (text) => {
        setAgentGoal({ text })
        setPage('agente')
      }),
      sentinel.on('notice', ({ ok, text }) => setNotice({ kind: ok ? 'ok' : 'erro', text })),
      sentinel.on('openNotice', (target) => void openNotice.current(target)),
      sentinel.on('closing', () => void canClose().then((yes) => (yes ? sentinel.closeWindow() : undefined))),
      sentinel.on('scheduled', ({ ok, text }) => setNotice({ kind: ok ? 'ok' : 'erro', text })),
      sentinel.on('preview', ({ agentId, dataUrl }) => setPreviews((all) => ({ ...all, [agentId]: dataUrl }))),
    ]
    return () => stops.forEach((stop) => stop())
  }, [])

  // Com um relato ou um teste aberto no painel, o menu do elemento não o troca por outro.
  const editing = draft !== null || testDraft !== null
  useEffect(() => void sentinel.setReporting(editing), [editing])
  useEffect(() => setPending(draft || appDraft || failureDraft ? 'o bug' : testDraft ? 'o teste' : null), [draft, appDraft, failureDraft, testDraft])

  useEffect(() => {
    if (notice?.kind !== 'ok') return
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  // Um erro já visto não acompanha a pessoa a outra página nem a uma nova execução. O que chegou junto com a troca fica.
  const seenNotice = useRef<Notice | null>(null)
  const forget = () => setNotice((now) => (now?.kind === 'erro' && now === seenNotice.current ? null : now))
  useEffect(forget, [page])
  const runningGroup = batch !== null
  // Uma execução nova, também a agendada, torna antigo o resultado anterior.
  useEffect(() => void (runningGroup && setGroupResult(null)), [runningGroup])
  // O fim da execução traz o resultado dela: só o começo apaga o anterior.
  useEffect(() => void (runningGroup && forget()), [runningGroup])
  useEffect(() => void (seenNotice.current = notice), [notice])

  const keys = useMemo(() => shortcutKeys(settings.shortcuts), [settings.shortcuts])
  /** Painel de atalhos aberto. `site` devolve o teclado ao site, que estava com ele. */
  const [help, setHelp] = useState<{ site: boolean } | null>(null)
  const askHelp = (site: boolean) => {
    if (ready && !help && !searching && !isAsking()) setHelp({ site })
  }
  const latestHelp = useRef(askHelp)
  latestHelp.current = askHelp
  useEffect(() => sentinel.on('help', () => latestHelp.current(true)), [])
  const [searching, setSearching] = useState(false)
  const openFound = async (to: Destination) => {
    if (to.to === 'pagina') return go(to.page as Page)
    // Na aba Navegador, o site cobriria a pergunta.
    if (building && page === 'navegador') setPage('testes')
    if (!(await leave())) return
    if (to.to === 'configuracao') return openSettings(to.section, to.id)
    if (to.to === 'teste') {
      setTestsPlace({ tab: 'testes', screen: null, element: null })
      setOpenTest(to.id)
      return setPage('testes')
    }
    if (to.to === 'tela') {
      setTestsPlace({ tab: 'telas', screen: to.id, element: null })
      return setPage('testes')
    }
    if (to.to === 'roteiro') {
      setManualAt({ kind: 'roteiro', id: to.id })
      return setPage('manual')
    }
    setBugRun(null)
    setOpenBug(to.id)
    setPage('bugs')
  }
  /** Leva o foco à busca da página, quando ela tem uma. */
  const find = () => {
    const field = [...document.querySelectorAll<HTMLInputElement>('main input[type="search"]')].find((item) => item.checkVisibility())
    field?.focus()
    field?.select()
    return Boolean(field)
  }
  const visitPage = (next: Page) => {
    if (next !== page) go(next)
    return true
  }
  useKeydown((event) => {
    const pressed = keysOf(event)
    if (event.defaultPrevented || !ready || !pressed) return
    // O "?" digitado em um campo ou na tela do celular é texto.
    const writing = (event.target as Element).matches?.('input:not([type=checkbox], [type=radio]), textarea, select, [contenteditable], [role=application]')
    if (pressed === FIXED_KEYS.ajuda || (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey && !writing)) {
      event.preventDefault()
      return askHelp(false)
    }
    if (event.repeat || document.querySelector('dialog[open]')) return
    const done =
      pressed === keys['buscar-tudo'] ? (setSearching(true), true)
      : pressed === keys.buscar ? find()
      : pressed === keys.configuracoes ? visitPage('configuracoes')
      : pressed === keys.barra ? (void save({ compactSidebar: !settings.compactSidebar }), true)
      : pressed === keys.navegador ? visitPage('navegador')
      : pressed === keys.aplicativo ? visitPage('aplicativo')
      : pressed === keys.agente ? visitPage('agente')
      : pressed === keys.testes ? visitPage('testes')
      : pressed === keys.bugs ? visitPage('bugs')
      : false
    if (done) event.preventDefault()
  })
  const helpPlace: Place = page === 'testes' ? (building ? 'montar' : 'lista') : page === 'bugs' ? 'lista' : page === 'agente' ? 'agente' : 'geral'

  const save = (patch: Partial<Settings>) =>
    sentinel
      .setSettings(patch)
      .then(setSettings)
      .catch((error) => setNotice({ kind: 'erro', text: messageOf(error) }))

  useLayoutEffect(() => {
    if (ready) setTheme(settings)
  }, [ready, settings.theme, settings.themes])
  useLayoutEffect(() => {
    document.documentElement.dataset['density'] = settings.density
  }, [settings.density])
  // Saída para um CSS que esconda a própria tela de temas.
  useEffect(() => {
    const reset = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.altKey || event.code !== 'Digit0') return
      event.preventDefault()
      pausePreview()
      void save({ theme: DEFAULT_THEME })
    }
    window.addEventListener('keydown', reset)
    return () => window.removeEventListener('keydown', reset)
  }, [])

  /** Fica aqui, e não na página: a pessoa pode sair dela enquanto o teste roda. */
  const runRetest = async (bugId: number, testId: number) => {
    setRetest({ bugId, testId, run: null })
    try {
      const { lastRun } = await sentinel.runTest(testId)
      setRetest(lastRun && { bugId, testId, run: lastRun })
      if (lastRun) setNotice({ kind: 'ok', text: `Reteste do bug ${bugId} terminou: o teste ${lastRun.ok ? 'passou' : 'falhou'}.` })
    } catch (error) {
      setRetest(null)
      setNotice({ kind: 'erro', text: messageOf(error) })
    }
  }

  // O marcador desliza até a página escolhida.
  const nav = useRef<HTMLElement>(null)
  const [marker, setMarker] = useState<number | null>(null)
  useLayoutEffect(() => {
    const place = () => setMarker(nav.current?.querySelector<HTMLElement>('.nav[aria-current=page]')?.offsetTop ?? null)
    place()
    // O bloco do projeto muda de altura sozinho, como quando as versões acabam de carregar.
    const block = nav.current?.querySelector('.project')
    if (!block) return
    const observer = new ResizeObserver(place)
    observer.observe(block)
    return () => observer.disconnect()
  }, [page, ready, settings.compactSidebar])

  const openRecorded = (test: TestCase) => {
    setOpenTest(test.id)
    setPage('testes')
    setNotice({ kind: 'ok', text: `Teste ${test.id} salvo. Execute para conferir.` })
  }

  if (!ready) return null
  const compact = settings.compactSidebar
  return (
    <Shortcuts value={keys}>
    <div className={compact ? 'app compact' : 'app'}>
      <nav className="sidebar" ref={nav}>
        <div className="brand">
          <ShieldCheck size={20} strokeWidth={1.75} aria-hidden /> <span>SentinelQA</span>
        </div>
        <ProjectBlock
          project={project}
          recent={settings.projects}
          compact={compact}
          current={page === 'projeto'}
          versions={versions}
          atVersions={page === 'versoes'}
          openVersions={() => go('versoes')}
          open={projectMenu}
          setOpen={(open) => {
            // Recolhida, a barra não tem espaço para a lista.
            if (compact) void save({ compactSidebar: false }).then(() => setProjectMenu(true))
            else setProjectMenu(open)
          }}
          create={() => go('projeto')}
          change={(dir) =>
            changeProject(async () => {
              if (!(await sentinel.openProject(dir))) return
              setPage('testes')
              await announceOpen(setNotice, 'Projeto aberto.')
            })
          }
          reveal={() => void sentinel.revealProject().catch(fail)}
          close={() =>
            changeProject(async () => {
              await sentinel.closeProject()
              setNotice({ kind: 'ok', text: 'Projeto fechado. Os testes voltam a ser os deste computador.' })
            })
          }
        />
        <button className="nav seek" {...tipOf(keys, 'Buscar em tudo', 'buscar-tudo')} aria-haspopup="dialog" onClick={() => setSearching(true)}>
          <Search size={17} strokeWidth={1.75} aria-hidden /> <span>Buscar</span>
          {keys['buscar-tudo'] && <kbd aria-hidden>{showKeys(keys['buscar-tudo'], isMac)}</kbd>}
        </button>
        {marker !== null && <i className="marker" style={{ transform: `translateY(${marker}px)` }} aria-hidden />}
        {GROUPS.map(({ title, pages }) => (
          <div key={title} className="nav-group" role="group" aria-label={title}>
            <small aria-hidden>{title}</small>
            {pages.map(({ id, label, Icon }) => (
              <button
                key={id}
                className="nav"
                {...(id in keys ? tipOf(keys, label, id as keyof typeof keys) : { title: compact ? label : undefined })}
                aria-current={page === id ? 'page' : undefined}
                aria-describedby={id === 'bugs' ? 'bugs-novos' : undefined}
                onClick={() => go(id)}
              >
                <Icon size={17} strokeWidth={1.75} aria-hidden /> <span>{label}</span>
                {id === 'navegador' && siteRecording && <i className="dot critica running" title="Gravando" />}
                {id === 'manual' && manual && <i className="dot critica running" title="Em andamento" />}
                {id === 'aplicativo' && appRecording && <i className="dot critica running" title="Gravando" />}
                {id === 'aplicativo' && android.map?.running && <i className="dot critica running" title="Mapeando as telas" />}
                {id === 'bugs' && unseenBugs > 0 && (
                  <small id="bugs-novos" className="count" aria-hidden title={unseenBugs === 1 ? '1 bug novo' : `${unseenBugs} bugs novos`}>
                    {unseenBugs}
                    <span className="sr-only">{unseenBugs === 1 ? ' novo' : ' novos'}</span>
                  </small>
                )}
                {id === 'agente' && running.length > 0 && (
                  <small className="running">
                    {running.some(({ waiting }) => waiting) ? 'espera você' : `${running.length} ativo${running.length > 1 ? 's' : ''}`}
                  </small>
                )}
                {id === 'testes' && testProgress.length > 0 && (
                  <small className="running">
                    {testProgress.length} ativo{testProgress.length > 1 && 's'}
                  </small>
                )}
              </button>
            ))}
          </div>
        ))}
        <div className="spacer" />
        <button
          className="nav fold"
          aria-label={compact ? 'Expandir a barra lateral' : 'Recolher a barra lateral'}
          {...tipOf(keys, compact ? 'Expandir' : 'Recolher', 'barra')}
          onClick={() => void save({ compactSidebar: !compact })}
        >
          {compact ? <PanelLeftOpen size={17} strokeWidth={1.75} /> : <PanelLeftClose size={17} strokeWidth={1.75} />} <span>Recolher</span>
        </button>
      </nav>
      <main>
        {update &&
          update.status !== 'nenhuma' &&
          (`${update.status} ${update.version}` !== postponed || update.status === 'baixando' || update.status === 'instalando') && (
            <UpdateBar update={update} later={() => setPostponed(`${update.status} ${update.version}`)} notes={() => openSettings('novidades')} notify={setNotice} />
          )}
        <IdeBar notify={setNotice} />
        <OpenBrowserBar notify={setNotice} />
        {watching && page === 'navegador' && <WatchBar progress={testProgress} batch={batch} back={() => setPage('testes')} />}
        {page === 'navegador' && !watching && !recording && (visit || building) && (
          <SiteBar
            title={visit?.title ?? `Montando ${building!.name ? `"${building!.name}"` : 'um teste novo'}`}
            ready={Boolean(site?.url)}
            picking={site?.inspecting ?? false}
            busy={embeddedInUse}
            record={building && !visit ? recordHere : null}
            pick={visit ? visit.use && (() => void pick(visit.title, visit.use!)) : pickForTest}
            stop={() => void sentinel.setInspecting(false).catch(fail)}
            back={() => {
              setVisit(null)
              if (site?.inspecting) void sentinel.setInspecting(false).catch(fail)
              setPage('testes')
            }}
            backLabel={building ? 'Voltar ao teste' : 'Voltar às telas'}
          />
        )}
        <BrowserPage
          visible={page === 'navegador' || page === 'agente'}
          automated={embeddedInUse}
          hidden={help !== null || searching}
          recording={siteRecording}
          manual={manual}
          onManualDone={(id) => {
            setManualAt({ kind: 'feito', id })
            setPage('manual')
          }}
          onRecorded={openRecorded}
          onTaken={(steps) => {
            setBuilding((now) => now && insert(now, steps))
            setPage('testes')
          }}
          cover={
            page === 'agente' && showAll && agentTarget !== 'aplicativo' ? (
              <AgentGrid
                agents={agents.slice(-10)}
                environments={settings.environments}
                environment={settings.environment}
                previews={previews}
                selected={agent!.id}
                select={(id) => {
                  setChosenAgent(id)
                  setAllAgents(false)
                }}
              />
            ) : page === 'agente' && (agentTarget ? agentTarget === 'aplicativo' : agent?.app) ? (
              <AgentPhone state={android} agent={agentTarget ? null : agent} notify={setNotice} />
            ) : page === 'agente' && agent && agent.browser !== 'embutido' && !agent.app ? (
              <AgentGrid agents={[agent]} environments={settings.environments} environment={settings.environment} previews={previews} selected={agent.id} select={setChosenAgent} />
            ) : null
          }
          side={
            page === 'agente' ? (
              <AgentPanel
                goal={agentGoal}
                android={android}
                aim={setAgentTarget}
                reload={reload}
                openSettings={() => openSettings('modelos')}
                openLimits={() => openSettings('agente')}
                goalTaken={() => setAgentGoal(null)}
                called={calledAgent}
                answered={() => setCalledAgent(false)}
                agents={agents}
                agent={agent}
                select={setChosenAgent}
                all={showAll}
                setAll={setAllAgents}
                settings={settings}
                notify={setNotice}
                openTest={(id) =>
                  void sentinel.listTests().then((list) => {
                    if (!list.some((test) => test.id === id))
                      return setNotice({ kind: 'erro', text: `O teste ${id} não está aqui. Ele foi excluído ou é de outro projeto.` })
                    setOpenTest(id)
                    setPage('testes')
                  }, fail)
                }
                openBugs={(run) => {
                  setBugRun(run)
                  setOpenBug(null)
                  setPage('bugs')
                }}
                openDoubts={() => {
                  setShowDoubts(true)
                  setPage('conhecimento')
                }}
              />
            ) : null
          }
          settings={settings}
          save={save}
          draft={draft}
          setDraft={setDraft}
          apiCapture={apiCapture}
          valueChange={valueChange}
          measures={measures}
          setMeasures={setMeasures}
          testDraft={testDraft}
          setTestDraft={setTestDraft}
          notify={setNotice}
        />
        {page === 'aplicativo' && (
          <AppPage
            state={android}
            recording={appRecording}
            onRecorded={openRecorded}
            draft={appDraft}
            setDraft={setAppDraft}
            settings={settings}
            save={save}
            notify={setNotice}
          />
        )}
        {page === 'testes' && (
          <TestsPage
            draft={failureDraft}
            setDraft={setFailureDraft}
            place={testsPlace}
            setPlace={setTestsPlace}
            building={building}
            setBuilding={setBuilding}
            recording={recording !== null}
            record={recordHere}
            pickForTest={pickForTest}
            pickHere={pickHere}
            site={site}
            android={android}
            pick={(title, use) => void pick(title, use)}
            show={showOnSite}
            selected={openTest}
            select={setOpenTest}
            progress={testProgress}
            batch={batch}
            groupResult={groupResult}
            setGroupResult={setGroupResult}
            showOnly={showOnly}
            shownOnly={() => setShowOnly(null)}
            project={project}
            versions={versions}
            openVersions={() => go('versoes')}
            settings={settings}
            save={save}
            notify={setNotice}
            goToAgent={() => setPage('agente')}
            goToBrowser={() => setPage('navegador')}
            watch={() => {
              setWatching(true)
              setPage('navegador')
            }}
            openBug={(id) => {
              setBugRun(null)
              setOpenBug(id)
              setPage('bugs')
            }}
          />
        )}
        {page === 'manual' && (
          <ManualPage
            key={manualAt ? `${manualAt.kind} ${manualAt.id}` : 'manual'}
            active={manual}
            opened={manualAt}
            goToBrowser={() => setPage('navegador')}
            openBug={(id) => {
              setBugRun(null)
              setOpenBug(id)
              setPage('bugs')
            }}
            notify={setNotice}
          />
        )}
        {page === 'conhecimento' && <KnowledgePage showDoubts={showDoubts} setShowDoubts={setShowDoubts} notify={setNotice} />}
        {page === 'bugs' && (
          <BugsPage
            goToBrowser={() => setPage('navegador')}
            retest={retest}
            runRetest={(bugId, testId) => void runRetest(bugId, testId)}
            endRetest={() => setRetest(null)}
            testing={testing}
            browserBusy={embeddedInUse || siteRecording !== null}
            openPage={(url, text) => {
              setPage('navegador')
              void sentinel.navigate(url).then(
                (opened) =>
                  setNotice(
                    opened ? { kind: 'ok', text } : { kind: 'erro', text: 'A página do bug não abriu. O motivo está abaixo do site.' },
                  ),
                (error) => setNotice({ kind: 'erro', text: messageOf(error) }),
              )
            }}
            run={bugRun}
            showRun={setBugRun}
            openTest={(id) => {
              setOpenTest(id)
              setPage('testes')
            }}
            configure={() => openSettings('bugs')}
            openApp={(id) => {
              setPage('aplicativo')
              void sentinel.androidReopen(id).then(
                (text) => setNotice({ kind: 'ok', text }),
                (error) => setNotice({ kind: 'erro', text: messageOf(error) }),
              )
            }}
            createTest={(text, app) => {
              setAgentGoal({ text, ...(app && { app }) })
              setPage('agente')
            }}
            selected={openBug}
            select={setOpenBug}
            settings={settings}
            save={save}
            notify={setNotice}
          />
        )}
        {page === 'observabilidade' && (
          <ObservabilityPage
            activity={running.length + testProgress.length}
            goals={settings.goals}
            notify={setNotice}
            openTest={(id) => {
              setOpenTest(id)
              setPage('testes')
            }}
          />
        )}
        {page === 'cobertura' && (
          <CoveragePage
            notify={setNotice}
            openTest={(id) => {
              setOpenTest(id)
              setPage('testes')
            }}
            askAgent={(text) => {
              setAgentGoal({ text })
              setPage('agente')
            }}
            goToKnowledge={() => {
              setShowDoubts(false)
              setPage('conhecimento')
            }}
          />
        )}
        {page === 'projeto' && <ProjectPage notify={setNotice} opened={() => setPage('testes')} close={() => setPage('testes')} />}
        {page === 'versoes' && project && (
          <VersionsPage
            key={project.id}
            view={versions}
            notify={setNotice}
            openTest={(id) => {
              setOpenTest(id)
              setPage('testes')
            }}
          />
        )}
        {page === 'configuracoes' && (
          <SettingsPage
            key={settingsAt.round}
            start={settingsAt.section}
            startAt={settingsAt.id}
            openData={() => {
              setTestsPlace({ ...testsPlace, tab: 'dados' })
              setPage('testes')
            }}
            goTo={(next, tab) => {
              if (tab) setTestsPlace({ ...testsPlace, tab })
              go(next)
            }}
            openPhone={() => go('aplicativo')}
            busy={testing || debugging || running.length > 0}
            settings={settings}
            save={save}
            reload={reload}
            update={update}
            notify={setNotice}
          />
        )}
        <Toast notice={notice} close={() => setNotice(null)} />
      </main>
      <ConfirmHost />
      {searching && <SearchPanel pages={GROUPS.flatMap(({ pages }) => pages.map(({ id, label }) => ({ id, label })))} close={() => setSearching(false)} open={(to) => void openFound(to)} />}
      {help && (
        <ShortcutsPanel
          first={helpPlace}
          close={() => {
            setHelp(null)
            if (help.site) void sentinel.focusSite().catch(fail)
          }}
          change={() => {
            setHelp(null)
            go('configuracoes', 'atalhos')
          }}
        />
      )}
    </div>
    </Shortcuts>
  )
}
