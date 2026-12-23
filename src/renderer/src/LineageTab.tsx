import { ArrowRight, BookOpen, Bug as BugIcon, Copy, ListChecks, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ItemChange } from '../../shared/changes'
import type { TestCase } from '../../shared/steps'
import type { TestLineage, TestVersion, VersionsView } from '../../shared/versions'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { ItemDiff } from './DiffView'
import { Badge } from './ui/Badge'
import { confirmAction, Modal } from './ui/Dialog'
import { Skeleton } from './ui/EmptyState'
import { ago } from './ui/time'
import { authorOf } from './VersionDetail'

interface Props {
  test: TestCase
  bugs: { id: number; title: string }[]
  view: VersionsView | null
  notify: (notice: Notice | null) => void
  openTest: (id: number) => void
  openBug: (id: number) => void
  openVersions: () => void
}

const STATE = {
  igual: { tone: 'ok', text: 'Igual' },
  diferente: { tone: 'destaque', text: 'Diferente' },
  'nao-existe': { tone: 'neutro', text: 'Não existe' },
} as const

/** De onde o teste veio, a que está ligado e como mudou. */
export function LineageTab({ test, bugs, view, notify, openTest, openBug, openVersions }: Props) {
  const [lineage, setLineage] = useState<TestLineage | null>(null)
  const [comparing, setComparing] = useState<{ version: TestVersion; change: ItemChange | null } | null>(null)
  const [all, setAll] = useState(false)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  useEffect(() => {
    if (view?.working) return
    let current = true
    sentinel.testLineage(test.id).then((next) => current && setLineage(next), fail)
    return () => void (current = false)
  }, [test, view])
  if (!lineage) return <Skeleton />
  const { origin, copies, versions, unsaved, branches } = lineage
  const restore = async (version: TestVersion) => {
    if (
      unsaved.length > 0 &&
      !(await confirmAction({
        title: 'Trocar a mudança que ainda não foi salva?',
        text: 'Este teste tem uma mudança fora de uma versão, e a versão antiga entra no lugar dela. Uma cópia fica em Versões, em Descartadas, por 30 dias.',
        action: 'Trocar mesmo assim',
      }))
    )
      return
    try {
      await sentinel.restoreTestVersion(test.id, version.sha)
      setComparing(null)
      notify({ kind: 'ok', text: 'O teste voltou àquela versão, como uma mudança a salvar. O histórico continua inteiro.' })
    } catch (error) {
      fail(error)
    }
  }
  const rules = test.covers ?? []
  const shown = all ? branches : branches.slice(0, 6)
  return (
    <div className="lineage">
      <div className="lineage-map">
        <section aria-label="De onde veio">
          <small>De onde veio</small>
          {origin &&
            (origin.id === null ? (
              <span className="node">
                <Copy size={15} aria-hidden /> <strong>{origin.name}</strong> <small>Origem da cópia</small>
              </span>
            ) : (
              <button className="node" onClick={() => openTest(origin.id!)}>
                <Copy size={15} aria-hidden /> <strong>{origin.name}</strong> <small>Origem da cópia</small>
              </button>
            ))}
          {rules.map(({ doc, rule }) => (
            <span key={`${doc} ${rule}`} className="node">
              <BookOpen size={15} aria-hidden /> <strong>{rule}</strong> <small>Regra em {doc}</small>
            </span>
          ))}
          {!origin && !rules.length && <p className="hint">Criado do zero, sem regra ligada.</p>}
        </section>
        <ArrowRight size={16} aria-hidden />
        <span className="node me">
          <ListChecks size={15} aria-hidden /> <strong>{test.name}</strong> <small>Teste nº {test.id}</small>
        </span>
        <ArrowRight size={16} aria-hidden />
        <section aria-label="Ligados a ele">
          <small>Ligados a ele</small>
          {bugs.map(({ id, title }) => (
            <button key={id} className="node" onClick={() => openBug(id)}>
              <BugIcon size={15} aria-hidden /> <strong>{title}</strong> <small>Bug nº {id}</small>
            </button>
          ))}
          {copies.map(({ id, name }) => (
            <button key={id} className="node" onClick={() => openTest(id)}>
              <Copy size={15} aria-hidden /> <strong>{name}</strong> <small>Cópia deste</small>
            </button>
          ))}
          {!bugs.length && !copies.length && <p className="hint">Nenhum bug nem cópia.</p>}
        </section>
      </div>
      {view?.state !== 'pronto' ? (
        <p className="hint">
          As versões deste teste aparecem aqui quando o projeto guarda versões.{' '}
          <button className="link" onClick={openVersions}>
            Abrir Versões
          </button>
        </p>
      ) : (
        <div className="lineage-columns">
          <section aria-label="Versões deste teste">
            <h3>
              Versões deste teste <small>{versions.length === 1 ? '1 salva' : `${versions.length} salvas`}</small>
            </h3>
            <ol className="lineage-versions">
              {unsaved.length > 0 && (
                <li className="loose">
                  <div>
                    <strong>Mudança a salvar</strong>
                    <span>{unsaved.join('. ')}</span>
                    <small>Só neste computador</small>
                  </div>
                  <button className="link" onClick={openVersions}>
                    Ver em Versões
                  </button>
                </li>
              )}
              {versions.map((version) => (
                <li key={version.sha}>
                  <div>
                    <strong>{version.message}</strong>
                    <span>{version.lines.join('. ') || 'Nada mudou nos passos'}</span>
                    <small title={new Date(version.at).toLocaleString('pt-BR')}>
                      {authorOf(version)}, {ago(version.at)}
                    </small>
                  </div>
                  <button
                    className="link"
                    aria-label={`Comparar com ${version.message}`}
                    onClick={() =>
                      void sentinel.compareTestVersion(test.id, version.sha).then((change) => setComparing({ version, change }), fail)
                    }
                  >
                    Comparar
                  </button>
                </li>
              ))}
            </ol>
          </section>
          <section aria-label="Em outras branches">
            <h3>Em outras branches</h3>
            {branches.length ? (
              <ul>
                {shown.map(({ name, state }) => (
                  <li key={name}>
                    <span title={name}>{name}</span> <Badge tone={STATE[state].tone}>{STATE[state].text}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hint">O projeto só tem esta branch.</p>
            )}
            {branches.length > 6 && !all && (
              <button className="link" onClick={() => setAll(true)}>
                Ver as {branches.length - 6} restantes
              </button>
            )}
          </section>
        </div>
      )}
      {comparing && (
        <Modal wide title={comparing.version.message} close={() => setComparing(null)}>
          <p className="hint">
            {authorOf(comparing.version)}, {ago(comparing.version.at)}.{comparing.change && ' Comparada com o teste de agora.'}
          </p>
          {comparing.change ? (
            <div className="scroll compare">
              <ItemDiff change={comparing.change} before="Naquela versão" />
            </div>
          ) : (
            <p>O teste está igual a esta versão.</p>
          )}
          <div className="row end">
            <button onClick={() => setComparing(null)}>Fechar</button>
            {comparing.change && (
              <button className="primary" onClick={() => void restore(comparing.version)}>
                <RotateCcw size={14} aria-hidden /> Voltar a esta versão
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
