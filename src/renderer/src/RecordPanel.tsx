import { ChevronRight, Undo2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { Recording } from '../../shared/recording'
import type { Step, TestCase } from '../../shared/steps'
import type { Settings } from '../../shared/types'
import { BROWSER_LABEL, type OpenBrowserId } from '../../shared/browsers'
import { OpenBrowser, useOpenBrowsers } from './OpenBrowser'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { DefaultTags, NameRule } from './NewTestFields'
import { GherkinLine } from './ui/Gherkin'

interface Props {
  settings: Settings
  recording: Recording
  picking: boolean
  notify: (notice: Notice | null) => void
  onSaved: (test: TestCase) => void
  /** Leva o que foi gravado ao teste aberto no construtor. */
  onTaken?: (steps: Step[]) => void
}

/** Antes do primeiro passo, dá para passar a gravação ao navegador do dia a dia. */
function RecordInOpen({ notify }: Pick<Props, 'notify'>) {
  const [id, setId] = useState<OpenBrowserId>('edge-aberto')
  const linked = useOpenBrowsers()[id] === 'ligado'
  const start = () => {
    notify(null)
    sentinel.startOpenRecording(id).catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
  }
  return (
    <details>
      <summary>
        <ChevronRight size={14} aria-hidden /> Gravar no meu navegador
      </summary>
      <div className="open-browser">
        <div className="segmented" role="group" aria-label="Navegador da gravação">
          {(['edge-aberto', 'chrome-aberto'] as const).map((item) => (
            <button key={item} type="button" aria-pressed={id === item} onClick={() => setId(item)}>
              {BROWSER_LABEL[item]}
            </button>
          ))}
        </div>
        <OpenBrowser browser={id} notify={notify} />
        <button type="button" disabled={!linked} onClick={start}>
          Gravar nele
        </button>
      </div>
    </details>
  )
}

export function RecordPanel({ settings, recording: { lines, hasCheck, count, insert, warning, where, browser }, picking, notify, onSaved, onTaken }: Props) {
  const [feature, setFeature] = useState('')
  const [name, setName] = useState('')
  const [tags, setTags] = useState(settings.testStyle.tags.join(', '))
  const ruleId = useId()
  // A pergunta fica no próprio painel: um diálogo no centro ficaria atrás do site.
  const [leaving, setLeaving] = useState(false)
  const end = useRef<HTMLLIElement>(null)
  const act = (work: Promise<unknown>) => void work.catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
  /** Um segundo clique salvaria o mesmo teste outra vez. */
  const saving = useRef(false)
  const once = (work: () => Promise<unknown>) => {
    if (saving.current) return
    saving.current = true
    act(work().finally(() => (saving.current = false)))
  }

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
        {browser ? `Use a janela que abriu no ${browser}.` : where === 'site' ? 'Use o site ao lado.' : 'Use o celular ao lado e digite pelo teclado do computador.'} Cada ação vira um passo,
        sem IA.
      </p>
      {where === 'site' && !browser && !insert && count < 1 && <RecordInOpen notify={notify} />}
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
          <button className="primary" disabled={count < 1} onClick={() => once(() => sentinel.takeRecording().then(onTaken))}>
            Usar no teste
          </button>
        </div>
      ) : (
        <form
          className="ask"
          onSubmit={(event) => {
            event.preventDefault()
            once(() => sentinel.finishRecording(feature, name, [tags]).then(onSaved))
          }}
        >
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
          {!hasCheck && <p className="hint">Falta uma verificação. Sem ela, o teste só confirma que o caminho abre.</p>}
          <button className="primary" disabled={count < 1 || !feature.trim() || !name.trim()}>
            Salvar teste
          </button>
        </form>
      )}
    </aside>
  )
}
