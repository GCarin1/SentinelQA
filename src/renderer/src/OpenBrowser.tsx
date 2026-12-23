import { useEffect, useState } from 'react'
import { Copy, Link2, Unlink } from 'lucide-react'
import { inspectAddress, OPEN_BASE, type OpenBrowserId, type OpenBrowsersState } from '../../shared/browsers'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'

interface Props {
  browser: OpenBrowserId
  notify: (notice: Notice | null) => void
}

export function useOpenBrowsers(): OpenBrowsersState {
  const [state, setState] = useState<OpenBrowsersState>({ 'edge-aberto': 'desligado', 'chrome-aberto': 'desligado' })
  useEffect(() => {
    void sentinel.openBrowsers().then(setState, () => {})
    return sentinel.on('openBrowsers', setState)
  }, [])
  return state
}

/** Liga ao navegador que a pessoa já tem aberto. Quem libera é ela, no próprio navegador. */
export function OpenBrowser({ browser, notify }: Props) {
  const status = useOpenBrowsers()[browser]
  const { name } = OPEN_BASE[browser]
  const run = (work: Promise<void>) => {
    notify(null)
    work.catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
  }
  if (status === 'ligado')
    return (
      <>
        <p className="hint">Ligado ao {name} aberto, com o seu login. O trabalho acontece em uma janela nova, e as outras abas não são acessadas.</p>
        <button type="button" className="open-browser-action" onClick={() => run(sentinel.disconnectBrowser(browser))}>
          <Unlink size={14} aria-hidden /> Desligar do {name}
        </button>
      </>
    )
  if (status === 'aguardando')
    return (
      <>
        <p className="hint" role="status">
          O {name} está perguntando se autoriza o acesso. Responda na janela dele.
        </p>
        <button type="button" className="open-browser-action" onClick={() => run(sentinel.disconnectBrowser(browser))}>
          Cancelar
        </button>
      </>
    )
  return (
    <>
      <p className="warning-text">
        Os testes e os agentes vão agir com o seu login real. A autorização do {name} é ampla: dá acesso também aos cookies salvos. O
        SentinelQA só usa a janela que ele abre.
      </p>
      <ol className="hint open-browser-steps">
        <li>
          No {name}, abra <code>{inspectAddress(browser)}</code>
        </li>
        <li>Marque a opção que permite a depuração remota. Se ela não aparecer, a empresa pode ter desativado o recurso.</li>
        <li>Clique em Ligar aqui e autorize na janela do {name}.</li>
      </ol>
      <div className="row wrap">
        <button type="button" className="open-browser-action" onClick={() => run(sentinel.copyInspectAddress(browser).then(() => notify({ kind: 'ok', text: `Endereço copiado. Cole na barra do ${name}.` })))}>
          <Copy size={14} aria-hidden /> Copiar o endereço
        </button>
        <button type="button" className="open-browser-action" onClick={() => run(sentinel.connectBrowser(browser))}>
          <Link2 size={14} aria-hidden /> Ligar ao {name}
        </button>
      </div>
    </>
  )
}

/** Enquanto a ligação existe, ela aparece em qualquer tela. */
export function OpenBrowserBar({ notify }: Omit<Props, 'browser'>) {
  const state = useOpenBrowsers()
  return (Object.keys(OPEN_BASE) as OpenBrowserId[]).map((id) => {
    const { name } = OPEN_BASE[id]
    if (state[id] !== 'ligado') return null
    return (
      <div key={id} className="top-bar" role="status" aria-label={`${name} aberto`}>
        <span>Ligado ao {name} aberto, com o seu login.</span>
        <div className="spacer" />
        <button onClick={() => void sentinel.disconnectBrowser(id).catch((error) => notify({ kind: 'erro', text: messageOf(error) }))}>Desligar</button>
      </div>
    )
  })
}
