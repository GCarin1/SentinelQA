import { LoaderCircle, PackagePlus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AndroidApp } from '../../shared/android'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { confirmAction } from './ui/Dialog'

interface Props {
  current: AndroidApp | null
  connected: boolean
  done: () => void
  notify: (notice: Notice | null) => void
}

export function AppPicker({ current, connected, done, notify }: Props) {
  const [apps, setApps] = useState<string[] | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<'instalando' | 'abrindo' | null>(null)
  useEffect(() => {
    if (!connected) return
    void sentinel.androidApps().then(setApps, (error) => notify({ kind: 'erro', text: messageOf(error) }))
  }, [connected])

  const work = async (kind: 'instalando' | 'abrindo', job: () => Promise<boolean>) => {
    setBusy(kind)
    try {
      if (await job()) done()
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
    } finally {
      setBusy(null)
    }
  }
  const install = () =>
    work('instalando', async () => {
      let result = await sentinel.androidInstall(false)
      if (result && 'conflict' in result) {
        const yes = await confirmAction({
          title: 'Desinstalar a versão do celular?',
          text: result.conflict,
          action: 'Desinstalar e instalar',
        })
        if (!yes) return false
        result = await sentinel.androidInstall(true)
        if (result && 'conflict' in result) throw new Error(result.conflict)
      }
      return result !== null
    })

  const shown = apps?.filter((name) => name.toLowerCase().includes(search.trim().toLowerCase())) ?? []
  return (
    <aside className="report scroll" aria-label="Escolher aplicativo">
      <header className="row">
        <h2>Escolher aplicativo</h2>
        {current && (
          <button className="link" onClick={done}>
            Voltar
          </button>
        )}
      </header>
      <div className="row wrap">
        <button className="primary" disabled={!connected || busy !== null} onClick={() => void install()}>
          {busy === 'instalando' ? <LoaderCircle size={15} className="spin" aria-hidden /> : <PackagePlus size={15} aria-hidden />}{' '}
          {busy === 'instalando' ? 'Instalando' : 'Instalar arquivo .apk'}
        </button>
      </div>
      <p className="hint">Se o aplicativo já estiver no celular, ele é atualizado e os dados continuam.</p>
      <label className="search">
        <Search size={15} aria-hidden />
        <input
          type="search"
          aria-label="Buscar aplicativo instalado"
          placeholder={apps ? `Buscar entre os ${apps.length} instalados` : 'Lendo os instalados'}
          value={search}
          onChange={({ target }) => setSearch(target.value)}
        />
      </label>
      <ul className="agent-list installed">
        {shown.map((name) => (
          <li key={name} className="row">
            <button
              className="pick"
              aria-current={name === current?.package || undefined}
              disabled={!connected || busy !== null}
              onClick={() => void work('abrindo', () => sentinel.androidOpen(name).then(() => true))}
            >
              <div>
                <span>{name}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>
      {apps && !shown.length && (
        <p className="hint">
          {apps.length ? 'Nenhum aplicativo com esse nome.' : 'Nenhum aplicativo instalado além dos que vieram no celular.'}
        </p>
      )}
    </aside>
  )
}
