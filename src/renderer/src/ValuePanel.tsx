import { X } from 'lucide-react'
import { useState } from 'react'
import type { ChangedValue } from '../../shared/change-value'
import type { Simulation } from '../../shared/simulate'
import type { ValueChange } from '../../shared/types'
import { messageOf, sentinel } from './bridge'

interface Props {
  value: ValueChange
  simulations: Simulation[]
  setSimulations: (rules: Simulation[]) => Promise<unknown>
}

const RESULT = {
  true: 'O valor novo está na tela.',
  false: 'A API simulada respondeu, mas o valor não apareceu neste lugar da tela. A página pode calcular ou formatar o valor de outro jeito.',
  null: 'A simulação está ligada, mas a página não repetiu a chamada sozinha. Repita a ação que mostra este valor.',
}

/** A pessoa escreve o valor que quer ver, e o SentinelQA simula a API que o fornece. */
export function ValuePanel({ value: { element, text }, simulations, setSimulations }: Props) {
  const [wanted, setWanted] = useState(text)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ChangedValue | null>(null)
  const active = result && simulations.find(({ method, url }) => method === result.method && url === result.url)
  const change = async () => {
    setWorking(true)
    setError('')
    setResult(null)
    try {
      setResult(await sentinel.changeValue(wanted))
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setWorking(false)
    }
  }
  return (
    <aside className="report scroll" aria-label="Mudar valor pela API">
      <header className="row">
        <h2>Mudar valor pela API</h2>
        <button className="icon" aria-label="Fechar a mudança de valor" onClick={() => void sentinel.endValueChange()}>
          <X size={16} />
        </button>
      </header>
      <form
        className="failure-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!working) void change()
        }}
      >
        <p>
          Valor escolhido: <strong>{text}</strong>
          {element !== text && <small className="hint"> em {element}</small>}
        </p>
        <label>
          Valor novo na tela
          <input autoFocus value={wanted} disabled={working} onChange={({ target }) => setWanted(target.value)} />
        </label>
        <p className="hint">
          O SentinelQA acha a API que fornece este valor, simula a resposta e recarrega a página. A IA só é usada quando a origem não é evidente. Nada é gravado no sistema.
        </p>
        <button className="primary" disabled={working || !wanted.trim() || (!result && wanted.trim() === text)}>
          {working ? 'Procurando a API e recarregando' : 'Ver na tela'}
        </button>
      </form>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {result && active && (
        <div className="callout" role="status">
          <p>{RESULT[`${result.shown}`]}</p>
          <p className="wide">
            <b>{result.method}</b> {new URL(result.url).pathname}
          </p>
          <ul>
            {result.fields.map(({ path, from, to }) => (
              <li key={path} className="wide">
                <code>{path}</code>: {from} → {to}
              </li>
            ))}
          </ul>
          <p className="hint">{result.byAi ? 'Campo escolhido pela IA. Confira se é o certo.' : 'Campo achado sem usar IA.'} Para guardar em um teste, clique com o botão direito no item e escolha Criar teste a partir dele.</p>
          <button type="button" onClick={() => void setSimulations(simulations.filter((rule) => rule !== active)).then(() => sentinel.reload())}>
            Voltar à resposta real
          </button>
        </div>
      )}
    </aside>
  )
}
