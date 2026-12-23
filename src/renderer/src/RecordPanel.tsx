import { Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Recording } from '../../shared/recording'
import type { Step, TestCase } from '../../shared/steps'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { GherkinLine } from './ui/Gherkin'

interface Props {
  recording: Recording
  picking: boolean
  notify: (notice: Notice | null) => void
  onSaved: (test: TestCase) => void
  /** Leva o que foi gravado ao teste aberto no construtor. */
  onTaken?: (steps: Step[]) => void
}

export function RecordPanel({ recording: { lines, hasCheck, count, insert, warning, where }, picking, notify, onSaved, onTaken }: Props) {
  const [feature, setFeature] = useState('')
  const [name, setName] = useState('')
  // A pergunta fica no próprio painel: um diálogo no centro ficaria atrás do site.
  const [leaving, setLeaving] = useState(false)
  const end = useRef<HTMLLIElement>(null)
  const act = (work: Promise<unknown>) => void work.catch((error) => notify({ kind: 'erro', text: messageOf(error) }))

  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'nearest' })
  }, [lines.length])

  return (
    <aside className="report record" aria-label="Gravação">
      <header className="row">
        <h2>{insert ? 'Gravando no teste' : 'Gravando teste'}</h2>
        {!leaving && (
          <button className="danger" onClick={() => (count < 1 ? act(sentinel.discardRecording()) : setLeaving(true))}>
            Descartar
          </button>
        )}
      </header>
      {leaving && (
        <div className="callout" role="alertdialog" aria-label="Descartar esta gravação?">
          <p>Descartar esta gravação? Os {lines.length} passos serão perdidos.</p>
          <div className="row wrap">
            <button autoFocus onClick={() => setLeaving(false)}>
              Continuar gravando
            </button>
            <button className="danger" onClick={() => act(sentinel.discardRecording())}>
              Descartar gravação
            </button>
          </div>
        </div>
      )}
      <p className="hint">
        {where === 'site' ? 'Use o site ao lado.' : 'Use o celular ao lado e digite pelo teclado do computador.'} Cada ação vira um passo,
        sem IA.
      </p>
      <ol className="steps scroll">
        {lines.map((line, index) => (
          <li key={index} ref={index === lines.length - 1 ? end : undefined}>
            <GherkinLine text={line} />
          </li>
        ))}
      </ol>
      {warning && (
        <p className="warning-text" role="status">
          {warning}
        </p>
      )}
      <div className="row wrap">
        <button
          aria-pressed={picking}
          onClick={() => act(picking && where === 'site' ? sentinel.setInspecting(false) : sentinel.recordCheck())}
        >
          {picking ? 'Clique no resultado' : 'Verificar elemento'}
        </button>
        <button disabled={count < 1} onClick={() => act(sentinel.undoRecording())}>
          <Undo2 size={14} /> Desfazer
        </button>
      </div>
      {insert ? (
        <div className="ask">
          <p className="hint">Os passos entram no teste que você está montando, depois do passo aberto.</p>
          <button className="primary" disabled={count < 1} onClick={() => act(sentinel.takeRecording().then(onTaken))}>
            Usar no teste
          </button>
        </div>
      ) : (
        <form
          className="ask"
          onSubmit={(event) => {
            event.preventDefault()
            act(sentinel.finishRecording(feature, name).then(onSaved))
          }}
        >
          <label>
            Funcionalidade
            <input value={feature} onChange={({ target }) => setFeature(target.value)} />
          </label>
          <label>
            Cenário
            <input value={name} onChange={({ target }) => setName(target.value)} />
          </label>
          {!hasCheck && <p className="hint">Falta uma verificação. Sem ela, o teste só confirma que o caminho abre.</p>}
          <button className="primary" disabled={count < 1 || !feature.trim() || !name.trim()}>
            Salvar teste
          </button>
        </form>
      )}
    </aside>
  )
}
