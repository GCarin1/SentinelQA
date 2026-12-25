import { Ban, Bug as BugIcon, Camera, Check, CircleHelp, ClipboardCheck, StickyNote, Timer, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { currentStep, minutesBetween, NOTE_LABEL, RESULT_LABEL, RESULTS, type ExploratorySession, type ManualWork, type NoteKind, type ScriptRun, type StepResult } from '../../shared/manual'
import type { Notice } from './App'
import { messageOf, sentinel, useEvent, useOnce } from './bridge'

interface Props {
  work: ManualWork
  notify: (notice: Notice | null) => void
  /** Mostra o trabalho concluído. */
  onFinished: (id: number) => void
}

const RESULT_ICON = { passou: Check, falhou: X, bloqueado: Ban }

/** Teste manual ou sessão em andamento, ao lado do site ou na página Testes manuais. */
export function WorkPanel({ work, notify, onFinished }: Props) {
  const once = useOnce()
  const page = useEvent('page')
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  // Em ordem e sem descartar: sair do campo salva a nota no mesmo clique que dá o resultado.
  const act = (action: () => Promise<unknown>) => void action().catch(fail)
  const [summary, setSummary] = useState('')
  const [ending, setEnding] = useState<'concluir' | 'descartar' | null>(null)
  const report = (step?: number) => act(() => sentinel.reportManual(work.id, step))
  const missing = work.kind === 'roteiro' ? work.steps.filter(({ result }) => result === null).length : 0
  const finish = async () => {
    await sentinel.finishManual(work.id, summary)
    onFinished(work.id)
  }
  return (
    <aside className="report scroll work-panel" aria-label={work.kind === 'roteiro' ? 'Teste manual em andamento' : 'Sessão exploratória em andamento'}>
      <header>
        <small>{work.kind === 'roteiro' ? 'Teste manual' : 'Sessão exploratória'}</small>
        <h2>{work.title}</h2>
      </header>
      {work.kind === 'roteiro' ? <ScriptSteps run={work} act={act} report={report} canReport={Boolean(page?.url)} /> : <SessionNotes session={work} act={act} report={() => report()} canReport={Boolean(page?.url)} />}
      {work.bugs.length > 0 && <p className="hint">{work.bugs.length === 1 ? '1 bug relatado' : `${work.bugs.length} bugs relatados`} até aqui.</p>}
      {/* A pergunta fica no painel: um diálogo ficaria atrás do site. */}
      <div className="submit work-end" role="group" aria-label="Encerrar">
        {ending === 'concluir' && work.kind === 'sessao' && (
          <label>
            Conclusão
            <textarea rows={4} autoFocus value={summary} placeholder="O que foi coberto, o que ficou de fora e o risco que você vê" onChange={({ target }) => setSummary(target.value)} />
          </label>
        )}
        {ending === 'concluir' && missing > 0 && <p role="alert">{missing === 1 ? 'Falta o resultado de 1 passo.' : `Falta o resultado de ${missing} passos.`} Concluir assim mesmo?</p>}
        {ending === 'descartar' && <p role="alert">Os resultados, as notas e as telas daqui serão apagados. Os bugs já relatados continuam.</p>}
        <div className="row wrap">
          {ending === 'descartar' ? (
            <button className="danger" onClick={() => once(() => sentinel.deleteManual(work.id).catch(fail))}>
              Descartar tudo
            </button>
          ) : (
            <button className="primary" onClick={() => (!ending && (missing > 0 || work.kind === 'sessao') ? setEnding('concluir') : once(() => finish().catch(fail)))}>
              <ClipboardCheck size={14} aria-hidden /> {ending ? 'Salvar e concluir' : 'Concluir'}
            </button>
          )}
          {ending ? (
            <button onClick={() => setEnding(null)}>Continuar</button>
          ) : (
            <button className="link" onClick={() => setEnding('descartar')}>
              Descartar
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}

type Act = (action: () => Promise<unknown>) => void

function ScriptSteps({ run, act, report, canReport }: { run: ScriptRun; act: Act; report: (step: number) => void; canReport: boolean }) {
  const next = currentStep(run)
  /** Passo que a pessoa abriu. Null acompanha o próximo sem resultado. */
  const [chosen, setChosen] = useState<number | null>(null)
  const open = chosen ?? next
  const done = run.steps.filter(({ result }) => result !== null).length
  return (
    <>
      {run.before && (
        <div className="work-before">
          <strong>Antes de começar</strong>
          <p>{run.before}</p>
        </div>
      )}
      <label className="work-progress">
        <span>
          {done} de {run.steps.length} passos
        </span>
        <progress value={done} max={run.steps.length} />
      </label>
      <ol className="work-steps">
        {run.steps.map((step, index) => (
          <li key={index} aria-current={index === open ? 'step' : undefined}>
            {index === open ? (
              <OpenStep
                key={index}
                step={step}
                index={index}
                canReport={canReport}
                report={() => report(index)}
                save={(result, note) =>
                  act(async () => {
                    await sentinel.setManualResult(run.id, index, result, note)
                    // Uma falha fica aberta, para a pessoa anotar ou relatar.
                    setChosen(result === 'passou' ? null : index)
                  })
                }
                next={index < run.steps.length - 1 ? () => setChosen(index + 1) : null}
              />
            ) : (
              <button className="work-step" onClick={() => setChosen(index)}>
                <ResultMark result={step.result} index={index} /> <span>{step.action}</span>
              </button>
            )}
          </li>
        ))}
      </ol>
    </>
  )
}

export function ResultMark({ result, index }: { result: StepResult | null; index: number }) {
  if (!result) return <i className="work-mark">{index + 1}</i>
  const Icon = RESULT_ICON[result]
  return (
    <i className={`work-mark ${result}`} title={RESULT_LABEL[result]}>
      <Icon size={12} strokeWidth={2.75} aria-hidden />
      <span className="sr-only">
        Passo {index + 1}: {RESULT_LABEL[result]}
      </span>
    </i>
  )
}

function OpenStep({ step, index, canReport, report, save, next }: { step: ScriptRun['steps'][number]; index: number; canReport: boolean; report: () => void; save: (result: StepResult | null, note: string) => void; next: (() => void) | null }) {
  const [note, setNote] = useState(step.note)
  const latest = useRef({ note, save, step })
  latest.current = { note, save, step }
  // Trocar de passo ou sair do painel não perde o que foi escrito.
  useEffect(() => () => {
    const { note, save, step } = latest.current
    if (note !== step.note) save(step.result, note)
  }, [])
  return (
    <div className="work-open">
      <p>
        <strong>
          {index + 1}. {step.action}
        </strong>
      </p>
      {step.expected && (
        <p>
          <span className="hint">Esperado:</span> {step.expected}
        </p>
      )}
      <div className="row wrap" role="group" aria-label={`Resultado do passo ${index + 1}`}>
        {RESULTS.map((result) => {
          const Icon = RESULT_ICON[result]
          return (
            <button key={result} className={`result ${result}`} aria-pressed={step.result === result} onClick={() => save(step.result === result ? null : result, note)}>
              <Icon size={14} aria-hidden /> {RESULT_LABEL[result]}
            </button>
          )
        })}
      </div>
      <label>
        O que aconteceu
        <textarea rows={2} value={note} onChange={({ target }) => setNote(target.value)} onBlur={() => note !== step.note && save(step.result, note)} />
      </label>
      {step.result && (
        <div className="row wrap">
          {step.result === 'falhou' && (
            <button disabled={!canReport} title={canReport ? 'Abre um relato com os passos até aqui e a tela do navegador' : 'Abra o sistema no Navegador para relatar com a tela'} onClick={report}>
              <BugIcon size={14} aria-hidden /> Relatar bug
            </button>
          )}
          {next && <button onClick={next}>Próximo passo</button>}
        </div>
      )}
    </div>
  )
}

const NOTE_ICON = { nota: StickyNote, problema: TriangleAlert, duvida: CircleHelp, tela: Camera }

function SessionNotes({ session, act, report, canReport }: { session: ExploratorySession; act: Act; report: () => void; canReport: boolean }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<NoteKind>('nota')
  const add = (shot: boolean) =>
    act(async () => {
      await sentinel.addManualNote(session.id, shot && kind === 'nota' ? 'tela' : kind, text, shot)
      setText('')
      setKind('nota')
    })
  return (
    <>
      <Clock session={session} />
      <form
        className="work-note"
        onSubmit={(event) => {
          event.preventDefault()
          if (text.trim()) add(false)
        }}
      >
        <div className="segmented" role="group" aria-label="Tipo da nota">
          {(['nota', 'problema', 'duvida'] as const).map((item) => (
            <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>
              {NOTE_LABEL[item]}
            </button>
          ))}
        </div>
        <textarea
          rows={3}
          aria-label="Nota"
          placeholder="O que você viu ou quer conferir. Enter salva."
          value={text}
          onChange={({ target }) => setText(target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            if (text.trim()) add(false)
          }}
        />
        <div className="row wrap">
          <button disabled={!text.trim()}>Anotar</button>
          <button type="button" disabled={!canReport} title="Guarda a nota com a tela do navegador" onClick={() => add(true)}>
            <Camera size={14} aria-hidden /> Guardar tela
          </button>
          <button type="button" disabled={!canReport} onClick={report}>
            <BugIcon size={14} aria-hidden /> Relatar bug
          </button>
        </div>
      </form>
      <Notes session={session} remove={(at) => act(() => sentinel.removeManualNote(session.id, at))} />
      <p className="hint">
        {session.pages.length === 1 ? '1 página visitada' : `${session.pages.length} páginas visitadas`} e {session.calls.length === 1 ? '1 chamada com falha' : `${session.calls.length} chamadas com falha`} no navegador embutido.
      </p>
    </>
  )
}

/** Notas da mais nova para a mais antiga. */
export function Notes({ session, remove }: { session: ExploratorySession; remove?: (at: string) => void }) {
  if (!session.notes.length) return null
  return (
    <ul className="work-notes">
      {session.notes.toReversed().map(({ at, kind, text, url, image }) => {
        const Icon = NOTE_ICON[kind]
        return (
          <li key={at}>
            <Icon size={14} aria-label={NOTE_LABEL[kind]} />
            <div>
              {text && <p>{text}</p>}
              {image && <Shot id={session.id} name={image} label={text || 'Tela guardada'} />}
              <small>
                {new Date(at).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}
                {url && `, ${url}`}
              </small>
            </div>
            {remove && (
              <button className="icon" aria-label={`Apagar a nota: ${text || 'tela guardada'}`} onClick={() => remove(at)}>
                <X size={13} />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Shot({ id, name, label }: { id: number; name: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => void sentinel.manualImage(id, name).then(setSrc, () => {}), [id, name])
  return src && <img src={src} alt={label} />
}

function Clock({ session }: { session: ExploratorySession }) {
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toISOString()), 10_000)
    return () => clearInterval(timer)
  }, [])
  const spent = minutesBetween(session.startedAt, now)
  const over = spent >= session.minutes
  return (
    <label className={over ? 'work-progress over' : 'work-progress'}>
      <span>
        <Timer size={14} aria-hidden /> {over ? `O tempo de ${session.minutes} min acabou. Conclua ou siga mais um pouco.` : `${spent} de ${session.minutes} min`}
      </span>
      <progress value={Math.min(spent, session.minutes)} max={session.minutes} />
    </label>
  )
}
