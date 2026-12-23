import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ItemChange } from '../../shared/changes'
import type { Commit } from '../../shared/versions'
import { messageOf, sentinel } from './bridge'
import { HowBadge, ItemDiff, shortly } from './DiffView'
import { Skeleton } from './ui/EmptyState'
import { ago } from './ui/time'

export const authorOf = ({ mine, author }: Pick<Commit, 'mine' | 'author'>): string => (mine ? 'Você' : author || 'Alguém')

/** Itens que mudaram, cada um abrindo a comparação dele. */
export function ItemList({ items }: { items: ItemChange[] }) {
  return (
    <ul className="item-list">
      {items.map((item) => (
        <li key={item.key}>
          <details>
            <summary>
              <ChevronRight size={14} aria-hidden />
              <span>
                <strong>{item.name}</strong>
                <small>{shortly(item)}</small>
              </span>
              <HowBadge how={item.how} />
            </summary>
            <ItemDiff change={item} after="Depois" />
          </details>
        </li>
      ))}
    </ul>
  )
}

/** O que há dentro de uma versão salva. */
export function VersionDetail({ version }: { version: Commit }) {
  const [items, setItems] = useState<ItemChange[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    let current = true
    setItems(null)
    setProblem(null)
    sentinel.versionChanges(version.sha).then(
      (next) => current && setItems(next),
      (error) => current && setProblem(messageOf(error)),
    )
    return () => void (current = false)
  }, [version.sha])
  return (
    <div className="version-body">
      <div>
        <h2>{version.message}</h2>
        <small title={new Date(version.at).toLocaleString('pt-BR')}>
          {authorOf(version)}, {ago(version.at)}, {version.sent ? 'já no repositório' : 'só neste computador'}, código{' '}
          {version.sha.slice(0, 7)}
        </small>
      </div>
      {problem && <p className="error-text">{problem}</p>}
      {!items && !problem && <Skeleton />}
      {items && (items.length ? <ItemList items={items} /> : <p className="hint">Nenhum teste, tela, fluxo ou dado mudou nesta versão.</p>)}
    </div>
  )
}
