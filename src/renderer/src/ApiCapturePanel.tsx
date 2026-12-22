import { X } from 'lucide-react'
import { failed } from '../../shared/network'
import type { ApiCapture, Draft, NetworkEntry } from '../../shared/types'
import { sentinel } from './bridge'

interface Props {
  capture: ApiCapture
  act: (work: Promise<unknown>) => Promise<unknown>
  onDraft: (draft: Draft) => void
}

const pathOf = (url: string) => {
  const { host, pathname } = new URL(url)
  return { host, pathname }
}

function outcome({ status, error, interrupted }: NetworkEntry): string {
  if (interrupted) return `${status}, interrompida`
  return status === null ? (error ?? 'Sem resposta ainda') : String(status)
}

/** Chamadas de API que o clique da pessoa em um elemento acionou. */
export function ApiCapturePanel({ capture: { element, phase, calls }, act, onDraft }: Props) {
  const end = () => void act(sentinel.endApiCapture())
  return (
    <aside className="report scroll" aria-label="APIs do elemento">
      <header className="row">
        <h2>APIs do elemento</h2>
        <button className="icon" aria-label="Encerrar a captura de APIs" onClick={end}>
          <X size={16} />
        </button>
      </header>
      <p>
        <strong>{element}</strong>
      </p>
      <p className="hint" role="status">
        {
          {
            espera: 'Clique nele no site ao lado. O SentinelQA não clica sozinho, porque o clique pode gravar dados.',
            escuta: 'Ouvindo as chamadas por 3 segundos.',
            pronto: calls.length
              ? 'Chamadas iniciadas até 3 segundos depois do clique. Tire as que não são dele: uma chamada periódica da página também pode aparecer.'
              : 'Nenhuma chamada de API começou até 3 segundos depois do clique.',
          }[phase]
        }
      </p>
      {calls.length > 0 && (
        <ul className="api-calls">
          {calls.map((call) => {
            const { host, pathname } = pathOf(call.url)
            return (
              <li key={call.id} className="row">
                <div>
                  <span className="url" title={call.url}>
                    <b>{call.method}</b> {pathname}
                  </span>
                  <small className={failed(call) ? 'error-text' : undefined}>
                    {outcome(call)}
                    {call.durationMs !== null && `, ${call.durationMs} ms`}, {host}
                  </small>
                </div>
                <button
                  className="icon"
                  aria-label={`Tirar ${call.method} ${pathname}`}
                  title="Tirar da lista"
                  onClick={() => void act(sentinel.dropApiCall(call.id))}
                >
                  <X size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {phase === 'pronto' && (
        <div className="row wrap">
          <button className="primary" onClick={() => void act(sentinel.reportApiCapture().then(onDraft))}>
            Relatar bug
          </button>
          <button onClick={end}>Fechar</button>
        </div>
      )}
      {phase === 'espera' && <button onClick={end}>Cancelar</button>}
    </aside>
  )
}
