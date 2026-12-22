import { Bug as BugIcon, ChevronRight, Flag, Plug, RotateCcw, Search, Square as SquareIcon, SquareCheck, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  BUG_STATUSES,
  BUG_STATUS_LABEL,
  SEVERITIES,
  SEVERITY_LABEL,
  type Bug,
  type BugStatus,
  type Settings,
  type Severity,
} from '../../shared/types'
import { groupBugs, GROUPINGS, type Grouping } from '../../shared/bug-groups'
import { TRACKER_NAME, type TrackerId } from '../../shared/trackers'
import { BROWSER_LABEL } from '../../shared/browsers'
import type { TestCase, TestRun } from '../../shared/steps'
import { IDE_PROMPT, type IdeTask } from '../../shared/ide'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { BugForm, EvidenceFacts } from './BugForm'
import { ImageEditor } from './ImageEditor'
import { MarkButton, TEXT_NOTE, VIDEO_NOTE } from './ReportPanel'
import { Badge, type Tone } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { Menu, MenuItem } from './ui/Menu'
import { Tabs } from './ui/Tabs'
import { canLeave, hasUnsaved } from './unsaved'
import { ago } from './ui/time'
import { Zoom } from './ui/Zoom'

const SEVERITY_TONE: Record<Severity, Tone> = { baixa: 'neutro', media: 'destaque', alta: 'aviso', critica: 'erro' }
const STATUS_TONE: Record<BugStatus, Tone> = { aberto: 'neutro', corrigido: 'andamento', validado: 'ok' }
/** O que ainda pede trabalho é o que a página mostra primeiro. */
const PENDING = 'pendentes'

const GROUPING_KEY = 'bugs-agrupar'
const savedGrouping = (): Grouping => {
  const saved = localStorage.getItem(GROUPING_KEY) ?? ''
  return Object.hasOwn(GROUPINGS, saved) ? (saved as Grouping) : 'execucao'
}

export interface Retest {
  bugId: number
  testId: number
  /** Null enquanto o teste roda. */
  run: TestRun | null
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

interface Props {
  selected: number | null
  select: (id: number) => void
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  ideTasks: IdeTask[]
  ideOnline: string[]
  openIde: () => void
  retest: Retest | null
  runRetest: (bugId: number, testId: number) => void
  endRetest: () => void
  /** Já há teste em execução. */
  testing: boolean
  browserBusy: boolean
  openPage: (url: string, notice: string) => void
  notify: (notice: Notice | null) => void
}

export function BugsPage({
  selected,
  select,
  settings,
  save,
  ideTasks,
  ideOnline,
  openIde,
  retest,
  runRetest,
  endRetest,
  testing,
  browserBusy,
  openPage,
  notify,
}: Props) {
  const ides = [...new Set(ideOnline)]
  const [bugs, setBugs] = useState<Bug[] | null>(null)
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [status, setStatus] = useState<BugStatus | typeof PENDING | ''>(PENDING)
  /** O bug aberto por outra página, ou que acabou de mudar de status, continua na lista até a pessoa escolher outro. */
  const [kept, setKept] = useState(selected)
  /** Novos nesta visita: continuam marcados até a pessoa sair da página. */
  const [fresh, setFresh] = useState<number[]>([])
  const [grouping, setGrouping] = useState<Grouping>(savedGrouping)
  const [closed, setClosed] = useState<string[]>([])
  /** Bugs marcados, ou null fora do modo de seleção. */
  const [marked, setMarked] = useState<number[] | null>(null)
  const [editing, setEditing] = useState(false)
  const [tests, setTests] = useState<TestCase[]>([])
  const [sending, setSending] = useState<TrackerId | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () =>
    sentinel
      .visitBugs()
      .then((list) => {
        setBugs(list)
        setFresh((known) => [...new Set([...known, ...list.filter(({ unseen }) => unseen).map(({ id }) => id)])])
      })
      .catch(fail)
  const send = async (bug: Bug, target: TrackerId) => {
    const previous = bug.links.findLast((link) => link.target === target)
    if (previous) {
      const again = await confirmAction({
        title: 'Criar outro item?',
        text: `O bug ${bug.id} já está no ${TRACKER_NAME[target]} (${previous.label}).`,
        action: 'Criar outro',
      })
      if (!again) return
    }
    setSending(target)
    try {
      const { link, warning } = await sentinel.sendBug(bug.id, target)
      const text = `Bug ${bug.id} criado no ${TRACKER_NAME[target]}: ${link.label}.`
      // Anexo recusado pede ação da pessoa, então o aviso fica até ser fechado.
      notify({ kind: warning && target === 'jira' ? 'erro' : 'ok', text: warning ? `${text} ${warning}` : text })
      await load()
    } catch (error) {
      fail(error)
    } finally {
      setSending(null)
    }
  }

  /** O bug aberto agora, para os avisos que chegam depois. */
  const shown = useRef<number | null>(null)
  useEffect(() => {
    void load()
    const stops = [
      // A IDE reescreveu o bug: o formulário recomeça com o texto novo, a não ser que a pessoa esteja editando.
      sentinel.on('bugChanged', (id) => {
        const busy = id === shown.current && hasUnsaved()
        void load().then(() => (busy ? undefined : setRevision((value) => value + (id === shown.current ? 1 : 0))))
        if (busy) notify({ kind: 'erro', text: `A IDE reescreveu o bug ${id}. Salvar agora troca o texto dela pelo seu.` })
      }),
      // Um agente ainda trabalha enquanto a página está aberta.
      sentinel.on('unseenBugs', (count) => count > 0 && void load()),
    ]
    return () => stops.forEach((stop) => stop())
  }, [])
  // O resultado de um teste pode mudar enquanto a página está aberta.
  useEffect(() => void sentinel.listTests().then(setTests, fail), [testing, retest?.run])

  if (!bugs) return <Skeleton />
  if (bugs.length === 0) {
    return (
      <EmptyState
        Icon={BugIcon}
        title="Nenhum bug salvo"
        text='No Navegador, clique com o botão direito em um elemento, use "Relatar elemento" ou escolha uma requisição no painel Rede.'
      />
    )
  }
  const listed = bugs.filter(
    (item) =>
      (!status || item.id === kept || (status === PENDING ? item.status !== 'validado' : item.status === status)) &&
      (!severity || item.severity === severity) &&
      plain(`${item.title} ${item.id}`).includes(plain(search.trim())),
  )
  const groups = groupBugs(listed, grouping)
  // Durante uma edição, um filtro não troca o bug aberto.
  const bug = (editing ? bugs : listed).find(({ id }) => id === selected) ?? groups[0]?.bugs[0]
  shown.current = bug?.id ?? null
  const open = async (id: number) => {
    if (id === bug?.id || !(await canLeave())) return
    setEditing(false)
    if (id !== kept) setKept(null)
    select(id)
  }
  const remove = async (ids: number[]) => {
    const one = ids.length === 1
    const yes = await confirmAction({
      title: one ? `Excluir o bug ${ids[0]}?` : `Excluir os ${ids.length} bugs selecionados?`,
      text: `${one ? 'O relato e as capturas dele serão apagados' : 'Os relatos e as capturas deles serão apagados'} deste computador. Itens já criados em outras ferramentas continuam lá.`,
      action: one ? 'Excluir bug' : `Excluir ${ids.length} bugs`,
    })
    if (!yes) return
    if (bug && ids.includes(bug.id)) setEditing(false)
    await sentinel
      .deleteBugs(ids)
      .then(() => {
        setMarked(null)
        notify({ kind: 'ok', text: one ? `Bug ${ids[0]} excluído.` : `${ids.length} bugs excluídos.` })
      })
      .catch(fail)
    await load()
  }
  const listedIds = listed.map(({ id }) => id)
  // Um filtro novo tira da seleção o que saiu da lista: nada que a pessoa não vê é apagado.
  const chosen = marked?.filter((id) => listedIds.includes(id)) ?? null
  const toggle = (ids: number[]) =>
    chosen &&
    setMarked(ids.every((id) => chosen.includes(id)) ? chosen.filter((id) => !ids.includes(id)) : [...new Set([...chosen, ...ids])])

  const changeStatus = async (id: number, next: BugStatus) => {
    try {
      await sentinel.setBugStatus(id, next)
      setKept(id)
      select(id)
      if (retest?.bugId === id) endRetest()
      await load()
      notify({ kind: 'ok', text: `Bug ${id}: ${BUG_STATUS_LABEL[next].toLowerCase()}.` })
    } catch (error) {
      fail(error)
    }
  }
  /** O teste pode ter sido excluído, ou o bug pode ter vindo de outro computador. */
  const linked = bug?.evidence.test && tests.find(({ id }) => id === bug.evidence.test!.id)
  /** Um resultado mais novo do teste, ou o teste excluído, tira a sugestão da tela. */
  const current = retest && (!retest.run || (linked && linked.lastRun?.startedAt === retest.run.startedAt))
  const mine = bug && retest?.bugId === bug.id && current ? retest : null
  const suggestion: BugStatus = mine?.run?.ok ? 'validado' : 'aberto'

  const task = ideTasks.find(({ bugId }) => bug && bugId === bug.id)
  const sendToIde = async (id: number, ide: string | null) => {
    try {
      await sentinel.addIdeTask(`Organize o texto do bug ${id}`, id, ide)
      await sentinel.copyText(IDE_PROMPT)
      notify({
        kind: 'ok',
        text: ides.length
          ? `Bug na fila da IDE${ide ? ` ${ide}` : ''}, e o pedido foi copiado. Cole no chat do agente dela: ele reescreve o título e o texto deste bug.`
          : 'Bug na fila da IDE, e o pedido foi copiado. Nenhuma IDE está em uso agora: conecte uma na página IDE e cole o pedido no chat do agente dela.',
      })
    } catch (error) {
      fail(error)
    }
  }

  return (
    <div className="bugs">
      <div className="list-pane">
        <header className="list-head">
          <div className="row">
            <h2>Bugs</h2>
            <span className="hint">{listed.length === bugs.length ? bugs.length : `${listed.length} de ${bugs.length}`}</span>
            <div className="spacer" />
            <button className="link" aria-pressed={marked !== null} onClick={() => setMarked(marked ? null : [])}>
              {marked ? 'Cancelar seleção' : 'Selecionar'}
            </button>
          </div>
          <label className="search">
            <Search size={14} aria-hidden />
            <input
              type="search"
              aria-label="Buscar bugs"
              placeholder="Buscar por título ou número"
              value={search}
              onChange={({ target }) => setSearch(target.value)}
            />
          </label>
          <select
            aria-label="Filtrar por severidade"
            value={severity}
            onChange={({ target }) => setSeverity(target.value as Severity | '')}
          >
            <option value="">Todas as severidades</option>
            {SEVERITIES.toReversed().map((item) => (
              <option key={item} value={item}>
                {SEVERITY_LABEL[item]} ({bugs.filter((saved) => saved.severity === item).length})
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por status"
            value={status}
            onChange={({ target }) => {
              setKept(null)
              setStatus(target.value as typeof status)
            }}
          >
            <option value={PENDING}>Não validados ({bugs.filter((saved) => saved.status !== 'validado').length})</option>
            <option value="">Todos os status</option>
            {BUG_STATUSES.map((item) => (
              <option key={item} value={item}>
                {BUG_STATUS_LABEL[item]} ({bugs.filter((saved) => saved.status === item).length})
              </option>
            ))}
          </select>
          <label className="grouping">
            Agrupar por
            <select
              value={grouping}
              onChange={({ target }) => {
                setGrouping(target.value as Grouping)
                setClosed([])
                localStorage.setItem(GROUPING_KEY, target.value)
              }}
            >
              {Object.entries(GROUPINGS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {chosen && (
            <div className="marking" role="group" aria-label="Bugs selecionados">
              <div className="row">
                <span>{chosen.length === 1 ? '1 selecionado' : `${chosen.length} selecionados`}</span>
                <button className="link" onClick={() => toggle(listedIds)}>
                  {chosen.length === listed.length ? 'Desmarcar todos' : 'Marcar todos'}
                </button>
              </div>
              <button className="danger" disabled={!chosen.length} onClick={() => void remove(chosen)}>
                <Trash2 size={14} aria-hidden /> Excluir
              </button>
            </div>
          )}
        </header>
        <ul className="bug-list scroll">
          {groups.flatMap(({ key, title, bugs: inside }) => {
            const ids = inside.map(({ id }) => id)
            const all = chosen !== null && ids.every((id) => chosen.includes(id))
            return [
              <li key={`g ${key}`} className="folder">
                <button
                  aria-expanded={!closed.includes(key)}
                  title={title}
                  onClick={() => setClosed(closed.includes(key) ? closed.filter((item) => item !== key) : [...closed, key])}
                >
                  <ChevronRight size={14} aria-hidden />
                  <span>{title}</span>
                  <small>{inside.length}</small>
                </button>
                {chosen && (
                  <button className="icon" aria-pressed={all} aria-label={`Selecionar o grupo ${title}`} onClick={() => toggle(ids)}>
                    {all ? <SquareCheck size={15} aria-hidden /> : <SquareIcon size={15} aria-hidden />}
                  </button>
                )}
              </li>,
              ...(closed.includes(key) ? [] : inside).map((item) => (
                <li key={item.id}>
                  <button
                    aria-current={!chosen && item.id === bug?.id ? 'true' : undefined}
                    aria-pressed={chosen ? chosen.includes(item.id) : undefined}
                    onClick={() => (chosen ? toggle([item.id]) : void open(item.id))}
                  >
                    <i className={`edge ${item.severity}`} aria-hidden />
                    {chosen && (chosen.includes(item.id) ? <SquareCheck size={15} aria-hidden /> : <SquareIcon size={15} aria-hidden />)}
                    <div>
                      <span>{item.title}</span>
                      <small>
                        {fresh.includes(item.id) && <b className="new">Novo, </b>}
                        {BUG_STATUS_LABEL[item.status]}, {SEVERITY_LABEL[item.severity].toLowerCase()}, nº {item.id}, {ago(item.createdAt)}
                      </small>
                    </div>
                  </button>
                </li>
              )),
            ]
          })}
        </ul>
      </div>
      {!bug ? (
        <div className="empty">
          <p>{status === PENDING && !search && !severity ? 'Todos os bugs estão validados.' : 'Nenhum bug corresponde ao filtro.'}</p>
          <button
            onClick={() => {
              setSearch('')
              setSeverity('')
              setStatus('')
            }}
          >
            Mostrar todos
          </button>
        </div>
      ) : (
        <section className="bug-detail scroll" key={`${bug.id}-${revision}`}>
          <header className="detail-head">
            <div className="row title">
              <h2>{bug.title}</h2>
              <Badge tone={SEVERITY_TONE[bug.severity]} icon={Flag}>
                {SEVERITY_LABEL[bug.severity]}
              </Badge>
              <Badge tone={STATUS_TONE[bug.status]}>{BUG_STATUS_LABEL[bug.status]}</Badge>
              <div className="spacer" />
              <Menu label="Mais">
                {(ides.length > 1 ? ides : [null]).map((ide) => (
                  <MenuItem key={ide} icon={<Plug size={14} aria-hidden />} onClick={() => void sendToIde(bug.id, ide)}>
                    {ide ? `Enviar para ${ide}` : 'Enviar para a IDE'}
                  </MenuItem>
                ))}
                <MenuItem icon={<Trash2 size={14} aria-hidden />} danger onClick={() => void remove([bug.id])}>
                  Excluir
                </MenuItem>
              </Menu>
            </div>
            <p className="hint">
              Bug {bug.id}, relatado em {new Date(bug.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}, em{' '}
              {bug.evidence.pageTitle || bug.evidence.pageUrl}
            </p>
            <div className="row wrap">
              <label className="inline">
                Status
                <select
                  aria-label="Status do bug"
                  value={bug.status}
                  onChange={({ target }) => void changeStatus(bug.id, target.value as BugStatus)}
                >
                  {BUG_STATUSES.map((item) => (
                    <option key={item} value={item}>
                      {BUG_STATUS_LABEL[item]}
                    </option>
                  ))}
                </select>
              </label>
              {linked ? (
                <button
                  disabled={testing}
                  title={`Executa o teste ${linked.id}, ${linked.name}`}
                  onClick={() => runRetest(bug.id, linked.id)}
                >
                  <RotateCcw size={14} aria-hidden /> Retestar
                </button>
              ) : (
                <button
                  disabled={browserBusy || !/^https?:/i.test(bug.evidence.pageUrl)}
                  title="Abre no Navegador a página em que o bug foi relatado"
                  onClick={async () => {
                    if (!(await canLeave())) return
                    const { width, height } = bug.evidence.viewport
                    openPage(
                      bug.evidence.pageUrl,
                      `Página do bug ${bug.id} aberta. O relato foi feito em ${width} x ${height}. Confira e marque o status na página Bugs.`,
                    )
                  }}
                >
                  <RotateCcw size={14} aria-hidden /> Retestar
                </button>
              )}
            </div>
            {mine && !mine.run && (
              <p className="hint" role="status">
                Executando o teste {mine.testId}. Acompanhe em Testes.
              </p>
            )}
            {mine?.run && (
              <div className="suggestion" role="group" aria-label="Resultado do reteste">
                <p>
                  O teste {mine.run.ok ? 'passou' : 'falhou'} no {BROWSER_LABEL[mine.run.browser]}
                  {mine.run.environment && `, em ${mine.run.environment}`}.{' '}
                  {suggestion === bug.status
                    ? `O bug continua ${BUG_STATUS_LABEL[bug.status].toLowerCase()}.`
                    : `Sugestão: marcar como ${BUG_STATUS_LABEL[suggestion].toLowerCase()}.`}
                </p>
                {mine.run.message && <p className="hint">{mine.run.message}</p>}
                <div className="row wrap">
                  {suggestion !== bug.status && (
                    <button className="primary" onClick={() => void changeStatus(bug.id, suggestion)}>
                      Marcar como {BUG_STATUS_LABEL[suggestion].toLowerCase()}
                    </button>
                  )}
                  <button onClick={endRetest}>{suggestion === bug.status ? 'Fechar' : 'Deixar como está'}</button>
                </div>
              </div>
            )}
            {task && (
              <p className="hint">
                Texto pedido à IDE{(task.takenBy ?? task.target) && ` (${task.takenBy ?? task.target})`}:{' '}
                {
                  {
                    fila: 'esperando você falar com o agente dela',
                    andamento: 'em andamento',
                    concluida: 'concluído',
                    falhou: 'não concluído',
                  }[task.state]
                }
                .{' '}
                <button className="link" onClick={() => void canLeave().then((yes) => yes && openIde())}>
                  Ver na página IDE
                </button>
              </p>
            )}
          </header>
          <Tabs
            label="Partes do bug"
            tabs={[
              {
                title: 'Relato',
                content: (
                  <div className="with-shots">
                    <BugForm
                      initial={bug}
                      settings={settings}
                      save={save}
                      ask={(note, ai) => sentinel.askBug(bug.id, note, ai)}
                      onEditing={(on) => {
                        setEditing(on)
                        if (on) select(bug.id)
                      }}
                      submit={async ({ title, description, severity }) => {
                        await sentinel.updateBug(bug.id, { title, description, severity })
                        await load()
                        notify({ kind: 'ok', text: `Bug ${bug.id} atualizado.` })
                      }}
                      submitLabel="Salvar alterações"
                    />
                    <Shots bug={bug} notify={notify} />
                  </div>
                ),
              },
              { title: 'Evidências', content: <EvidenceFacts evidence={bug.evidence} /> },
              {
                title: 'Exportar',
                content: (
                  <div className="exports" role="group" aria-label="Exportar">
                    <p className="hint">Usa o texto salvo do bug.</p>
                    <div className="row wrap">
                      <button
                        onClick={() =>
                          sentinel
                            .exportMarkdown(bug.id)
                            .then((file) => file && notify({ kind: 'ok', text: `Exportado em ${file}` }))
                            .catch(fail)
                        }
                      >
                        Exportar Markdown
                      </button>
                      <button
                        onClick={() =>
                          sentinel
                            .exportObsidian(bug.id)
                            .then((file) => notify({ kind: 'ok', text: `Nota criada em ${file}` }))
                            .catch(fail)
                        }
                      >
                        Enviar para o Obsidian
                      </button>
                      {(['jira', 'businessmap'] as const).map((target) => (
                        <button key={target} disabled={sending !== null} onClick={() => void send(bug, target)}>
                          {sending === target ? 'Enviando' : `Enviar para o ${TRACKER_NAME[target]}`}
                        </button>
                      ))}
                    </div>
                    {bug.links.map((link) => (
                      <p key={link.url}>
                        {TRACKER_NAME[link.target]} {link.label}, {new Date(link.createdAt).toLocaleDateString('pt-BR')}
                        <button className="link" onClick={() => sentinel.openLink(bug.id, link.url).catch(fail)}>
                          Abrir
                        </button>
                      </p>
                    ))}
                  </div>
                ),
              },
            ]}
          />
        </section>
      )}
    </div>
  )
}

function Shots({ bug, notify }: { bug: Bug; notify: Props['notify'] }) {
  const [urls, setUrls] = useState<string[]>([])
  const [marking, setMarking] = useState<number | null>(null)
  const load = () => Promise.all(bug.images.map(({ name }) => sentinel.bugImage(bug.id, name))).then(setUrls, () => setUrls([]))
  useEffect(() => void load(), [bug.id])
  const edited = marking === null ? undefined : bug.images[marking]
  const others = bug.images.filter((image) => image !== edited).map(({ label }) => label)
  const sent = [...new Set(bug.links.map(({ target }) => TRACKER_NAME[target]))]
  return (
    <div className="shots">
      {urls.map((url, index) => (
        <figure key={index}>
          <Zoom className="shot" src={url} alt={bug.images[index]?.label ?? 'Captura'} />
          <MarkButton label={bug.images[index]?.label ?? 'Captura'} open={() => setMarking(index)} />
        </figure>
      ))}
      {marking !== null && edited && (
        <ImageEditor
          src={urls[marking]!}
          label={edited.label}
          notes={[
            ...(sent.length ? [`O que já foi enviado não muda: ${sent.join(', ')}.`] : []),
            'Arquivos já exportados também não mudam.',
            ...(others.length ? [`O mesmo dado pode estar em outra captura deste bug: ${others.join(', ')}.`] : []),
            ...(bug.evidence.test ? [VIDEO_NOTE] : []),
            TEXT_NOTE,
          ]}
          save={async (dataUrl, covers) => {
            const yes = await confirmAction({
              title: 'Trocar a captura deste bug?',
              text: 'A imagem anterior será apagada e não dá para recuperar.',
              action: 'Trocar captura',
            })
            if (!yes) return false
            await sentinel.replaceBugImage(bug.id, edited.name, dataUrl, covers)
            await load()
            notify({ kind: 'ok', text: 'Captura trocada.' })
          }}
          close={() => setMarking(null)}
        />
      )}
    </div>
  )
}
