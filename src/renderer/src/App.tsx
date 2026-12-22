import { BookOpen, Bot, Bug as BugIcon, ChartColumn, Download, Globe, ListChecks, Plug, Settings as SettingsIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type Draft, type Settings } from '../../shared/types'
import { messageOf, sentinel, useEvent } from './bridge'
import { BrowserPage } from './BrowserPage'
import { AgentGrid } from './AgentGrid'
import { AgentPanel } from './AgentPanel'
import { BugsPage } from './BugsPage'
import { IdePage } from './IdePage'
import { KnowledgePage } from './KnowledgePage'
import { ObservabilityPage } from './ObservabilityPage'
import { SettingsPage } from './SettingsPage'
import { TestsPage } from './TestsPage'

export type Page = 'navegador' | 'agente' | 'testes' | 'bugs' | 'observabilidade' | 'conhecimento' | 'ide' | 'configuracoes'

const PAGES = [
  { id: 'navegador', label: 'Navegador', Icon: Globe },
  { id: 'agente', label: 'Agente', Icon: Bot },
  { id: 'testes', label: 'Testes', Icon: ListChecks },
  { id: 'bugs', label: 'Bugs', Icon: BugIcon },
  { id: 'observabilidade', label: 'Observabilidade', Icon: ChartColumn },
  { id: 'conhecimento', label: 'Conhecimento', Icon: BookOpen },
  { id: 'ide', label: 'IDE', Icon: Plug },
  { id: 'configuracoes', label: 'Configurações', Icon: SettingsIcon },
] as const

export interface Notice {
  kind: 'ok' | 'erro'
  text: string
}

export function App() {
  const [page, setPage] = useState<Page>('navegador')
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [openBug, setOpenBug] = useState<number | null>(null)
  const [openTest, setOpenTest] = useState<number | null>(null)
  const update = useEvent('update')
  const agents = useEvent('agents', [])
  const testProgress = useEvent('testProgress', [])
  const recording = useEvent('recording', null)
  const ideTasks = useEvent('ideTasks', [])
  const ideOnline = useEvent('ideOnline', [])
  const [previews, setPreviews] = useState<Record<number, string>>({})
  const [chosenAgent, setChosenAgent] = useState<number | null>(null)
  const agent = agents.find(({ id }) => id === chosenAgent) ?? agents.at(-1) ?? null
  const external = agents.filter(({ browser }) => browser !== 'embutido')
  const running = agents.filter((item) => item.running)
  const embeddedInUse =
    running.some(({ browser }) => browser === 'embutido') || (testProgress.length > 0 && settings.testBrowser === 'embutido')

  const reload = () =>
    sentinel
      .getSettings()
      .then(setSettings)
      .catch((error) => setNotice({ kind: 'erro', text: messageOf(error) }))

  useEffect(() => {
    void reload().finally(() => setReady(true))
    const stops = [
      sentinel.on('draft', setDraft),
      sentinel.on('scheduled', ({ ok, text }) => setNotice({ kind: ok ? 'ok' : 'erro', text })),
      sentinel.on('preview', ({ agentId, dataUrl }) => setPreviews((all) => ({ ...all, [agentId]: dataUrl }))),
    ]
    return () => stops.forEach((stop) => stop())
  }, [])

  useEffect(() => {
    if (notice?.kind !== 'ok') return
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  const save = (patch: Partial<Settings>) =>
    sentinel
      .setSettings(patch)
      .then(setSettings)
      .catch((error) => setNotice({ kind: 'erro', text: messageOf(error) }))

  if (!ready) return null
  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">SentinelQA</div>
        {PAGES.map(({ id, label, Icon }) => (
          <button key={id} className="nav" aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}>
            <Icon size={16} /> {label}
            {id === 'navegador' && recording && <i className="dot critica running" title="Gravando" />}
            {id === 'agente' && running.length > 0 && <small className="running">{running.length} ativo{running.length > 1 && 's'}</small>}
            {id === 'testes' && testProgress.length > 0 && <small className="running">{testProgress.length} ativo{testProgress.length > 1 && 's'}</small>}
          </button>
        ))}
        <div className="spacer" />
        {update && update.status !== 'nenhuma' && (
          <div className="update">
            <button
              className="primary"
              disabled={update.status === 'baixando' || update.status === 'instalando'}
              onClick={() => void sentinel.update()}
            >
              <Download size={14} />
              {update.status === 'baixando'
                ? `Baixando ${update.percent}%`
                : update.status === 'instalando'
                  ? 'Instalando'
                  : `Atualizar para ${update.version}`}
            </button>
            {update.message && <p className="error-text">{update.message}</p>}
          </div>
        )}
      </nav>
      <main>
        {notice && (
          <div className={`notice ${notice.kind}`} role="status">
            <span>{notice.text}</span>
            <button className="link" onClick={() => setNotice(null)}>
              Fechar
            </button>
          </div>
        )}
        <BrowserPage
          visible={page === 'navegador' || page === 'agente'}
          automated={embeddedInUse}
          recording={recording}
          onRecorded={(test) => {
            setOpenTest(test.id)
            setPage('testes')
            setNotice({ kind: 'ok', text: `Teste ${test.id} salvo. Execute para conferir.` })
          }}
          cover={
            page === 'agente' && agent && agent.browser !== 'embutido' ? (
              <AgentGrid agents={external} previews={previews} selected={agent.id} select={setChosenAgent} />
            ) : null
          }
          side={
            page === 'agente' ? (
              <AgentPanel
                agents={agents}
                agent={agent}
                select={setChosenAgent}
                settings={settings}
                notify={setNotice}
                openTest={(id) => {
                  setOpenTest(id)
                  setPage('testes')
                }}
              />
            ) : null
          }
          settings={settings}
          save={save}
          draft={draft}
          setDraft={setDraft}
          notify={setNotice}
        />
        {page === 'testes' && (
          <TestsPage
            selected={openTest}
            select={setOpenTest}
            progress={testProgress}
            settings={settings}
            save={save}
            notify={setNotice}
            goToAgent={() => setPage('agente')}
            goToBrowser={() => setPage('navegador')}
            openBug={(id) => {
              setOpenBug(id)
              setPage('bugs')
            }}
          />
        )}
        {page === 'conhecimento' && <KnowledgePage notify={setNotice} />}
        {page === 'ide' && <IdePage tasks={ideTasks} online={ideOnline} notify={setNotice} />}
        {page === 'bugs' && <BugsPage selected={openBug} select={setOpenBug} settings={settings} save={save} notify={setNotice} />}
        {page === 'observabilidade' && (
          <ObservabilityPage
            activity={running.length + testProgress.length}
            notify={setNotice}
            openTest={(id) => {
              setOpenTest(id)
              setPage('testes')
            }}
          />
        )}
        {page === 'configuracoes' && <SettingsPage settings={settings} save={save} reload={reload} notify={setNotice} />}
      </main>
    </div>
  )
}
