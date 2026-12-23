import { Check, ChevronRight, GitMerge, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { CHANGE_LABEL, type DiffRow } from '../../shared/changes'
import type { Choice, Conflict, ConflictSide, VersionsView } from '../../shared/versions'
import { HowBadge, Side } from './DiffView'
import { Badge } from './ui/Badge'
import { ago } from './ui/time'

interface Props {
  view: VersionsView
  conclude: (choices: Record<string, Choice>) => void
  giveUp: () => void
}

const count = (total: number, one: string, many: string) => (total === 1 ? `1 ${one}` : `${total} ${many}`)

/** Dois lados mudaram os mesmos itens: a pessoa escolhe qual vale em cada um. */
export function JoinView({ view, conclude, giveUp }: Props) {
  const { from, conflicts, joined } = view.joining!
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [selected, setSelected] = useState(conflicts[0]!.key)
  const conflict = conflicts.find(({ key }) => key === selected) ?? conflicts[0]!
  const done = conflicts.filter(({ key }) => choices[key]).length
  const missing = conflicts.length - done
  const working = view.working !== null
  const received = from === view.branch
  const theirName = conflict.theirs.mine ? `a de ${from}` : `a de ${conflict.theirs.author || from}`
  const answer = ({ key, theirs }: Conflict) =>
    choices[key] === 'minha'
      ? 'A minha'
      : choices[key] === 'duas'
        ? 'As duas'
        : theirs.mine
          ? `A de ${from}`
          : `A de ${theirs.author || from}`
  const who = (side: ConflictSide, branch: string) =>
    `${side.mine ? 'Você' : side.author || 'Alguém'}, em ${branch}${side.at ? `, ${ago(side.at)}` : ''}`

  const card = (choice: Choice, title: string, note: string, side?: ConflictSide, rows?: { rows: DiffRow[]; side: 'before' | 'after' }) => (
    <label className={choices[conflict.key] === choice ? 'pick-card on' : 'pick-card'}>
      <span>
        <input
          type="radio"
          name={`escolha ${conflict.key}`}
          checked={choices[conflict.key] === choice}
          disabled={working}
          onChange={() => setChoices({ ...choices, [conflict.key]: choice })}
        />
        <strong>{title}</strong>
        <small>{note}</small>
      </span>
      {side?.gone ? <p className="hint">Apagado neste lado.</p> : rows && rows.rows.length > 0 && <Side {...rows} equal />}
    </label>
  )
  return (
    <section className="register join" aria-label="Juntar versões">
      <header className="register-head">
        <div className="row">
          <h2>{received ? 'Receber' : `Trazer de ${from}`}</h2>
          <span className="hint">para {view.branch}</span>
          <div className="spacer" />
          <small>
            {done} de {conflicts.length} {conflicts.length === 1 ? 'escolhido' : 'escolhidos'}
          </small>
          <progress value={done} max={conflicts.length} aria-label="Escolhas feitas" />
        </div>
        <div className="note warn">
          <GitMerge size={16} aria-hidden />
          <p>
            <strong>{count(conflicts.length, 'item mudou', 'itens mudaram')} dos dois lados.</strong> Escolha qual versão vale.
            {joined.length > 0 && ` ${count(joined.length, 'outra mudança se junta sozinha', 'outras mudanças se juntam sozinhas')}.`}
          </p>
        </div>
      </header>
      <div className="versions-body narrow-list">
        <div className="change-list">
          <div className="scroll">
            <h3 className="list-title">
              Para escolher <small>{conflicts.length}</small>
            </h3>
            <ul>
              {conflicts.map((item) => (
                <li key={item.key} className={item === conflict ? 'on plain' : 'plain'}>
                  <button aria-current={item === conflict ? 'true' : undefined} onClick={() => setSelected(item.key)}>
                    <strong>{item.name}</strong>
                    <small>{CHANGE_LABEL[item.kind]}</small>
                  </button>
                  {choices[item.key] ? (
                    <Badge tone="ok">{answer(item)}</Badge>
                  ) : (
                    <Badge tone="aviso" icon={TriangleAlert}>
                      Falta escolher
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
            {joined.length > 0 && (
              <>
                <h3 className="list-title">
                  Juntam sozinhas <small>{joined.length}</small>
                </h3>
                <ul>
                  {joined.map(({ key, kind, name, how }) => (
                    <li key={key}>
                      <Check size={15} aria-hidden />
                      <span>
                        <strong>{name}</strong>
                        <small>{CHANGE_LABEL[kind]}</small>
                      </span>
                      <HowBadge how={how} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
        <div className="join-choice">
          <div key={conflict.key} className="scroll version-body" role="radiogroup" aria-label={`Versão de ${conflict.name} que fica`}>
            <div>
              <h2>{conflict.name}</h2>
              <small>
                {conflict.mine.gone || conflict.theirs.gone
                  ? 'Um lado apagou este item e o outro o mudou.'
                  : conflict.rows.length
                    ? 'As linhas marcadas são diferentes nas duas versões.'
                    : 'As duas versões são diferentes.'}
              </small>
            </div>
            {conflict.lines.length > 0 && (
              <details open={conflict.rows.length === 0}>
                <summary>
                  <ChevronRight size={14} aria-hidden /> O que muda da minha para {theirName}
                </summary>
                <ul className="what-changed">
                  {conflict.lines.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              </details>
            )}
            <div className="diff-two">
              {card('minha', 'Ficar com a minha', who(conflict.mine, view.branch!), conflict.mine, { rows: conflict.rows, side: 'before' })}
              {card('outra', `Ficar com ${theirName}`, who(conflict.theirs, received ? 'versão recebida' : from), conflict.theirs, {
                rows: conflict.rows,
                side: 'after',
              })}
            </div>
            {conflict.both &&
              card(
                'duas',
                'Ficar com as duas',
                `A que chegou continua neste ${CHANGE_LABEL[conflict.kind].toLowerCase()}, e a sua vira "${conflict.name}, minha versão".`,
              )}
          </div>
          <footer className="row wrap">
            <button className="primary" disabled={missing > 0 || working} onClick={() => conclude(choices)}>
              <Check size={14} aria-hidden /> {working ? view.working : 'Concluir'}
            </button>
            <button disabled={working} onClick={giveUp}>
              Desistir e voltar como estava
            </button>
            <small>
              {missing > 0 ? `${missing === 1 ? 'Falta 1 escolha' : `Faltam ${missing} escolhas`}. ` : ''}Nada muda no projeto até concluir.
            </small>
          </footer>
        </div>
      </div>
    </section>
  )
}
