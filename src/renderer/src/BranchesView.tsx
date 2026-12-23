import { CornerDownRight, Download, GitBranch, GitPullRequest, Info, MapPin, RefreshCw, Search, X } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import type { ItemChange } from '../../shared/changes'
import type { BranchView, VersionsView } from '../../shared/versions'
import { messageOf, sentinel } from './bridge'
import { HowBadge } from './DiffView'
import { Badge } from './ui/Badge'
import { Chips } from './ui/Chips'
import { Skeleton } from './ui/EmptyState'
import { ago } from './ui/time'

interface Props {
  view: VersionsView
  branches: BranchView[]
  switchTo: (name: string) => void
  bring: (name: string) => void
  review: () => void
  check: () => void
  link: (name: string, what: 'origem' | 'destino', other: string) => void
}

const ROW = 62
const WIDTH = 300
const PAD = 10
const DAY = 24 * 60 * 60 * 1000
const KEPT = ['main', 'master', 'develop']
const versions = (total: number) => (total === 1 ? '1 versão' : `${total} versões`)
const short = (iso: string | number) =>
  new Date(iso)
    .toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
    .replace(/ de |\./g, ' ')
    .trim()

type Row = BranchView & { depth: number; above: number | null }

/** Cada filha embaixo da mãe. A mais recente fica mais perto, para as linhas não se cruzarem. */
function ordered(list: BranchView[]): Row[] {
  const rows: Row[] = []
  const names = new Set(list.map(({ name }) => name))
  const add = (branch: BranchView, depth: number, above: number | null) => {
    const at = rows.push({ ...branch, depth, above }) - 1
    list
      .filter(({ parent }) => parent === branch.name)
      .sort((a, b) => (b.forkAt ?? '').localeCompare(a.forkAt ?? ''))
      .forEach((child) => add(child, depth + 1, at))
  }
  list.filter(({ parent }) => parent === null || !names.has(parent)).forEach((branch) => add(branch, 0, null))
  return rows
}

function Graph({ rows, selected }: { rows: Row[]; selected: string | undefined }) {
  const now = Date.now()
  const forks = rows
    .flatMap(({ forkAt, commits, parent }) => (parent ? [forkAt, commits[0]?.at] : []))
    .flatMap((at) => (at ? [Date.parse(at)] : []))
  const roots = rows.flatMap(({ commits }) => commits.slice(-12).map(({ at }) => Date.parse(at)))
  const first = Math.min(...(forks.length ? forks : roots), now - DAY)
  const start = first - (now - first) * 0.06
  const x = (at: string | number) => PAD + ((new Date(at).getTime() - start) / (now - start)) * (WIDTH - 2 * PAD)
  const y = (index: number) => index * ROW + ROW / 2
  return (
    <>
      <div className="graph-axis" aria-hidden>
        {[0.06, 0.37, 0.68].map((part) => (
          <span key={part}>{short(start + (now - start) * part)}</span>
        ))}
        <span>hoje</span>
      </div>
      <svg className="graph" width={WIDTH} height={rows.length * ROW} aria-hidden>
        {[...rows.entries()]
          .sort(([, a], [, b]) => Number(a.name === selected) - Number(b.name === selected))
          .map(([index, { name, commits, forkAt, above }]) => {
            const shown = commits.filter(({ at }) => Date.parse(at) >= start)
            const from = forkAt && above !== null ? x(Math.max(Date.parse(forkAt), start)) : null
            const begin = from ?? (shown[0] ? x(shown[0].at) : null)
            const end = shown.length ? Math.max(x(shown.at(-1)!.at), (from ?? 0) + 8) : from === null ? null : from + 14
            return (
              <g key={name} className={name === selected ? 'on' : undefined}>
                {from !== null && above !== null && (
                  <path d={`M${from} ${y(above)}V${y(index) - 7}Q${from} ${y(index)} ${from + 7} ${y(index)}`} />
                )}
                {begin !== null && end !== null && <path d={`M${from === null ? begin : from + 7} ${y(index)}H${Math.max(end, begin)}`} />}
                {shown.map(({ sha, at, sent }) => (
                  <circle
                    key={sha}
                    cx={Math.max(x(at), (from ?? 0) + 8)}
                    cy={y(index)}
                    r={sent ? 4 : 4.5}
                    className={sent ? undefined : 'local'}
                  />
                ))}
              </g>
            )
          })}
      </svg>
    </>
  )
}

export function BranchesView({ view, branches, switchTo, bring, review, check, link }: Props) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [explained, setExplained] = useState(() => localStorage.getItem('branch-explicada') === 'sim')
  const recent = (branch: BranchView) => branch.current || KEPT.includes(branch.name) || Date.now() - Date.parse(branch.at) < 30 * DAY
  const filters = [
    { label: 'Em uso', list: branches.filter(recent) },
    { label: 'Minhas', list: branches.filter(({ mine }) => mine) },
    { label: 'Paradas', list: branches.filter((branch) => !recent(branch)) },
    { label: 'Todas', list: branches },
  ]
  const text = search.trim().toLowerCase()
  const rows = ordered(text ? branches.filter(({ name }) => name.toLowerCase().includes(text)) : filters[filter]!.list)
  const branch = rows.find(({ name }) => name === selected) ?? rows.find(({ current }) => current) ?? rows[0]
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const buttons = [...event.currentTarget.querySelectorAll('button')]
    buttons[buttons.indexOf(document.activeElement as HTMLButtonElement) + step]?.focus()
  }
  return (
    <>
      <div className="branch-filters row wrap">
        <label className="search">
          <Search size={15} aria-hidden />
          <input
            type="search"
            aria-label="Buscar branch"
            placeholder="Buscar branch"
            value={search}
            onChange={({ target }) => setSearch(target.value)}
          />
        </label>
        <Chips
          label="Quais branches"
          options={filters.map(({ label, list }, index) => ({ id: String(index), label, count: list.length }))}
          value={text ? '' : String(filter)}
          change={(id) => {
            setSearch('')
            setFilter(Number(id))
          }}
        />
        <div className="spacer" />
        {view.remote && (
          <>
            <small>
              {view.problem ? 'Repositório fora de alcance' : view.checkedAt ? `Conferido ${ago(view.checkedAt)}` : 'Ainda não conferido'}
            </small>
            <button
              className="icon"
              aria-label="Conferir o repositório agora"
              title="Conferir agora"
              disabled={view.working !== null}
              onClick={check}
            >
              <RefreshCw size={15} aria-hidden />
            </button>
          </>
        )}
      </div>
      <div className="branches-body">
        <div className="scroll">
          {!explained && (
            <div className="note">
              <Info size={16} aria-hidden />
              <p>Branch é uma linha de trabalho separada: o que você muda em uma não aparece nas outras até ser juntado.</p>
              <button
                className="icon"
                aria-label="Fechar a explicação"
                onClick={() => {
                  localStorage.setItem('branch-explicada', 'sim')
                  setExplained(true)
                }}
              >
                <X size={15} aria-hidden />
              </button>
            </div>
          )}
          {rows.length === 0 ? (
            <p className="hint nothing">Nenhuma branch aqui.</p>
          ) : (
            <div className="branch-tree">
              <div className="tree-head" aria-hidden>
                <span>Branch, embaixo daquela em que nasceu</span>
                <span>Em relação à mãe</span>
              </div>
              <Graph rows={rows} selected={branch?.name} />
              <ul onKeyDown={move}>
                {rows.map((row) => (
                  <li key={row.name} className={row === branch ? 'on' : undefined}>
                    <button aria-current={row === branch ? 'true' : undefined} onClick={() => setSelected(row.name)}>
                      <span className="branch-name" style={{ paddingLeft: Math.min(row.depth, 5) * 22 }}>
                        {row.depth ? <CornerDownRight size={15} aria-hidden /> : <GitBranch size={15} aria-hidden />}
                        <span>
                          <strong>
                            <span title={row.name}>{row.name}</span>
                            {row.current && (
                              <Badge tone="destaque" icon={MapPin}>
                                Você está aqui
                              </Badge>
                            )}
                          </strong>
                          <small>
                            {row.mine ? 'Você' : row.author}, {ago(row.at)}
                            {row.parent && <span className="sr-only">, nasceu de {row.parent}</span>}
                          </small>
                        </span>
                      </span>
                      <small className="relation">
                        {row.parent && (
                          <>
                            {row.ahead} à frente,
                            <br />
                            {row.behind} atrás
                          </>
                        )}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="graph-legend" aria-hidden>
                <span>
                  <i /> versão salva
                </span>
                <span>
                  <i className="local" /> só neste computador
                </span>
              </p>
              <p className="hint nothing">À frente: versões que só ela tem. Atrás: versões da mãe que faltam nela.</p>
            </div>
          )}
        </div>
        {branch && (
          <BranchPanel
            key={branch.name}
            view={view}
            branch={branch}
            branches={branches}
            switchTo={switchTo}
            bring={bring}
            review={review}
            link={link}
          />
        )}
      </div>
    </>
  )
}

function BranchPanel({ view, branch, branches, switchTo, bring, review, link }: Omit<Props, 'check'> & { branch: BranchView }) {
  const [linking, setLinking] = useState<'origem' | 'destino' | null>(null)
  const [items, setItems] = useState<ItemChange[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const target = branch.target ?? branch.parent
  useEffect(() => {
    if (view.working || !target) return
    let current = true
    sentinel.branchChanges(branch.name).then(
      (next) => current && (setItems(next), setProblem(null)),
      (error) => current && setProblem(messageOf(error)),
    )
    return () => void (current = false)
  }, [view, target])
  const children = branches.filter(({ parent }) => parent === branch.name)
  const unsent = branch.commits.filter(({ sent }) => !sent).length
  const working = view.working !== null
  const options = branches.filter(({ name }) => name !== branch.name)
  const row = (label: string, what: 'origem' | 'destino', value: string | null, note: string, action: string) => (
    <div>
      <dt>{label}</dt>
      <dd>
        {linking === what ? (
          <select
            autoFocus
            aria-label={label}
            value={value ?? ''}
            onBlur={() => setLinking(null)}
            onChange={({ target: { value: other } }) => {
              setLinking(null)
              if (other) link(branch.name, what, other)
            }}
          >
            <option value="">Escolha</option>
            {options.map(({ name }) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        ) : (
          <>
            <strong>{value ?? 'nenhuma'}</strong>
            {note && <small>{note}</small>}
          </>
        )}
      </dd>
      {linking !== what && options.length > 0 && (
        <button className="link" disabled={working} aria-label={`${action}: ${label.toLowerCase()}`} onClick={() => setLinking(what)}>
          {action}
        </button>
      )}
    </div>
  )
  return (
    <aside className="scroll" aria-label={`Branch ${branch.name}`}>
      <div>
        <h2>{branch.name}</h2>
        <small>
          {branch.current ? 'Sua branch atual. ' : ''}Última versão {ago(branch.at)}
          {!branch.remote && ', só neste computador'}
          {!branch.local && ', só no repositório'}.
        </small>
      </div>
      <dl>
        {row(
          'Nasceu de',
          'origem',
          branch.parent,
          branch.parent ? [branch.forkAt && short(branch.forkAt), !branch.sure && 'provável'].filter(Boolean).join(', ') : '',
          'Corrigir',
        )}
        {row('Vai para', 'destino', branch.target, '', 'Mudar')}
        {branch.parent && (
          <>
            <div>
              <dt>À frente</dt>
              <dd>
                {versions(branch.ahead)}{' '}
                {unsent > 0 && <small>{unsent === 1 ? '1 ainda não enviada' : `${unsent} ainda não enviadas`}</small>}
              </dd>
            </div>
            <div>
              <dt>Atrás</dt>
              <dd>
                {versions(branch.behind)} de {branch.parent}
              </dd>
            </div>
          </>
        )}
        {children.length > 0 && (
          <div>
            <dt>{children.length === 1 ? 'Filha' : 'Filhas'}</dt>
            <dd>{children.map(({ name }) => name).join(', ')}</dd>
          </div>
        )}
      </dl>
      <div className="row wrap">
        {branch.current ? (
          <>
            {branch.parent && branch.behind > 0 && (
              <button disabled={working} onClick={() => bring(branch.parent!)}>
                <Download size={14} aria-hidden /> Trazer {branch.behind} de {branch.parent}
              </button>
            )}
            {view.remote?.github && branch.target && (
              <button disabled={working} title="Abre o pull request no GitHub" onClick={review}>
                <GitPullRequest size={14} aria-hidden /> Pedir revisão
              </button>
            )}
          </>
        ) : (
          <>
            <button className="primary" disabled={working} onClick={() => switchTo(branch.name)}>
              <GitBranch size={14} aria-hidden /> Trocar para esta branch
            </button>
            <button disabled={working} onClick={() => bring(branch.name)}>
              <Download size={14} aria-hidden /> Trazer para {view.branch}
            </button>
          </>
        )}
      </div>
      {target && (
        <section>
          <h3>O que muda em relação a {target}</h3>
          {problem ? (
            <p className="error-text">{problem}</p>
          ) : !items ? (
            <Skeleton />
          ) : items.length ? (
            <ul>
              {items.map(({ key, name, how }) => (
                <li key={key}>
                  <span title={name}>{name}</span> <HowBadge how={how} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">Nada de diferente.</p>
          )}
        </section>
      )}
      {branch.parent && !branch.sure && (
        <small>"Provável" quer dizer que o Git não guarda esse dado. O SentinelQA calculou pelo ponto em que as linhas se separam.</small>
      )}
    </aside>
  )
}
