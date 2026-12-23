import { Check, Cloud, History } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Commit, VersionsView } from '../../shared/versions'
import { messageOf, sentinel } from './bridge'
import type { Notice } from './App'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { ago } from './ui/time'
import { authorOf, VersionDetail } from './VersionDetail'

const PAGE = 100

/** As versões da branch atual, da mais nova à mais antiga. */
export function HistoryView({ view, notify }: { view: VersionsView; notify: (notice: Notice) => void }) {
  const [versions, setVersions] = useState<Commit[] | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState<string | null>(null)
  useEffect(() => {
    if (view.working) return
    sentinel.listVersions(limit).then(setVersions, (error) => notify({ kind: 'erro', text: messageOf(error) }))
  }, [view, limit])
  if (!versions) return <Skeleton />
  const version = versions.find(({ sha }) => sha === selected) ?? versions[0]
  if (!version)
    return <EmptyState Icon={History} title="Nenhuma versão ainda" text="Salve a primeira em Mudanças. Ela aparece aqui com o que mudou." />
  return (
    <div className="versions-body">
      <div className="change-list">
        <div className="scroll">
          <ul>
            {versions.map((item) => (
              <li key={item.sha} className={item === version ? 'on' : undefined}>
                {item.sent ? <Cloud size={15} aria-hidden /> : <Check size={15} aria-hidden />}
                <button aria-current={item === version ? 'true' : undefined} onClick={() => setSelected(item.sha)}>
                  <strong>{item.message}</strong>
                  <small>
                    {authorOf(item)}, {ago(item.at)}
                    {!item.sent && ', só neste computador'}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {versions.length >= limit && (
            <button className="link more" onClick={() => setLimit(limit + PAGE)}>
              Mostrar mais antigas
            </button>
          )}
        </div>
      </div>
      <div className="scroll">
        <VersionDetail version={version} />
      </div>
    </div>
  )
}
