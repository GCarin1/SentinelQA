import { ChevronRight, ExternalLink, FlaskConical, Pencil, RotateCcw, Share2, Smartphone, Trash2, Ungroup, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { joinNames } from '../../shared/bug-template'
import { apiOf, originText, placeOf } from '../../shared/bug-list'
import { placeOf as whereRan } from '../../shared/browsers'
import { NETWORK_PHRASE } from '../../shared/condition'
import { passedOnRetry } from '../../shared/history'
import type { TestCase } from '../../shared/steps'
import { TRACKER_NAME, type TrackerId } from '../../shared/trackers'
import {
  BUG_STATUSES,
  BUG_STATUS_LABEL,
  SEVERITIES,
  SEVERITY_LABEL,
  type Bug,
  type BugItem,
  type BugChange,
  type BugStatus,
  type Settings,
  type Severity,
} from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { useTip } from './shortcuts'
import { BugForm, EvidenceFacts } from './BugForm'
import type { Retest } from './BugsPage'
import { ImageEditor } from './ImageEditor'
import { MarkButton, TEXT_NOTE, VIDEO_NOTE } from './ReportPanel'
import { confirmAction } from './ui/Dialog'
import { Menu, MenuItem } from './ui/Menu'
import { Prose } from './ui/Prose'
import { ago } from './ui/time'
import { Zoom } from './ui/Zoom'
import { canLeave } from './unsaved'

interface Props {
  bug: Bug
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** O teste ligado, quando ele ainda existe neste computador. */
  linked: TestCase | undefined
  retest: Retest | null
  /** Envio em andamento. Fica na página porque o detalhe é refeito a cada bug aberto. */
  sending: TrackerId | null
  setSending: (target: TrackerId | null) => void
  runRetest: (bugId: number, testId: number) => void
  endRetest: () => void
  testing: boolean
  browserBusy: boolean
  openPage: (url: string, notice: string) => void
  openApp: (bugId: number) => void
  openTest: (id: number) => void
  /** Abre os destinos dos bugs nas Configurações. */
  configure: () => void
  createTest: (goal: string, app?: string) => void
  /** Mostra só os bugs da mesma execução. */
  showRun: () => void
  change: (change: BugChange) => Promise<void>
  remove: () => void
  close: () => void
  checkLinks: () => void
  reload: () => Promise<void>
  /** Mostra o bug que nasceu de uma separação. */
  opened: (id: number) => void
  notify: (notice: Notice | null) => void
}

export function BugDetail({
  bug,
  settings,
  save,
  linked,
  retest,
  sending,
  setSending,
  runRetest,
  endRetest,
  testing,
  browserBusy,
  openPage,
  openApp,
  openTest,
  configure,
  createTest,
  showRun,
  change,
  remove,
  close,
  checkLinks,
  reload,
  opened,
  notify,
}: Props) {
  const tip = useTip()
  const [editing, setEditing] = useState(false)
  /** A edição foi aberta para preencher o que o agente deixou vazio. */
  const [completing, setCompleting] = useState(false)
  const { missing = [] } = bug
  const { evidence } = bug
  const { app } = evidence
  const fail = (error: unknown) => {
    const text = messageOf(error)
    notify({ kind: 'erro', text, ...(/ em Configurações\.$/.test(text) && { action: { label: 'Configurar', run: configure } }) })
  }
  const send = async (target: TrackerId) => {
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
      await reload()
    } catch (error) {
      fail(error)
    } finally {
      setSending(null)
    }
  }
  const exported = (work: Promise<string | null>, say: (file: string) => string) =>
    void work.then((file) => file && notify({ kind: 'ok', text: say(file) })).catch(fail)
  const suggestion: BugStatus = retest?.run?.ok ? 'validado' : 'aberto'
  const label = (status: BugStatus) => BUG_STATUS_LABEL[status].toLowerCase()
  const main = apiOf(bug)
  const calls = [...(evidence.request ? [evidence.request] : []), ...(evidence.apis ?? [])]

  const shots = <Shots bug={bug} report={bug} notify={notify} reload={reload} />
  const split = async (item: BugItem, index: number) => {
    if (!(await canLeave())) return
    const yes = await confirmAction({ title: `Separar "${item.title}"?`, text: `O item sai do bug ${bug.id} e vira um bug próprio, com o texto, as capturas e os endereços dele.`, action: 'Separar', safe: true })
    if (!yes) return
    try {
      const { id } = await sentinel.splitBug(bug.id, index)
      await reload()
      opened(id)
      notify({ kind: 'ok', text: `Item separado no bug ${id}.` })
    } catch (error) {
      fail(error)
      await reload()
    }
  }

  return (
    <section className="bug-detail scroll" aria-label={`Bug ${bug.id}`}>
      <header className="detail-head">
        <div className="row title">
          <h2>{bug.title}</h2>
          <div className="spacer" />
          <button className="icon" aria-label="Fechar o detalhe" {...tip('Fechar', 'fechar')} onClick={close}>
            <X size={16} />
          </button>
        </div>
        <div className="row wrap">
          <select
            aria-label="Severidade do bug"
            className={`severity ${bug.severity}`}
            value={bug.severity}
            onChange={({ target }) => void change({ severity: target.value as Severity })}
          >
            {SEVERITIES.toReversed().map((item) => (
              <option key={item} value={item}>
                {SEVERITY_LABEL[item]}
              </option>
            ))}
          </select>
          <select
            aria-label="Status do bug"
            value={bug.status}
            onChange={({ target }) => void change({ status: target.value as BugStatus })}
          >
            {BUG_STATUSES.map((item) => (
              <option key={item} value={item}>
                {BUG_STATUS_LABEL[item]}
              </option>
            ))}
          </select>
          <small title={new Date(bug.createdAt).toLocaleString('pt-BR')}>
            nº {bug.id}, {ago(bug.createdAt)}
          </small>
          {bug.origin ? (
            <button className="link origin" title="Mostrar só os bugs desta execução" onClick={showRun}>
              {originText(bug)}
            </button>
          ) : linked ? (
            <button className="link origin" title="Abrir o teste" onClick={() => openTest(linked.id)}>
              {originText(bug)}
            </button>
          ) : (
            <small>{originText(bug)}</small>
          )}
        </div>
        <div className="row wrap">
          {linked ? (
            <button
              className="primary"
              disabled={testing}
              title={`Executa o teste ${linked.id}, ${linked.name}`}
              onClick={() => runRetest(bug.id, linked.id)}
            >
              <RotateCcw size={14} aria-hidden /> Retestar
            </button>
          ) : app ? (
            <button
              className="primary"
              title="Abre no celular conectado o aplicativo em que o bug foi relatado, sem limpar os dados"
              onClick={() => void canLeave().then((yes) => yes && openApp(bug.id))}
            >
              <Smartphone size={14} aria-hidden /> Abrir aplicativo
            </button>
          ) : (
            <button
              className="primary"
              disabled={browserBusy || !/^https?:/i.test(evidence.pageUrl)}
              title="Abre no Navegador a página em que o bug foi relatado"
              onClick={async () => {
                if (!(await canLeave())) return
                const { width, height } = evidence.viewport
                openPage(
                  evidence.pageUrl,
                  `Página do bug ${bug.id} aberta. O relato foi feito em ${width} x ${height}. Confira e marque o status na página Bugs.`,
                )
              }}
            >
              <ExternalLink size={14} aria-hidden /> Abrir página
            </button>
          )}
          <button
            aria-pressed={editing}
            onClick={() => (editing ? void canLeave().then((yes) => yes && setEditing(false)) : (setCompleting(false), setEditing(true)))}
          >
            <Pencil size={14} aria-hidden /> {editing ? 'Voltar à leitura' : 'Editar'}
          </button>
          {!linked && (
            <button
              title="Leva o pedido pronto para a página Agente. Você confere antes de iniciar."
              onClick={() =>
                createTest(
                  `Crie um teste que reproduza o bug ${bug.id}, "${bug.title}", ${app ? `no aplicativo ${placeOf(bug)}` : `em ${evidence.pageUrl.split(/[?#]/)[0]}`}\n\n${bug.description}`,
                  app?.package,
                )
              }
            >
              <FlaskConical size={14} aria-hidden /> Criar teste
            </button>
          )}
          <Menu label="Exportar" icon={<Share2 size={14} aria-hidden />}>
            <MenuItem onClick={() => exported(sentinel.exportMarkdown(bug.id), (file) => `Exportado em ${file}`)}>
              Exportar Markdown
            </MenuItem>
            <MenuItem onClick={() => exported(sentinel.exportObsidian(bug.id), (file) => `Nota criada em ${file}`)}>
              Enviar para o Obsidian
            </MenuItem>
            {(['jira', 'businessmap'] as const).map((target) => (
              <MenuItem key={target} disabled={sending !== null} onClick={() => void send(target)}>
                Enviar para o {TRACKER_NAME[target]}
              </MenuItem>
            ))}
          </Menu>
          <Menu label="Mais">
            <MenuItem icon={<Trash2 size={14} aria-hidden />} danger onClick={remove}>
              Excluir
            </MenuItem>
          </Menu>
        </div>
        {sending && (
          <p className="hint" role="status">
            Enviando para o {TRACKER_NAME[sending]}.
          </p>
        )}
        {bug.links.length > 0 && (
          <p className="hint" aria-label="Itens criados">
            {bug.links.map((link) => (
              <button key={link.url} className="link" onClick={() => void sentinel.openLink(bug.id, link.url).catch(fail)}>
                {TRACKER_NAME[link.target]} {link.label}, {link.state ? link.state.name : new Date(link.createdAt).toLocaleDateString('pt-BR')}
              </button>
            ))}
            <button className="link" title="Pergunta ao Jira e ao Businessmap como estão os itens" onClick={checkLinks}>
              Atualizar status
            </button>
          </p>
        )}
        {retest && !retest.run && (
          <p className="hint" role="status">
            Executando o teste {retest.testId}. Acompanhe em Testes.
          </p>
        )}
        {retest?.run && (
          <div className="suggestion" role="group" aria-label="Resultado do reteste">
            <p>
              O teste {retest.run.ok ? 'passou' : 'falhou'} {passedOnRetry(retest.run) && `só na ${retest.run.attempts}ª tentativa `}no {whereRan(retest.run)}
              {retest.run.environment && `, em ${retest.run.environment}`}
              {retest.run.network && `, ${NETWORK_PHRASE[retest.run.network]}`}.{' '}
              {suggestion === bug.status ? `O bug continua ${label(bug.status)}.` : `Sugestão: marcar como ${label(suggestion)}.`}
            </p>
            {retest.run.message && <p className="hint">{retest.run.message}</p>}
            <div className="row wrap">
              {suggestion !== bug.status && (
                <button className="primary" onClick={() => void change({ status: suggestion })}>
                  Marcar como {label(suggestion)}
                </button>
              )}
              <button onClick={endRetest}>{suggestion === bug.status ? 'Fechar' : 'Deixar como está'}</button>
            </div>
          </div>
        )}
      </header>
      {!editing && shots}
      {!editing && app?.notice && <p className="hint">{app.notice}</p>}
      {editing ? (
        <BugForm
          initial={bug}
          settings={settings}
          save={save}
          ask={(note, ai) => sentinel.askBug(bug.id, note, ai)}
          saved
          complete={completing ? missing : undefined}
          submit={async ({ title, description, severity }) => {
            await sentinel.updateBug(bug.id, { title, description, severity })
            setEditing(false)
            await reload()
            notify({ kind: 'ok', text: `Bug ${bug.id} atualizado.` })
          }}
          submitLabel="Salvar alterações"
        />
      ) : (
        <section aria-label="Descrição">
          {missing.length > 0 && (
            <div className="note warn unfinished">
              <Pencil size={16} aria-hidden />
              <p>O agente não preencheu {joinNames(missing)}.</p>
              <button
                onClick={() => {
                  setCompleting(true)
                  setEditing(true)
                }}
              >
                Completar
              </button>
            </div>
          )}
          {bug.description.trim() ? (
            <Prose text={bug.description} />
          ) : (
            <p className="hint">Sem descrição. Use Editar para escrever ou pedir à IA.</p>
          )}
        </section>
      )}
      {editing && shots}
      {calls.length > 0 && (
        <details className="part" open={main !== null}>
          <summary>
            <ChevronRight size={14} aria-hidden />{' '}
            <span>{calls.length === 1 ? 'API relacionada' : `${calls.length} APIs relacionadas`}</span>{' '}
            <small>
              {placeOf({ evidence: { ...evidence, element: null, request: calls[0]! } })} {calls[0]!.status ?? 'sem resposta'}
            </small>
          </summary>
          <EvidenceFacts evidence={evidence} only="api" />
        </details>
      )}
      <details className="part">
        <summary>
          <ChevronRight size={14} aria-hidden /> <span>Dados técnicos</span>{' '}
          <small>
            {[
              app?.element?.locator ?? evidence.element?.selector,
              app?.crash && 'registro do fechamento',
              evidence.viewport.width > 0 && `${evidence.viewport.width} x ${evidence.viewport.height} px`,
              evidence.consoleErrors.length > 0 &&
                (evidence.consoleErrors.length === 1 ? '1 erro no console' : `${evidence.consoleErrors.length} erros no console`),
            ]
              .filter(Boolean)
              .join(', ')}
          </small>
        </summary>
        <EvidenceFacts evidence={evidence} only="tecnico" />
      </details>
      {bug.items.length > 0 && (
        <section className="items" aria-label="Itens deste bug">
          <h3>{bug.items.length === 1 ? 'Mais 1 item neste bug' : `Mais ${bug.items.length} itens neste bug`}</h3>
          {bug.items.map((item, index) => (
            <details key={item.createdAt} className="part">
              <summary>
                <ChevronRight size={14} aria-hidden />{' '}
                <span>
                  Item {index + 2}: {item.title}
                </span>{' '}
                <small>
                  <i className={`severity ${item.severity}`}>{SEVERITY_LABEL[item.severity]}</i>, {placeOf(item)}
                </small>
              </summary>
              <ItemBody bug={bug} item={item} notify={notify} reload={reload} split={() => void split(item, index)} />
            </details>
          ))}
        </section>
      )}
    </section>
  )
}

/** A captura escolhida em tamanho grande, com as outras ao lado. */
function Shots({ bug, report, notify, reload }: Pick<Props, 'bug' | 'notify' | 'reload'> & { report: Bug | BugItem }) {
  const { images } = report
  const [urls, setUrls] = useState<string[]>([])
  const [marking, setMarking] = useState<number | null>(null)
  const load = () => Promise.all(images.map(({ name }) => sentinel.bugImage(bug.id, name))).then(setUrls, () => setUrls([]))
  useEffect(() => void load(), [bug.id])
  const edited = marking === null ? undefined : images[marking]
  const others = images.filter((image) => image !== edited).map(({ label }) => label)
  const sent = [...new Set(bug.links.map(({ target }) => TRACKER_NAME[target]))]
  const [shown, setShown] = useState(0)
  const at = Math.min(shown, images.length - 1)
  const current = images[at]
  if (!current || !urls[at]) return null
  return (
    <div className="shots gallery">
      <figure>
        <Zoom key={at} className="shot" src={urls[at]} alt={current.label} />
        <figcaption className="row">
          <small>{current.label}</small>
          <MarkButton label={current.label} open={() => setMarking(at)} />
        </figcaption>
      </figure>
      {urls.length > 1 && (
        <div className="strip" role="group" aria-label="Capturas">
          {urls.map((url, index) => (
            <button
              key={index}
              aria-pressed={index === at}
              aria-label={`Mostrar: ${images[index]?.label}`}
              onClick={() => setShown(index)}
            >
              <img src={url} alt="" />
            </button>
          ))}
        </div>
      )}
      {marking !== null && edited && (
        <ImageEditor
          src={urls[marking]!}
          label={edited.label}
          notes={[
            ...(sent.length ? [`O que já foi enviado não muda: ${sent.join(', ')}.`] : []),
            'Arquivos já exportados também não mudam.',
            ...(others.length ? [`O mesmo dado pode estar em outra captura deste bug: ${others.join(', ')}.`] : []),
            ...(report.evidence.test ? [VIDEO_NOTE] : []),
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
            await Promise.all([load(), reload()])
            notify({ kind: 'ok', text: 'Captura trocada.' })
          }}
          close={() => setMarking(null)}
        />
      )}
    </div>
  )
}

/** Só carrega as capturas depois que a pessoa abre o item. */
function ItemBody({ bug, item, notify, reload, split }: Pick<Props, 'bug' | 'notify' | 'reload'> & { item: BugItem; split: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const details = body.current?.closest('details')
    const show = () => details?.open && setShown(true)
    details?.addEventListener('toggle', show)
    return () => details?.removeEventListener('toggle', show)
  }, [])
  return (
    <div className="item-body" ref={body}>
      {shown && <Shots bug={bug} report={item} notify={notify} reload={reload} />}
      {item.description.trim() ? <Prose text={item.description} /> : <p className="hint">Sem descrição.</p>}
      <EvidenceFacts evidence={item.evidence} />
      <div className="row">
        <button onClick={split}>
          <Ungroup size={14} aria-hidden /> Separar
        </button>
      </div>
    </div>
  )
}
