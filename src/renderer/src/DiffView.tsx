import { Minus, Pencil, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { CHANGE_LABEL, type DiffRow, type How, type ItemChange } from '../../shared/changes'
import { Badge } from './ui/Badge'
import { GherkinLine } from './ui/Gherkin'
import { Views } from './ui/Views'

const HOW = {
  novo: { tone: 'ok', Icon: Plus, text: 'Novo' },
  alterado: { tone: 'destaque', Icon: Pencil, text: 'Alterado' },
  apagado: { tone: 'erro', Icon: Minus, text: 'Apagado' },
} as const

export const HowBadge = ({ how }: { how: How }) => (
  <Badge tone={HOW[how].tone} icon={HOW[how].Icon}>
    {HOW[how].text}
  </Badge>
)

/** "Teste: Passo 3 alterado", em uma linha. */
export function shortly({ kind, lines }: Pick<ItemChange, 'kind' | 'lines'>): string {
  const more = lines.length - 1
  return `${CHANGE_LABEL[kind]}: ${lines[0] ?? 'sem detalhe'}${more > 0 ? ` e mais ${more}` : ''}`
}

type Mark = 'entrou' | 'saiu' | 'difere' | ''
const SIGN = { entrou: '+', saiu: '−', difere: '•', '': '' }
const SPOKEN = { entrou: 'Entrou: ', saiu: 'Saiu: ', difere: 'Diferente: ', '': '' }

function Line({ number, mark, text }: { number: number | null; mark: Mark; text: string | null }) {
  if (text === null) return <li className="gap" aria-hidden />
  return (
    <li className={mark || undefined}>
      <i>{number}</i>
      <s aria-hidden>{SIGN[mark]}</s>
      <span>
        {mark && <span className="sr-only">{SPOKEN[mark]}</span>}
        <GherkinLine text={text} />
      </span>
    </li>
  )
}

/** Numera cada lado por conta própria: uma linha que só existe em um não conta no outro. */
function numbered(rows: DiffRow[]) {
  let [left, right] = [0, 0]
  return rows.map((row) => ({ ...row, left: row.before === null ? null : ++left, right: row.after === null ? null : ++right }))
}

/** Um lado da comparação. No conflito, nenhum dos dois é o antigo. */
export function Side({ rows, side, equal }: { rows: DiffRow[]; side: 'before' | 'after'; equal?: boolean }) {
  const mark: Mark = equal ? 'difere' : side === 'before' ? 'saiu' : 'entrou'
  return (
    <ol className="diff-lines">
      {numbered(rows).map((row, index) => (
        <Line key={index} number={side === 'before' ? row.left : row.right} mark={row.changed ? mark : ''} text={row[side]} />
      ))}
    </ol>
  )
}

/** O que mudou em um item, com as duas versões. */
export function ItemDiff({ change, before = 'Antes', after = 'Agora' }: { change: ItemChange; before?: ReactNode; after?: ReactNode }) {
  const [together, setTogether] = useState(() => window.innerWidth < 1160 || change.how !== 'alterado')
  const { rows, lines } = change
  return (
    <div className="item-diff">
      {lines.length > 0 && (
        <ul className="what-changed">
          {lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      )}
      {rows.length > 0 && change.how === 'alterado' && (
        <div className="row">
          <Views
            label="Comparação"
            options={['Lado a lado', 'Juntos']}
            active={together ? 1 : 0}
            change={(index) => setTogether(index === 1)}
          />
        </div>
      )}
      {rows.length > 0 &&
        (together ? (
          <section className="diff-card">
            <ol className="diff-lines">
              {numbered(rows).flatMap((row, index) =>
                row.changed
                  ? [
                      row.before !== null && <Line key={`${index}a`} number={row.left} mark="saiu" text={row.before} />,
                      row.after !== null && <Line key={`${index}b`} number={row.right} mark="entrou" text={row.after} />,
                    ]
                  : [<Line key={index} number={row.right} mark="" text={row.after} />],
              )}
            </ol>
          </section>
        ) : (
          <div className="diff-two">
            <section className="diff-card">
              <header>{before}</header>
              <Side rows={rows} side="before" />
            </section>
            <section className="diff-card">
              <header>{after}</header>
              <Side rows={rows} side="after" />
            </section>
          </div>
        ))}
    </div>
  )
}
