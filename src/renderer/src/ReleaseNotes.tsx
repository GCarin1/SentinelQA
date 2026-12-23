import { ChevronRight, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { VersionNotes } from '../../shared/notes'
import type { UpdateState } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { Badge } from './ui/Badge'
import { Prose } from './ui/Prose'
import { UpdateButton } from './UpdateBar'

/** O que mudou em cada versão, para ler antes de baixar. Layout provisório. */
export function ReleaseNotes({ update, notify }: { update: UpdateState | null; notify: (notice: Notice) => void }) {
  const [versions, setVersions] = useState<VersionNotes[] | null>(null)
  const [problem, setProblem] = useState('')
  const [round, setRound] = useState(0)
  useEffect(() => {
    let gone = false
    setVersions(null)
    setProblem('')
    sentinel.releaseNotes().then(
      (found) => gone || setVersions(found),
      (error) => gone || setProblem(messageOf(error)),
    )
    return () => void (gone = true)
    // A busca periódica pode achar uma versão com a página aberta.
  }, [round, update?.version])

  return (
    <section className="release-notes">
      <h2>Novidades</h2>
      {problem && (
        <>
          <p className="error-text" role="alert">
            {problem}
          </p>
          <div className="row">
            <button onClick={() => setRound(round + 1)}>
              <RefreshCw size={14} aria-hidden /> Tentar de novo
            </button>
          </div>
        </>
      )}
      {!versions && !problem && <p className="hint">Buscando as notas das versões</p>}
      {versions?.length === 0 && <p className="hint">Nenhuma versão publicada para este computador.</p>}
      {versions?.map(({ version, date, fresh, current, sections }) => (
        <article key={version} aria-label={`Versão ${version}`}>
          <header>
            <h3>{version}</h3>
            {fresh && <Badge tone="destaque">Disponível</Badge>}
            {current && <Badge tone="ok">Instalada</Badge>}
            <time dateTime={date}>{new Date(date).toLocaleDateString('pt-BR')}</time>
            <div className="spacer" />
            {update && version === update.version && update.status !== 'nenhuma' && <UpdateButton update={update} notify={notify} />}
          </header>
          {!sections.length && <p className="hint">Esta versão não tem notas.</p>}
          {sections.map(({ title, items }) => (
            <div key={title}>
              <h4>{title}</h4>
              {items.map((item, index) => {
                const head = (
                  <>
                    {item.area && <span className="area">{item.area}</span>} {item.title}
                  </>
                )
                return item.text ? (
                  <details key={index} open={fresh}>
                    <summary>
                      <ChevronRight size={14} aria-hidden /> {head}
                    </summary>
                    <Prose text={item.text} />
                  </details>
                ) : (
                  <p key={index}>{head}</p>
                )
              })}
            </div>
          ))}
        </article>
      ))}
    </section>
  )
}
