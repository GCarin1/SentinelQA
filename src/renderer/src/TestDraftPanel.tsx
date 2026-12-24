import { useRef, useEffect, useId, useState } from 'react'
import { dataIn } from '../../shared/data'
import type { Method } from '../../shared/methods'
import { isCheck, type TestCase } from '../../shared/steps'
import type { Settings, TestDraft } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { DefaultTags, NameRule } from './NewTestFields'
import { StepEditor } from './StepEditor'

interface Props {
  draft: TestDraft
  settings: Settings
  close: () => void
  onSaved: (test: TestCase) => void
  notify: (notice: Notice | null) => void
}

/** Teste começado a partir de um elemento. Só é salvo quando a pessoa confirma. */
export function TestDraftPanel({ draft: { element, steps }, settings, close, onSaved, notify }: Props) {
  const saving = useRef(false)
  const [feature, setFeature] = useState('')
  const [name, setName] = useState('')
  const [tags, setTags] = useState(settings.testStyle.tags.join(', '))
  const ruleId = useId()
  const [methods, setMethods] = useState<Method[]>([])
  const [current, setCurrent] = useState(steps)
  // A pergunta fica no próprio painel: um diálogo no centro ficaria atrás do site.
  const [leaving, setLeaving] = useState(false)
  useEffect(() => void sentinel.listMethods().then(setMethods, () => {}), [])
  const data = dataIn(settings, settings.environment)
  const last = current.at(-1)
  return (
    <aside className="report scroll test-draft" aria-label="Novo teste">
      <header className="row">
        <h2>Novo teste</h2>
        {!leaving && (
          <button className="danger" onClick={() => setLeaving(true)}>
            Descartar
          </button>
        )}
      </header>
      {leaving && (
        <div className="callout" role="alertdialog" aria-label="Descartar este teste?">
          <p>Descartar este teste? Ele ainda não foi salvo.</p>
          <div className="row wrap">
            <button autoFocus onClick={() => setLeaving(false)}>
              Continuar
            </button>
            <button className="danger" onClick={close}>
              Descartar teste
            </button>
          </div>
        </div>
      )}
      <p className="hint">Começado em "{element}". Nada foi executado nem salvo.</p>
      <label>
        Funcionalidade
        <input value={feature} onChange={({ target }) => setFeature(target.value)} />
      </label>
      <label>
        Cenário
        <input aria-describedby={ruleId} value={name} onChange={({ target }) => setName(target.value)} />
      </label>
      <NameRule id={ruleId} settings={settings} />
      <DefaultTags settings={settings} value={tags} change={setTags} />
      {!(last && isCheck(last)) && (
        <p className="hint">Falta conferir o resultado. Em Novo passo, acrescente o que deve aparecer depois da ação.</p>
      )}
      <StepEditor
        steps={steps}
        examples={null}
        data={data.map((item) => item.name)}
        methods={methods}
        fresh={Boolean(feature.trim() && name.trim())}
        onDraft={(next) => setCurrent(next?.steps ?? steps)}
        cancel={() => setLeaving(true)}
        save={(next, examples) => {
          // Um segundo clique salvaria o mesmo teste outra vez.
          if (saving.current) return
          saving.current = true
          void sentinel.saveTest({ id: null, feature, name, folder: '', tags: [tags], covers: [], steps: next, examples }).then(onSaved, (error) => notify({ kind: 'erro', text: messageOf(error) })).finally(() => (saving.current = false))
        }}
      />
    </aside>
  )
}
