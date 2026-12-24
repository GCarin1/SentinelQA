import { Archive, Check, ChevronRight, CloudDownload, Ellipsis, ListChecks, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { CHANGE_LABEL, suggestMessage } from '../../shared/changes'
import type { Change, Commit, Discarded, VersionsView } from '../../shared/versions'
import { useOnce } from './bridge'
import { HowBadge, ItemDiff, shortly } from './DiffView'
import { confirmAction } from './ui/Dialog'
import { EmptyState } from './ui/EmptyState'
import { Menu, MenuItem } from './ui/Menu'
import { ago } from './ui/time'
import { authorOf, VersionDetail } from './VersionDetail'

interface Props {
  view: VersionsView
  changes: Change[]
  outgoing: Commit[]
  incoming: Commit[]
  discarded: Discarded[]
  /** Fica na página, para continuar ao voltar de outra aba. */
  message: string
  setMessage: (message: string) => void
  save: (keys: string[], message: string) => Promise<boolean>
  discard: (keys: string[]) => void
  restore: (id: string) => void
  openTest: (id: number) => void
}

/** O item, com tudo o que ele precisa ou, ao contrário, com tudo o que precisa dele. */
function together(changes: Change[], key: string, reverse: boolean): string[] {
  const found = new Set([key])
  for (const at of found)
    for (const change of changes) {
      if (reverse ? change.needs.includes(at) : change.key === at) {
        if (reverse) found.add(change.key)
        else change.needs.forEach((need) => found.add(need))
      }
    }
  return [...found]
}

export function ChangesView({ view, changes, outgoing, incoming, discarded, message, setMessage, save, discard, restore, openTest }: Props) {
  /** O que a pessoa tirou da versão. Uma mudança nova entra marcada. */
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set())
  const once = useOnce()
  const [selected, setSelected] = useState<string | null>(null)
  const chosen = changes.filter(({ key }) => !left.has(key))
  const nameOf = (key: string) => changes.find((change) => change.key === key)?.name ?? key
  const version = [...outgoing, ...incoming].find(({ sha }) => sha === selected)
  const change = version ? undefined : (changes.find(({ key }) => key === selected) ?? changes[0])
  const working = view.working !== null

  const toggle = (key: string, on: boolean) => {
    const next = new Set(left)
    for (const item of together(changes, key, !on)) on ? next.delete(item) : next.add(item)
    setLeft(next)
  }
  const drop = async (key: string) => {
    const keys = together(changes, key, true)
    const yes = await confirmAction({
      title: keys.length === 1 ? `Descartar a mudança em "${nameOf(key)}"?` : `Descartar ${keys.length} mudanças?`,
      text:
        keys.length === 1
          ? 'Ela volta a ser como na última versão salva. Uma cópia fica guardada por 30 dias neste computador.'
          : 'Os itens abaixo dependem uns dos outros e voltam juntos à última versão salva. Uma cópia fica guardada por 30 dias neste computador.',
      items: keys.length > 1 ? keys.map(nameOf) : undefined,
      action: keys.length === 1 ? 'Descartar mudança' : 'Descartar mudanças',
    })
    if (yes) discard(keys)
  }
  const saved = (list: Commit[], title: string, Icon: typeof Archive) =>
    list.length > 0 && (
      <section aria-label={title}>
        <h3 className="list-title">
          <Icon size={15} aria-hidden /> {title} <small>{list.length}</small>
        </h3>
        <ul>
          {list.map((item) => (
            <li key={item.sha} className={item.sha === selected ? 'on' : undefined}>
              {item.sent ? <CloudDownload size={15} aria-hidden /> : <Check size={15} aria-hidden />}
              <button aria-current={item.sha === selected ? 'true' : undefined} onClick={() => setSelected(item.sha)}>
                <strong>{item.message}</strong>
                <small>
                  {authorOf(item)}, {ago(item.at)}
                </small>
              </button>
              <ChevronRight size={15} aria-hidden />
            </li>
          ))}
        </ul>
      </section>
    )

  return (
    <div className="versions-body">
      <div className="change-list">
        <div className="scroll">
          <section aria-label="A salvar">
            <h3 className="list-title">
              {changes.length > 0 && (
                <input
                  type="checkbox"
                  aria-label="Escolher todas as mudanças"
                  ref={(box) => void (box && (box.indeterminate = chosen.length > 0 && chosen.length < changes.length))}
                  checked={chosen.length === changes.length}
                  onChange={({ target }) => setLeft(new Set(target.checked ? [] : changes.map(({ key }) => key)))}
                />
              )}
              A salvar <small>{changes.length ? `${chosen.length} de ${changes.length}` : 'nada mudou'}</small>
            </h3>
            <ul>
              {changes.map((item) => (
                <li key={item.key} className={item === change ? 'on' : undefined}>
                  <input
                    type="checkbox"
                    aria-label={`Incluir ${item.name}`}
                    checked={!left.has(item.key)}
                    onChange={({ target }) => toggle(item.key, target.checked)}
                  />
                  <button aria-current={item === change ? 'true' : undefined} onClick={() => setSelected(item.key)}>
                    <strong>{item.name}</strong>
                    <small>{shortly(item)}</small>
                  </button>
                  <HowBadge how={item.how} />
                </li>
              ))}
            </ul>
          </section>
          {saved(outgoing, 'Salvas, a enviar', Archive)}
          {saved(incoming, 'A receber', CloudDownload)}
          {discarded.length > 0 && (
            <details className="discarded">
              <summary>
                <ChevronRight size={14} aria-hidden /> Descartadas <small>{discarded.length}</small>
              </summary>
              <ul>
                {discarded.map(({ id, at, branch, names }) => (
                  <li key={id}>
                    <Trash2 size={15} aria-hidden />
                    <span>
                      <strong title={names.join(', ')}>{names.join(', ')}</strong>
                      <small>
                        Em {branch}, {ago(at)}
                      </small>
                    </span>
                    <button className="link" disabled={working} aria-label={`Restaurar ${names.join(', ')}`} onClick={() => restore(id)}>
                      <RotateCcw size={13} aria-hidden /> Restaurar
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        {changes.length > 0 && (
          <form
            className="save-version"
            onSubmit={(event) => {
              event.preventDefault()
              once(() =>
                save(
                  chosen.map(({ key }) => key),
                  message.trim() || suggestMessage(chosen),
                ).then((done) => done && setMessage('')),
              )
            }}
          >
            <label>
              O que mudou
              <textarea rows={2} value={message} placeholder={suggestMessage(chosen)} onChange={({ target }) => setMessage(target.value)} />
            </label>
            <div className="row">
              <button className="primary" disabled={working || !chosen.length}>
                <Archive size={14} aria-hidden /> Salvar versão
              </button>
              <button type="button" className="link" disabled={!chosen.length} onClick={() => setMessage(suggestMessage(chosen))}>
                <Sparkles size={13} aria-hidden /> Sugerir texto
              </button>
            </div>
            {!message.trim() && chosen.length > 0 && <small>Sem um texto seu, a versão leva o sugerido acima.</small>}
            <small>Salvar não envia nada: a versão (commit) fica neste computador.</small>
          </form>
        )}
      </div>
      <div className="scroll">
        {version ? (
          <VersionDetail version={version} />
        ) : change ? (
          <div className="version-body">
            <div className="row">
              <div>
                <h2>{change.name}</h2>
                <small>
                  {CHANGE_LABEL[change.kind]}
                  {change.place && ` em ${change.place}`}
                </small>
              </div>
              <span className="row">
                {change.test !== undefined && change.how !== 'apagado' && (
                  <button onClick={() => openTest(change.test!)}>
                    <ListChecks size={14} aria-hidden /> Abrir teste
                  </button>
                )}
                <Menu compact label={`Mais ações de ${change.name}`} icon={<Ellipsis size={15} aria-hidden />}>
                  <MenuItem danger disabled={working} icon={<Trash2 size={14} aria-hidden />} onClick={() => void drop(change.key)}>
                    Descartar mudança
                  </MenuItem>
                </Menu>
              </span>
            </div>
            {change.needs.length > 0 && <p className="hint">Precisa ir junto com {change.needs.map(nameOf).join(', ')}.</p>}
            <ItemDiff key={change.key} change={change} before="Na última versão" />
          </div>
        ) : (
          <EmptyState
            Icon={Check}
            title={outgoing.length ? 'Nada a salvar' : 'Tudo salvo'}
            text={
              outgoing.length
                ? 'As versões salvas ainda estão só neste computador. Envie quando quiser.'
                : 'O que você mudar nos testes aparece aqui, item por item, antes de virar uma versão.'
            }
          />
        )}
      </div>
    </div>
  )
}
