import { useEffect, useState } from 'react'
import { BROWSER_LABEL, keepsProfile, type BrowserId } from '../../shared/browsers'
import type { BrowserProfiles } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { confirmAction } from './ui/Dialog'

interface Props {
  browser: BrowserId
  checked: boolean
  onChange: (on: boolean) => void
  /** Oferece apagar o perfil. Só onde o site não aparece: ele cobriria a confirmação. */
  clearable?: boolean
  notify: (notice: Notice | null) => void
}

/** Perfil que o SentinelQA mantém no Chrome e no Edge instalados. */
export function ProfileOption({ browser, checked, onChange, clearable = false, notify }: Props) {
  const [profiles, setProfiles] = useState<BrowserProfiles | null>(null)
  useEffect(() => {
    void sentinel.browserProfiles().then(setProfiles, () => {})
    return sentinel.on('browserProfiles', setProfiles)
  }, [])

  if (!keepsProfile(browser)) return null
  const { saved, inUse } = profiles?.[browser] ?? { saved: false, inUse: false }
  const name = BROWSER_LABEL[browser]
  const run = (work: Promise<void>) => void work.catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
  const clear = async () => {
    const sure = await confirmAction({
      title: `Apagar o perfil do SentinelQA no ${name}?`,
      text: 'Os logins feitos nele são perdidos. O seu perfil do dia a dia não muda.',
      action: 'Apagar o perfil',
    })
    if (sure) run(sentinel.clearBrowserProfile(browser))
  }
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={checked} onChange={({ target }) => onChange(target.checked)} />
        Usar o perfil do SentinelQA no {name}
      </label>
      {checked && (
        <>
          <p className="hint">
            Entre nos sistemas uma vez e o login fica guardado neste computador, separado do seu perfil do dia a dia. Atende um agente ou
            teste por vez. Testes com sessão limpa não usam o perfil.
          </p>
          <div className="row wrap">
            <button type="button" disabled={inUse} onClick={() => run(sentinel.openBrowserProfile(browser))}>
              Abrir para entrar
            </button>
            {clearable && saved && (
              <button type="button" disabled={inUse} onClick={() => void clear()}>
                Apagar o perfil
              </button>
            )}
          </div>
          {inUse && <p className="hint">O perfil está aberto. Feche a janela dele quando terminar de entrar.</p>}
        </>
      )}
    </>
  )
}
