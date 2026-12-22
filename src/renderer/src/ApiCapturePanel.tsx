import { X } from 'lucide-react'
import { useState } from 'react'
import { type Simulation } from '../../shared/simulate'
import { failed } from '../../shared/network'
import type { ApiCapture, Draft, NetworkEntry } from '../../shared/types'
import { sentinel } from './bridge'

interface Props {
  capture: ApiCapture
  act: (work: Promise<unknown>) => Promise<unknown>
  onDraft: (draft: Draft) => void
  simulations: Simulation[]
  setSimulations: (rules: Simulation[]) => Promise<unknown>
}

/** Falhas que a pessoa escolhe, no lugar da resposta real. */
const FAILURES: { label: string; rule: Pick<Simulation, 'effect' | 'status' | 'body' | 'seconds'> }[] = [
  { label: 'Erro do servidor (500)', rule: { effect: 'resposta', status: 500, body: '{"erro":"Falha simulada"}' } },
  { label: 'Acesso negado (403)', rule: { effect: 'resposta', status: 403, body: '{"erro":"Acesso negado simulado"}' } },
  { label: 'Sem resposta', rule: { effect: 'sem-conexao' } },
  { label: 'Lenta (10 s)', rule: { effect: 'lenta', seconds: 10 } },
]

const pathOf = (url: string) => {
  const { host, pathname } = new URL(url)
  return { host, pathname }
}

function outcome({ status, error, interrupted }: NetworkEntry): string {
  if (interrupted) return `${status}, interrompida`
  return status === null ? (error ?? 'Sem resposta ainda') : String(status)
}

/** Chamadas de API que o clique da pessoa em um elemento acionou. */
export function ApiCapturePanel({ capture: { element, phase, calls, purpose }, act, onDraft, simulations, setSimulations }: Props) {
  const end = () => void act(sentinel.endApiCapture())
  return (
    <aside className="report scroll" aria-label="APIs do elemento">
      <header className="row">
        <h2>{purpose === 'simular' ? 'Simular falha na API' : 'APIs do elemento'}</h2>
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
            espera:
              (purpose === 'simular' ? 'Primeiro é preciso saber quais APIs ele chama. ' : '') +
              'Clique nele no site ao lado. O SentinelQA não clica sozinho, porque o clique pode gravar dados.',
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
      {phase === 'pronto' && purpose === 'simular' && calls.length > 0 && (
        <FailureForm calls={calls} element={element} simulations={simulations} setSimulations={setSimulations} />
      )}
      {phase === 'pronto' && (
        <div className="row wrap">
          <button
            className={purpose === 'simular' ? undefined : 'primary'}
            onClick={() => void act(sentinel.reportApiCapture().then(onDraft))}
          >
            Relatar bug
          </button>
          <button onClick={end}>Fechar</button>
        </div>
      )}
      {phase === 'espera' && <button onClick={end}>Cancelar</button>}
    </aside>
  )
}

function FailureForm({
  calls,
  element,
  simulations,
  setSimulations,
}: Pick<Props, 'simulations' | 'setSimulations'> & { calls: NetworkEntry[]; element: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  const [failure, setFailure] = useState(0)
  // A chamada escolhida pode ter sido tirada da lista.
  const call = calls.find(({ id }) => id === picked) ?? calls[0]!
  const { origin, pathname } = new URL(call.url)
  const target = { method: call.method, url: origin + pathname }
  /** A regra desta chamada. Outra, que a pessoa criou por um trecho do endereço, não é mexida aqui. */
  const mine = simulations.find(({ method, url }) => method === target.method && url === target.url)
  const active = mine && !(mine.effect === 'resposta' && (mine.status ?? 0) < 400) ? mine : null
  return (
    <form
      className="failure-form"
      onSubmit={(event) => {
        event.preventDefault()
        const others = simulations.filter(({ method, url }) => method !== target.method || url !== target.url)
        void setSimulations([...others, { ...target, ...FAILURES[failure]!.rule }])
      }}
    >
      <label>
        Chamada
        <select value={call.id} onChange={({ target: { value } }) => setPicked(Number(value))}>
          {calls.map((item) => (
            <option key={item.id} value={item.id}>
              {item.method} {pathOf(item.url).pathname}
            </option>
          ))}
        </select>
      </label>
      <label>
        Falha
        <select value={failure} onChange={({ target: { value } }) => setFailure(Number(value))}>
          {FAILURES.map(({ label }, index) => (
            <option key={label} value={index}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {mine && !active && <p className="hint">Esta chamada já tem uma resposta simulada. A falha entra no lugar dela.</p>}
      <p className="hint">Vale também para endereços que continuam este, como {pathname}/1.</p>
      <button className="primary">Simular a falha</button>
      {active && (
        <div className="callout" role="status">
          <p>Falha ligada nesta chamada. Clique de novo em "{element}" e veja como a tela reage.</p>
          <button type="button" onClick={() => void setSimulations(simulations.filter((rule) => rule !== active))}>
            Desligar a falha
          </button>
        </div>
      )}
    </form>
  )
}
