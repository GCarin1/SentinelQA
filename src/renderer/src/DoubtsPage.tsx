import { Copy, HelpCircle, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { doubtsToMarkdown, type Doubt } from '../../shared/doubts'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { Badge, StatusIcon } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { EmptyState } from './ui/EmptyState'

interface Props {
  doubts: Doubt[]
  setDoubts: (doubts: Doubt[]) => void
  /** Botões que alternam entre especificações e dúvidas. */
  views: ReactNode
  notify: (notice: Notice | null) => void
}

export function DoubtsPage({ doubts, setDoubts, views, notify }: Props) {
  const [selected, setSelected] = useState<number | null>(null)
  const doubt = doubts.find(({ id }) => id === selected) ?? doubts[0]
  const open = doubts.filter(({ answer }) => answer === null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const copy = (items: Doubt[]) =>
    void navigator.clipboard
      .writeText(doubtsToMarkdown(items))
      .then(() => notify({ kind: 'ok', text: items.length === 1 ? 'Dúvida copiada.' : `${items.length} dúvidas copiadas.` }), fail)

  return (
    <div className="bugs">
      <div className="list-pane">
        <header className="list-head">
          <div className="row">
            <h2>Dúvidas</h2>
            <span className="hint">{doubts.length}</span>
          </div>
          {views}
          {open.length > 1 && (
            <button onClick={() => copy(open)}>
              <Copy size={14} aria-hidden /> Copiar as {open.length} abertas
            </button>
          )}
        </header>
        <ul className="bug-list scroll">
          {doubts.map(({ id, title, document, answer }) => (
            <li key={id}>
              <button aria-current={id === doubt?.id ? 'true' : undefined} onClick={() => setSelected(id)}>
                <StatusIcon tone={answer === null ? 'aviso' : 'ok'} />
                <div>
                  <span>{title}</span>
                  <small>
                    {answer === null ? 'Aberta' : 'Respondida'}
                    {document && `, ${document}`}
                  </small>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {doubt ? (
        <DoubtDetail key={doubt.id} doubt={doubt} setDoubts={setDoubts} copy={() => copy([doubt])} notify={notify} fail={fail} />
      ) : (
        <EmptyState
          Icon={HelpCircle}
          title="Nenhuma dúvida"
          text="Quando o documento diz uma coisa e a tela mostra outra, o agente registra os dois lados aqui para você decidir."
        />
      )}
    </div>
  )
}

interface DetailProps extends Pick<Props, 'setDoubts' | 'notify'> {
  doubt: Doubt
  copy: () => void
  fail: (error: unknown) => void
}

function DoubtDetail({ doubt, setDoubts, copy, notify, fail }: DetailProps) {
  const [answer, setAnswer] = useState(doubt.answer ?? '')
  const save = (text: string | null) =>
    sentinel
      .answerDoubt(doubt.id, text)
      .then((next) => {
        setDoubts(next)
        notify({ kind: 'ok', text: text?.trim() ? 'Resposta salva. O agente a usa nos próximos pedidos.' : 'Dúvida reaberta.' })
      })
      .catch(fail)
  const remove = async () => {
    const yes = await confirmAction({
      title: 'Descartar esta dúvida?',
      text: `"${doubt.title}" será apagada. O agente pode levantá-la de novo.`,
      action: 'Descartar dúvida',
    })
    if (yes) await sentinel.deleteDoubt(doubt.id).then(setDoubts).catch(fail)
  }
  return (
    <section className="bug-detail scroll">
      <header className="detail-head">
        <div>
          <div className="row title">
            <h2>{doubt.title}</h2>
            <Badge tone={doubt.answer === null ? 'aviso' : 'ok'}>{doubt.answer === null ? 'Aberta' : 'Respondida'}</Badge>
          </div>
          <p className="hint">Registrada pelo agente em {new Date(doubt.createdAt).toLocaleString('pt-BR')}</p>
        </div>
        <div className="row wrap">
          <button onClick={copy}>
            <Copy size={14} aria-hidden /> Copiar
          </button>
          <button onClick={() => void remove()}>
            <Trash2 size={14} aria-hidden /> Descartar
          </button>
        </div>
      </header>
      <div className="versus">
        <section>
          <h3>O documento diz</h3>
          <p>{doubt.expected}</p>
          {doubt.document && <small className="hint">{doubt.document}</small>}
        </section>
        <section>
          <h3>A tela mostra</h3>
          <p>{doubt.actual}</p>
          {doubt.pageUrl && <small className="hint">{doubt.pageUrl}</small>}
        </section>
      </div>
      <form
        className="bug-form"
        onSubmit={(event) => {
          event.preventDefault()
          void save(answer)
        }}
      >
        <label>
          Resposta
          <textarea
            rows={4}
            placeholder="Exemplo: vale a tela. O limite mudou para 20 e o documento está desatualizado."
            value={answer}
            onChange={({ target }) => setAnswer(target.value)}
          />
        </label>
        <p className="hint">O agente recebe a resposta nos próximos pedidos e não pergunta de novo.</p>
        <div className="row wrap">
          <button className="primary" disabled={!answer.trim() || answer.trim() === doubt.answer}>
            Salvar resposta
          </button>
          {doubt.answer !== null && (
            <button
              type="button"
              onClick={() => {
                setAnswer('')
                void save(null)
              }}
            >
              Reabrir
            </button>
          )}
        </div>
      </form>
    </section>
  )
}
