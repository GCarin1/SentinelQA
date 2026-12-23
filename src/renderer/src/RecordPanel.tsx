import { Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Recording } from '../../shared/recording'
import type { TestCase } from '../../shared/steps'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { GherkinLine } from './ui/Gherkin'

interface Props {
  recording: Recording
  picking: boolean
  notify: (notice: Notice | null) => void
  onSaved: (test: TestCase) => void
}

export function RecordPanel({ recording: { lines, hasCheck, warning, where }, picking, notify, onSaved }: Props) {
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
        <h2>Gravando teste</h2>
        {!leaving && (
          <button className="danger" onClick={() => (lines.length < 2 ? act(sentinel.discardRecording()) : setLeaving(true))}>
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
        <button disabled={lines.length < 2} onClick={() => act(sentinel.undoRecording())}>
          <Undo2 size={14} /> Desfazer
        </button>
      </div>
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
        <button className="primary" disabled={lines.length < 2 || !feature.trim() || !name.trim()}>
          Salvar teste
        </button>
      </form>
    </aside>
  )
}
