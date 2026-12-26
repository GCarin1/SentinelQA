import { Bug as BugIcon, ChevronRight, Eye, Layers, Search, Share2, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  apiOf,
  filterBugs,
  ORIGINS,
  originText,
  PENDING,
  placeOf,
  sortBugs,
  withoutParameters,
  type BugFilter,
} from '../../shared/bug-list'
import { suggestedMain } from '../../shared/bug-merge'
import { groupBugs, GROUPINGS, type Grouping } from '../../shared/bug-groups'
import type { TestCase, TestRun } from '../../shared/steps'
import {
  BUG_STATUSES,
  BUG_STATUS_LABEL,
  SEVERITIES,
  SEVERITY_LABEL,
  type Bug,
  type BugChange,
  type BugStatus,
  type Settings,
  type Severity,
} from '../../shared/types'
import { doneThere, TRACKER_NAME, type TrackerId } from '../../shared/trackers'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { useTip } from './shortcuts'
import { BugDetail } from './BugDetail'
import { Chips } from './ui/Chips'
import { confirmAction, Modal } from './ui/Dialog'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { useListKeys, useSelection } from './ui/list'
import { ago } from './ui/time'
import { canLeave, hasUnsaved } from './unsaved'

const STATUS_FILTERS: { id: BugFilter['status']; label: string }[] = [
  { id: PENDING, label: 'Pendentes' },
  { id: 'aberto', label: 'Abertos' },
  { id: 'corrigido', label: 'Corrigidos' },
  { id: 'validado', label: 'Validados' },
  { id: '', label: 'Todos' },
]
const NO_FILTER: BugFilter = { search: '', status: '', severity: '', origin: '', kind: '', run: null }

const GROUPING_KEY = 'bugs-agrupar'
const savedGrouping = (): Grouping | '' => {
  const saved = localStorage.getItem(GROUPING_KEY) ?? ''
  return Object.hasOwn(GROUPINGS, saved) ? (saved as Grouping) : ''
}

export interface Retest {
  bugId: number
  testId: number
  /** Null enquanto o teste roda. */
  run: TestRun | null
}

interface Props {
  goToBrowser: () => void
  selected: number | null
  select: (id: number | null) => void
  /** Execução de agente que a pessoa pediu para ver. */
  run: { id: string; name: string } | null
  showRun: (run: { id: string; name: string } | null) => void
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  retest: Retest | null
  runRetest: (bugId: number, testId: number) => void
  endRetest: () => void
  /** Já há teste em execução. */
  testing: boolean
  browserBusy: boolean
  openPage: (url: string, notice: string) => void
  openApp: (bugId: number) => void
  openTest: (id: number) => void
  configure: () => void
  createTest: (goal: string, app?: string) => void
  notify: (notice: Notice | null) => void
}

export function BugsPage({
  goToBrowser, selected,
  select,
  run,
  showRun,
  settings,
  save,
  retest,
  runRetest,
  endRetest,
  testing,
  browserBusy,
  openPage,
  openApp,
  openTest,
  configure,
  createTest,
  notify,
}: Props) {
  const tip = useTip()
  const [bugs, setBugs] = useState<Bug[] | null>(null)
  const [revision, setRevision] = useState(0)
  const [filter, setFilter] = useState<BugFilter>({ ...NO_FILTER, status: run ? '' : PENDING })
  /** O bug aberto por outra página, ou que acabou de mudar de status, continua na lista até a pessoa escolher outro. */
  const [kept, setKept] = useState(selected)
  const [grouping, setGrouping] = useState(savedGrouping)
  const [closed, setClosed] = useState<string[]>([])
  /** Bugs que a pessoa pediu para juntar, enquanto ela escolhe o principal. */
  const [joining, setJoining] = useState<Bug[] | null>(null)
  const [tests, setTests] = useState<TestCase[]>([])
  const [sending, setSending] = useState<Record<number, TrackerId | null>>({})
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () => sentinel.listBugs().then(setBugs).catch(fail)

  /** O que mudou no Jira e no Businessmap. Sem pedido, uma falha não vira aviso: a pessoa pode estar sem rede. */
  const checkLinks = async (asked: boolean) => {
    try {
      const result = await sentinel.checkLinks(asked)
      if (!result) return
      await load()
      if (!asked) return
      if (result.problems.length) fail(new Error(result.problems.join(' ')))
      else if (!result.checked) notify({ kind: 'erro', text: 'Nenhum item é do Jira ou do Businessmap configurado agora.', action: { label: 'Configurar', run: configure } })
      else notify({ kind: 'ok', text: result.checked === 1 ? 'Status de 1 item atualizado.' : `Status de ${result.checked} itens atualizado.` })
    } catch (error) {
      if (asked) fail(error)
    }
  }
  /** O bug aberto agora, para os avisos que chegam depois. */
  const shown = useRef<number | null>(null)
  useEffect(() => {
    void load().then(() => checkLinks(false))
    const stops = [
      // A IDE reescreveu o bug: o formulário recomeça com o texto novo, a não ser que a pessoa esteja editando.
      sentinel.on('bugChanged', (id) => {
        const busy = id === shown.current && hasUnsaved()
        void load().then(() => (busy ? undefined : setRevision((value) => value + (id === shown.current ? 1 : 0))))
        if (busy) notify({ kind: 'erro', text: `A IDE reescreveu o bug ${id}. Salvar agora troca o texto dela pelo seu.` })
      }),
      // Um agente ainda trabalha enquanto a página está aberta.
      sentinel.on('unseenBugs', () => void load()),
    ]
    return () => stops.forEach((stop) => stop())
  }, [])
  // O resultado de um teste pode mudar enquanto a página está aberta.
  useEffect(() => void sentinel.listTests().then(setTests, fail), [testing, retest?.run])

  const active: BugFilter = { ...filter, run: run?.id ?? null }
  const listed = sortBugs(filterBugs(bugs ?? [], active, kept))
  const groups = grouping ? groupBugs(listed, grouping) : [{ key: '', title: '', bugs: listed }]
  const ids = groups.flatMap((group) => (closed.includes(group.key) ? [] : group.bugs.map(({ id }) => id)))
  const { chosen, clear, all, toggle, toggleAll } = useSelection(ids)
  const bug = bugs?.find(({ id }) => id === selected) ?? null
  shown.current = bug?.id ?? null
  // Abrir é ver. O número na barra lateral é a fila do que falta.
  useEffect(() => {
    if (bug?.unseen) void sentinel.seeBugs([bug.id]).catch(fail)
  }, [bug?.id, bug?.unseen])

  const open = async (id: number) => {
    if (id === bug?.id || !(await canLeave())) return
    if (id !== kept) setKept(null)
    select(id)
  }
  const closeDetail = useListKeys({
    ids,
    opened: bug?.id ?? null,
    open,
    close: async () => {
      if (!(await canLeave())) return false
      select(null)
      return true
    },
    selectAll: all,
  })

  if (!bugs) return <Skeleton />
  if (bugs.length === 0) {
    return (
      <EmptyState
        Icon={BugIcon}
        title="Nenhum bug salvo"
        text='No Navegador, clique com o botão direito em um elemento, use "Relatar elemento" ou escolha uma requisição no painel Rede.'
      >
        <button className="primary" onClick={goToBrowser}>
          Abrir o Navegador
        </button>
      </EmptyState>
    )
  }
  const patch = (next: Partial<BugFilter>) => {
    if ('status' in next) setKept(null)
    setFilter({ ...filter, ...next })
  }
  const remove = async (removed: number[]) => {
    const one = removed.length === 1
    const yes = await confirmAction({
      title: one ? `Excluir o bug ${removed[0]}?` : `Excluir os ${removed.length} bugs selecionados?`,
      text: `${one ? 'O relato e as capturas dele serão apagados' : 'Os relatos e as capturas deles serão apagados'} deste computador. Itens já criados em outras ferramentas continuam lá.`,
      action: one ? 'Excluir bug' : `Excluir ${removed.length} bugs`,
    })
    if (!yes) return
    if (bug && removed.includes(bug.id)) select(null)
    await sentinel
      .deleteBugs(removed)
      .then(() => {
        if (removed === chosen) clear()
        notify({ kind: 'ok', text: one ? `Bug ${removed[0]} excluído.` : `${removed.length} bugs excluídos.` })
      })
      .catch(fail)
    await load()
  }
  const change = async (changed: number[], next: BugChange) => {
    try {
      await sentinel.changeBugs(changed, next)
      if (bug && changed.includes(bug.id)) setKept(bug.id)
      if (next.status && retest && changed.includes(retest.bugId)) endRetest()
      if (changed === chosen) clear()
      await load()
      const what = next.status ? BUG_STATUS_LABEL[next.status].toLowerCase() : `severidade ${SEVERITY_LABEL[next.severity!].toLowerCase()}`
      notify({ kind: 'ok', text: changed.length === 1 ? `Bug ${changed[0]}: ${what}.` : `${changed.length} bugs: ${what}.` })
    } catch (error) {
      fail(error)
    }
  }
  const join = async (main: number, ids: number[]) => {
    setJoining(null)
    // O detalhe de um bug que vai sair da lista não pode ficar aberto.
    if (bug && ids.includes(bug.id) && !(await canLeave())) return
    try {
      await sentinel.mergeBugs(main, ids.filter((id) => id !== main))
      clear()
      setKept(main)
      select(main)
      notify({ kind: 'ok', text: `${ids.length} bugs juntados no bug ${main}. Use Separar em um item para desfazer.` })
    } catch (error) {
      fail(error)
    }
    await load()
    setRevision((value) => value + 1)
  }
  const finished = bugs.filter(doneThere)
  const countOf = (status: BugFilter['status']) => filterBugs(bugs, { ...active, status }).length
  const unseen = bugs.filter((item) => item.unseen).map(({ id }) => id)
  /** O teste pode ter sido excluído, ou o bug pode ter vindo de outro computador. */
  const linked = bug?.evidence.test ? tests.find(({ id }) => id === bug.evidence.test!.id) : undefined
  /** Um resultado mais novo do teste, ou o teste excluído, tira a sugestão da tela. */
  const current = retest && (!retest.run || (linked && linked.lastRun?.startedAt === retest.run.startedAt))
  const filtered = Object.entries(filter).some(([key, value]) => value && !(key === 'status' && value === PENDING)) || run !== null

  return (
    <div className="register">
      {joining && <JoinDialog bugs={joining} join={(main) => void join(main, joining.map(({ id }) => id))} close={() => setJoining(null)} />}
      <header className="register-head">
        <div className="row">
          <h2>Bugs</h2>
          <label className="search">
            <Search size={14} aria-hidden />
            <input
              type="search"
              {...tip('Buscar', 'buscar')}
              aria-label="Buscar bugs"
              placeholder="Buscar título, número, página ou API"
              value={filter.search}
              onChange={({ target }) => patch({ search: target.value })}
            />
          </label>
          <div className="spacer" />
          {unseen.length > 0 && (
            <button onClick={() => void sentinel.seeBugs(unseen).catch(fail)}>
              <Eye size={14} aria-hidden /> Marcar {unseen.length} como {unseen.length === 1 ? 'visto' : 'vistos'}
            </button>
          )}
        </div>
        {finished.length > 0 && (
          <div className="suggestion" role="group" aria-label="Concluídos em outra ferramenta">
            <p>
              {finished.length === 1 ? `O bug ${finished[0]!.id} está aberto aqui, mas o item dele já foi concluído` : `${finished.length} bugs estão abertos aqui, mas os itens deles já foram concluídos`} no{' '}
              {[...new Set(finished.flatMap(({ links }) => links.filter(({ state }) => state?.done).map(({ target }) => TRACKER_NAME[target])))].join(' e no ')}.
            </p>
            <div className="row wrap">
              <button className="primary" onClick={() => void change(finished.map(({ id }) => id), { status: 'corrigido' })}>
                Marcar como {finished.length === 1 ? 'corrigido' : 'corrigidos'}
              </button>
              <button onClick={() => void sentinel.keepOpen(finished.map(({ id }) => id)).then(load, fail)}>Deixar como {finished.length === 1 ? 'está' : 'estão'}</button>
            </div>
          </div>
        )}
        {chosen.length > 0 ? (
          <div className="row wrap" role="group" aria-label="Bugs selecionados">
            <strong>{chosen.length === 1 ? '1 selecionado' : `${chosen.length} selecionados`}</strong>
            {chosen.length < ids.length && (
              <button className="link" onClick={all}>
                Marcar os {ids.length}
              </button>
            )}
            <button className="link" onClick={clear}>
              Limpar
            </button>
            <select
              aria-label="Mudar o status"
              value=""
              onChange={({ target: { value } }) => void change(chosen, { status: value as BugStatus })}
            >
              <option value="" disabled hidden>
                Status
              </option>
              {BUG_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {BUG_STATUS_LABEL[item]}
                </option>
              ))}
            </select>
            <select
              aria-label="Mudar a severidade"
              value=""
              onChange={({ target: { value } }) => void change(chosen, { severity: value as Severity })}
            >
              <option value="" disabled hidden>
                Severidade
              </option>
              {SEVERITIES.toReversed().map((item) => (
                <option key={item} value={item}>
                  {SEVERITY_LABEL[item]}
                </option>
              ))}
            </select>
            <button
              title="Uma pasta por bug, com o Markdown e as capturas"
              onClick={() =>
                void sentinel
                  .exportBugs(chosen)
                  .then(
                    (folder) =>
                      folder &&
                      notify({
                        kind: 'ok',
                        text: `${chosen.length === 1 ? '1 bug exportado' : `${chosen.length} bugs exportados`} em ${folder}`,
                      }),
                  )
                  .catch(fail)
              }
            >
              <Share2 size={14} aria-hidden /> Exportar
            </button>
            {chosen.length > 1 && (
              <button
                disabled={chosen.some((id) => sending[id])}
                title={chosen.some((id) => sending[id]) ? 'Espere o envio terminar' : 'Os relatos e as capturas ficam em um bug só'}
                onClick={() => setJoining(bugs.filter(({ id }) => chosen.includes(id)))}>
                <Layers size={14} aria-hidden /> Juntar em um
              </button>
            )}
            <button className="danger" onClick={() => void remove(chosen)}>
              <Trash2 size={14} aria-hidden /> Excluir
            </button>
          </div>
        ) : (
          <div className="row wrap">
            <Chips
              label="Filtrar por status"
              options={STATUS_FILTERS.map((item) => ({ ...item, count: countOf(item.id) }))}
              value={filter.status}
              change={(status) => patch({ status })}
            />
            {run && (
              <button
                className="run-filter"
                title={withoutParameters(run.name)}
                aria-label="Mostrar todas as execuções"
                onClick={() => showRun(null)}
              >
                <span>Execução: {withoutParameters(run.name)}</span> <X size={13} aria-hidden />
              </button>
            )}
            <div className="row selects">
              <select
                aria-label="Filtrar por severidade"
                value={filter.severity}
                onChange={({ target }) => patch({ severity: target.value as Severity | '' })}
              >
                <option value="">Toda severidade</option>
                {SEVERITIES.toReversed().map((item) => (
                  <option key={item} value={item}>
                    {SEVERITY_LABEL[item]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar por origem"
                value={filter.origin}
                onChange={({ target }) => patch({ origin: target.value as BugFilter['origin'] })}
              >
                <option value="">Toda origem</option>
                {Object.entries(ORIGINS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar por tipo"
                value={filter.kind}
                onChange={({ target }) => patch({ kind: target.value as BugFilter['kind'] })}
              >
                <option value="">Tela e API</option>
                <option value="tela">Só tela</option>
                <option value="api">Só API</option>
              </select>
              <select
                aria-label="Agrupar por"
                value={grouping}
                onChange={({ target }) => {
                  setGrouping(target.value as Grouping | '')
                  setClosed([])
                  localStorage.setItem(GROUPING_KEY, target.value)
                }}
              >
                <option value="">Sem grupos</option>
                {Object.entries(GROUPINGS).map(([id, label]) => (
                  <option key={id} value={id}>
                    Por {label.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </header>
      <div className={bug ? 'register-body open' : 'register-body'}>
        <div className="register-list scroll">
          {!bug && listed.length > 0 && (
            <div className="columns bug-row" aria-hidden>
              <span />
              <span />
              <span>Título</span>
              <span>Severidade</span>
              <span>Status</span>
              <span className="extra">Origem</span>
              <span className="extra">Página ou API</span>
              <span>Quando</span>
            </div>
          )}
          {listed.length === 0 && (
            <div className="empty">
              <p>{filtered || bugs.length === 0 ? 'Nenhum bug corresponde ao filtro.' : 'Todos os bugs estão validados.'}</p>
              <button
                onClick={() => {
                  setFilter(NO_FILTER)
                  showRun(null)
                }}
              >
                Mostrar todos
              </button>
            </div>
          )}
          <ul className="bug-list rows">
            {groups.flatMap(({ key, title, bugs: inside }) => {
              const members = inside.map(({ id }) => id)
              return [
                grouping && (
                  <li key={`g ${key}`} className="folder">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar o grupo ${title}`}
                      checked={members.every((id) => chosen.includes(id))}
                      disabled={closed.includes(key)}
                      onChange={() => toggleAll(members)}
                    />
                    <button
                      aria-expanded={!closed.includes(key)}
                      title={title}
                      onClick={() => setClosed(closed.includes(key) ? closed.filter((item) => item !== key) : [...closed, key])}
                    >
                      <ChevronRight size={14} aria-hidden />
                      <span>{title}</span>
                      <small>{inside.length}</small>
                    </button>
                  </li>
                ),
                ...(closed.includes(key) ? [] : inside).map((item) => (
                  <li key={item.id} className="bug-row">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar o bug ${item.id}`}
                      checked={chosen.includes(item.id)}
                      onChange={() => {}}
                      onClick={(event) => toggle(item.id, event)}
                    />
                    <button data-row={item.id} aria-current={item.id === bug?.id ? 'true' : undefined} onClick={() => void open(item.id)}>
                      <Thumb bug={item} />
                      <div className="what">
                        <strong className="title">
                          {item.title}
                          {item.items.length > 0 && ' '}
                          {item.items.length > 0 && <b className="count" title={`${item.items.length + 1} relatos neste bug`}>{item.items.length + 1} itens</b>}
                        </strong>
                        <small className="narrow">
                          <i className={`severity ${item.severity}`}>{SEVERITY_LABEL[item.severity]}</i>,{' '}
                          {BUG_STATUS_LABEL[item.status].toLowerCase()}, nº {item.id}
                        </small>
                        <small>
                          {item.unseen && <b className="new">Novo, </b>}
                          <span className="narrow">
                            {placeOf(item)}, {ago(item.createdAt)}
                          </span>
                          <span className="wide">nº {item.id}</span>
                          <span className="narrow few">, {placeOf(item)}</span>
                        </small>
                      </div>
                      <span className={`wide severity ${item.severity}`}>{SEVERITY_LABEL[item.severity]}</span>
                      <span className="wide">{BUG_STATUS_LABEL[item.status]}</span>
                      <small className="wide extra" title={originText(item)}>
                        {originText(item)}
                      </small>
                      <small className="wide extra place" title={placeOf(item)}>
                        {placeOf(item)}
                      </small>
                      <small className="wide">{ago(item.createdAt)}</small>
                    </button>
                  </li>
                )),
              ]
            })}
          </ul>
        </div>
        {bug && (
          <BugDetail
            key={`${bug.id}-${revision}`}
            bug={bug}
            settings={settings}
            save={save}
            linked={linked}
            retest={current && retest.bugId === bug.id ? retest : null}
            sending={sending[bug.id] ?? null}
            setSending={(target) => setSending((all) => ({ ...all, [bug.id]: target }))}
            runRetest={runRetest}
            endRetest={endRetest}
            testing={testing}
            browserBusy={browserBusy}
            openPage={openPage}
            openApp={openApp}
            openTest={(id) => void canLeave().then((yes) => yes && openTest(id))}
            configure={() => void canLeave().then((yes) => yes && configure())}
            createTest={(goal, app) => void canLeave().then((yes) => yes && createTest(goal, app))}
            showRun={() => {
              setFilter(NO_FILTER)
              if (bug.origin) showRun({ id: bug.origin.run, name: bug.origin.name })
            }}
            change={(next) => change([bug.id], next)}
            remove={() => void remove([bug.id])}
            close={() => void closeDetail()}
            checkLinks={() => void checkLinks(true)}
            reload={load}
            opened={(id) => {
              setKept(id)
              select(id)
            }}
            notify={notify}
          />
        )}
      </div>
    </div>
  )
}

/** Escolha do bug que fica com o número, o título e o status. */
function JoinDialog({ bugs, join, close }: { bugs: Bug[]; join: (main: number) => void; close: () => void }) {
  const [main, setMain] = useState(() => suggestedMain(bugs, SEVERITIES).id)
  return (
    <Modal title={`Juntar ${bugs.length} bugs em um?`} close={close}>
      <form
        className="join"
        onSubmit={(event) => {
          event.preventDefault()
          join(main)
        }}
      >
        <p className="hint">O principal mantém o número, o título e o status. Os outros viram itens dele, com o texto, as capturas e os endereços do Jira e do Businessmap, e saem da lista. Dá para separar depois.</p>
        <fieldset>
          <legend>Bug principal</legend>
          {bugs.map(({ id, title, severity }) => (
            <label key={id} className="check">
              <input type="radio" name="principal" checked={main === id} onChange={() => setMain(id)} />
              <span>
                nº {id}, {title} <small>{SEVERITY_LABEL[severity]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="row end">
          <button type="button" autoFocus onClick={close}>
            Cancelar
          </button>
          <button className="primary">Juntar em um</button>
        </div>
      </form>
    </Modal>
  )
}

/** A captura de um bug de tela ou o método e o status de um bug de API. Só é lida quando a linha aparece. */
function Thumb({ bug }: { bug: Bug }) {
  const [url, setUrl] = useState<string | null>(null)
  const box = useRef<HTMLSpanElement>(null)
  const api = apiOf(bug)
  useEffect(() => {
    if (api || !box.current) return
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      watcher.disconnect()
      // Uma captura apagada do disco deixa o espaço vazio.
      void sentinel.bugThumb(bug.id).then(setUrl, () => {})
    })
    watcher.observe(box.current)
    return () => watcher.disconnect()
  }, [bug])
  if (api) {
    const failed = api.status === null || api.status >= 400
    return (
      <span className="thumb api">
        {api.method} <b className={failed ? 'failed' : undefined}>{api.status ?? 'erro'}</b>
      </span>
    )
  }
  return (
    <span className="thumb" ref={box}>
      {url && <img src={url} alt="" />}
    </span>
  )
}
