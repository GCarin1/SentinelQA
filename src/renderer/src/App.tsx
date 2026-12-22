import { Bug as BugIcon, Download, Globe, Settings as SettingsIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type Draft, type Settings } from '../../shared/types'
import { messageOf, sentinel, useEvent } from './bridge'
import { BrowserPage } from './BrowserPage'
import { BugsPage } from './BugsPage'
import { SettingsPage } from './SettingsPage'

type Page = 'navegador' | 'bugs' | 'configuracoes'

const PAGES = [
  { id: 'navegador', label: 'Navegador', Icon: Globe },
  { id: 'bugs', label: 'Bugs', Icon: BugIcon },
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
  const update = useEvent('update')

  useEffect(() => {
    sentinel
      .getSettings()
      .then(setSettings)
      .catch((error) => setNotice({ kind: 'erro', text: messageOf(error) }))
      .finally(() => setReady(true))
    return sentinel.on('draft', setDraft)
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
          visible={page === 'navegador'}
          settings={settings}
          save={save}
          draft={draft}
          setDraft={setDraft}
          notify={setNotice}
        />
        {page === 'bugs' && <BugsPage settings={settings} save={save} notify={setNotice} />}
        {page === 'configuracoes' && <SettingsPage settings={settings} save={save} />}
      </main>
    </div>
  )
}
