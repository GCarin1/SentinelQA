import {
  Archive,
  ArrowRight,
  ChevronDown,
  Cloud,
  CloudOff,
  Download,
  GitBranch,
  GitBranchPlus,
  GitPullRequest,
  History,
  Info,
  PencilLine,
  RefreshCw,
  Search,
  TriangleAlert,
} from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { suggestMessage } from '../../shared/changes'
import { syncLabel, type BranchView, type Change, type Commit, type Discarded, type VersionsView } from '../../shared/versions'
import type { Notice } from './App'
import { BranchesView } from './BranchesView'
import { isMac, messageOf, sentinel } from './bridge'
import { ChangesView } from './ChangesView'
import { HistoryView } from './HistoryView'
import { JoinView } from './JoinView'
import { PublishDialog } from './PublishDialog'
import { confirmAction, Modal } from './ui/Dialog'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { ago } from './ui/time'
import { Views } from './ui/Views'
import { authorOf } from './VersionDetail'

interface Props {
  view: VersionsView | null
  notify: (notice: Notice | null) => void
  openTest: (id: number) => void
}

const TABS = ['Mudanças', 'Branches', 'Histórico']
const plural = (count: number, one: string, many: string) => (count === 1 ? `1 ${one}` : `${count} ${many}`)

/** O que mudou, em qual linha de trabalho e o que falta enviar ou receber. */
export function VersionsPage({ view, notify, openTest }: Props) {
  const [tab, setTab] = useState(0)
  const [changes, setChanges] = useState<Change[] | null>(null)
  const [outgoing, setOutgoing] = useState<Commit[]>([])
  const [incoming, setIncoming] = useState<Commit[]>([])
  const [branches, setBranches] = useState<BranchView[]>([])
  const [discarded, setDiscarded] = useState<Discarded[]>([])
  const [publishing, setPublishing] = useState(false)
  const [creating, setCreating] = useState(false)
  /** Branch para a qual a pessoa quer ir com mudanças por salvar. */
  const [leaving, setLeaving] = useState<string | null>(null)
  /** O que continua depois de a pessoa dizer quem ela é. */
  const [signing, setSigning] = useState<(() => void) | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const ready = view?.state === 'pronto'

  const [message, setMessage] = useState('')
  /** Fora de uma branch, só dá para escolher uma. */
  const loose = view?.state === 'ocupado' && !view.branch
  useEffect(() => {
    if (loose) sentinel.listBranches().then(setBranches, fail)
    if (!ready || view.working) return
    let current = true
    Promise.all([
      sentinel.listChanges(),
      view.ahead || !view.published ? sentinel.listOutgoing() : [],
      view.behind ? sentinel.listIncoming() : { versions: [] },
      sentinel.listBranches(),
      sentinel.listDiscarded(),
    ]).then(
      ([nextChanges, nextOutgoing, { versions }, nextBranches, nextDiscarded]) => {
        if (!current) return
        setChanges(nextChanges)
        setOutgoing(nextOutgoing)
        setIncoming(versions)
        setBranches(nextBranches)
        setDiscarded(nextDiscarded)
      },
      (error) => current && fail(error),
    )
    return () => void (current = false)
  }, [view])

  /** Devolve true quando deu certo. */
  const act = async (work: () => Promise<unknown>, text?: string): Promise<boolean> => {
    try {
      await work()
      notify(text ? { kind: 'ok', text } : null)
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }
  const signed = (work: () => void) => (view?.author ? work() : setSigning(() => work))
  const join = (work: () => Promise<'pronto' | 'conflito'>, text: string) =>
    signed(
      () =>
        void work().then((result) => {
          if (result === 'pronto') notify({ kind: 'ok', text })
          else setTab(0)
        }, fail),
    )
  const sync = () => join(() => sentinel.syncVersions(), 'Tudo em dia com o repositório.')
  const bring = (name: string) => join(() => sentinel.bringBranch(name), `As mudanças de ${name} estão aqui.`)
  const review = () => void act(() => sentinel.requestReview(), 'A comparação abriu no navegador.')
  const switchTo = (name: string) => {
    if (view?.changes) setLeaving(name)
    else void act(() => sentinel.switchBranch(name, false), `Você está em ${name}.`)
  }

  const dialogs = (
    <>
      {signing && (
        <AuthorDialog
          author={view?.author ?? null}
          close={() => setSigning(null)}
          done={() => {
            setSigning(null)
            signing()
          }}
        />
      )}
      {publishing && (
        <PublishDialog
          close={() => setPublishing(false)}
          done={() => {
            setPublishing(false)
            notify({ kind: 'ok', text: 'Projeto ligado ao repositório.' })
          }}
        />
      )}
      {creating && (
        <NameDialog
          from={view?.branch ?? ''}
          unsaved={view?.changes ?? 0}
          close={() => setCreating(false)}
          done={(name) => {
            setCreating(false)
            notify({ kind: 'ok', text: `Branch ${name} criada. Você está nela.` })
          }}
        />
      )}
      {leaving && (
        <LeaveDialog
          name={leaving}
          changes={ready ? (changes ?? []) : null}
          close={() => setLeaving(null)}
          carry={() => {
            setLeaving(null)
            void act(() => sentinel.switchBranch(leaving, true), `Você está em ${leaving}, com as mudanças.`)
          }}
          save={(message) => {
            setLeaving(null)
            signed(
              () =>
                void act(async () => {
                  await sentinel.saveVersion(
                    (changes ?? []).map(({ key }) => key),
                    message,
                  )
                  await sentinel.switchBranch(leaving, false)
                }, `Versão salva. Você está em ${leaving}.`),
            )
          }}
        />
      )}
    </>
  )

  if (!view) return <Skeleton />
  if (view.joining)
    return (
      <>
        <JoinView
          view={view}
          conclude={(choices) =>
            void act(() => sentinel.concludeJoining(choices), 'Versões juntadas. Execute os testes que mudaram para conferir.')
          }
          giveUp={() => void act(() => sentinel.giveUpJoining(), 'O projeto está como estava.')}
        />
        {dialogs}
      </>
    )
  if (!ready)
    return (
      <>
        <NotReady view={view} act={act} pick={<BranchPicker view={view} branches={branches} switchTo={switchTo} />} />
        {dialogs}
      </>
    )

  const server = view.remote?.github ? 'GitHub' : 'Repositório'
  const working = view.working !== null
  const first = !view.published && outgoing.length === 0
  const label = !view.remote
    ? 'Ligar a um repositório'
    : view.ahead || view.behind
      ? syncLabel(view)
      : first
        ? 'Publicar a branch'
        : 'Conferir agora'
  const here = branches.find(({ current }) => current)
  return (
    <section className="register versions-page" aria-label="Versões">
      <header className="register-head">
        <div className="row">
          <h2>Versões</h2>
          <Views label="Parte" options={TABS} active={tab} change={setTab} />
          <div className="spacer" />
          {tab === 1 ? (
            <button disabled={working} onClick={() => setCreating(true)}>
              <GitBranchPlus size={14} aria-hidden /> Criar branch
            </button>
          ) : (
            view.remote?.github &&
            view.target && (
              <button disabled={working} title="Envia o que falta e abre o pull request no GitHub" onClick={review}>
                <GitPullRequest size={14} aria-hidden /> Pedir revisão
              </button>
            )
          )}
        </div>
        {tab !== 1 && (
          <div className="lane">
            <BranchPicker view={view} branches={branches} switchTo={switchTo} create={() => setCreating(true)} />
            {view.parent && (
              <span>
                nasceu de <strong>{view.parent}</strong>
                {!view.sure && ', provável'}
              </span>
            )}
            {view.target && (
              <span>
                vai para <strong>{view.target}</strong>
              </span>
            )}
            {here?.parent && here.behind > 0 && (
              <span>
                <History size={14} aria-hidden /> {plural(here.behind, 'versão', 'versões')} atrás de {here.parent}
                <button className="link" disabled={working} onClick={() => bring(here.parent!)}>
                  Trazer de {here.parent}
                </button>
              </span>
            )}
          </div>
        )}
        {tab === 0 && (
          <div className="stops">
            <div className={view.changes ? 'stop has' : 'stop'}>
              <PencilLine size={17} aria-hidden />
              <div>
                <strong>{view.changes ? plural(view.changes, 'mudança a salvar', 'mudanças a salvar') : 'Nada a salvar'}</strong>
                <small>Só neste computador</small>
              </div>
            </div>
            <ArrowRight size={16} aria-hidden />
            <div className={view.ahead ? 'stop has' : 'stop'}>
              <Archive size={17} aria-hidden />
              <div>
                <strong>{view.ahead ? plural(view.ahead, 'versão a enviar', 'versões a enviar') : 'Nada a enviar'}</strong>
                <small>Salvas, só neste computador</small>
              </div>
            </div>
            <ArrowRight size={16} aria-hidden />
            <div className={view.behind ? 'stop has' : 'stop'}>
              {view.remote && !view.problem ? <Cloud size={17} aria-hidden /> : <CloudOff size={17} aria-hidden />}
              <div title={view.remote?.url}>
                <strong>
                  {!view.remote
                    ? 'Sem repositório'
                    : view.behind
                      ? `${server}: ${view.behind} a receber`
                      : view.problem
                        ? `${server} fora de alcance`
                        : `${server} em dia`}
                </strong>
                <small>
                  {!view.remote
                    ? 'As versões ficam só aqui'
                    : view.ahead && view.behind && view.changes
                      ? 'Salve uma versão do que mudou antes de juntar os dois lados'
                    : view.behind && incoming[0]
                      ? `De ${authorOf(incoming[0])}, ${ago(incoming[0].at)}`
                      : view.problem
                        ? 'Você pode continuar salvando'
                        : view.checkedAt
                          ? `Conferido ${ago(view.checkedAt)}`
                          : 'Ainda não conferido'}
                </small>
              </div>
            </div>
            {working ? (
              <span className="row" role="status">
                <RefreshCw size={14} className="turning" aria-hidden /> {view.working}
                <button className="link" onClick={() => void sentinel.cancelVersions()}>
                  Interromper
                </button>
              </span>
            ) : (
              <button
                disabled={Boolean(view.remote && view.ahead && view.behind && view.changes)}
                className={view.remote && !view.changes && (view.ahead || view.behind) ? 'primary' : undefined}
                onClick={() =>
                  !view.remote
                    ? setPublishing(true)
                    : view.ahead || view.behind || first
                      ? sync()
                      : void act(() => sentinel.checkVersions(), 'Repositório conferido.')
                }
              >
                {view.remote ? <RefreshCw size={14} aria-hidden /> : <Cloud size={14} aria-hidden />} {label}
              </button>
            )}
          </div>
        )}
        {tab === 0 && view.problem && (
          <div className="note warn">
            <TriangleAlert size={16} aria-hidden />
            <p>{view.problem}</p>
          </div>
        )}
        {tab === 0 &&
          view.notes.map((note) => (
            <div key={note} className="note">
              <Info size={16} aria-hidden />
              <p>{note}</p>
            </div>
          ))}
      </header>
      {tab === 1 ? (
        <BranchesView
          view={view}
          branches={branches}
          switchTo={switchTo}
          bring={bring}
          review={review}
          check={() => void act(() => sentinel.checkVersions(), 'Repositório conferido.')}
          link={(name, what, other) => void act(() => sentinel.linkBranch(name, what, other))}
        />
      ) : tab === 2 ? (
        <HistoryView view={view} notify={notify} />
      ) : changes ? (
        <ChangesView
          view={view}
          changes={changes}
          outgoing={outgoing}
          incoming={incoming}
          discarded={discarded}
          message={message}
          setMessage={setMessage}
          save={(keys, message) =>
            new Promise((resolve) =>
              signed(() => void act(() => sentinel.saveVersion(keys, message), 'Versão salva neste computador.').then(resolve)),
            )
          }
          discard={(keys) => void act(() => sentinel.discardChanges(keys), 'Mudança descartada. A cópia fica em Descartadas por 30 dias.')}
          restore={(id) => void act(() => sentinel.restoreDiscarded(id), 'A mudança voltou. Confira antes de salvar.')}
          openTest={openTest}
        />
      ) : (
        <Skeleton />
      )}
      {dialogs}
    </section>
  )
}

/** Troca de branch sem sair da tela, com busca. */
function BranchPicker({
  view,
  branches,
  switchTo,
  create,
}: {
  view: VersionsView
  branches: BranchView[]
  switchTo: (name: string) => void
  create?: () => void
}) {
  const id = useId()
  const [search, setSearch] = useState('')
  const list = branches.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()))
  const hide = () => document.getElementById(id)?.hidePopover()
  return (
    <>
      <button
        className="branch-pick"
        popoverTarget={id}
        aria-label={`Branch ${view.branch ?? 'nenhuma'}. Trocar`}
        disabled={view.working !== null}
      >
        <GitBranch size={15} aria-hidden /> <span>{view.branch ?? 'Escolher branch'}</span> <ChevronDown size={14} aria-hidden />
      </button>
      <div id={id} popover="auto" className="menu branch-menu" onToggle={({ newState }) => newState === 'closed' && setSearch('')}>
        {branches.length > 7 && (
          <label className="search">
            <Search size={15} aria-hidden />
            <input type="search" autoFocus aria-label="Buscar branch" value={search} onChange={({ target }) => setSearch(target.value)} />
          </label>
        )}
        <div className="scroll">
          {list.map(({ name, current, at, local }) => (
            <button
              key={name}
              type="button"
              aria-current={current ? 'true' : undefined}
              onClick={() => {
                hide()
                if (!current) switchTo(name)
              }}
            >
              <span title={name}>{name}</span>
              <small>{current ? 'atual' : local ? ago(at) : 'no repositório'}</small>
            </button>
          ))}
          {list.length === 0 && <p className="hint">Nenhuma branch com esse nome.</p>}
        </div>
        {create && (
          <button
            type="button"
            onClick={() => {
              hide()
              create()
            }}
          >
            <span>
              <GitBranchPlus size={14} aria-hidden /> Criar branch
            </span>
          </button>
        )}
      </div>
    </>
  )
}

function NotReady({
  view,
  act,
  pick,
}: {
  view: VersionsView
  act: (work: () => Promise<unknown>, text?: string) => Promise<boolean>
  pick: ReactNode
}) {
  const [working, setWorking] = useState(false)
  const run = (work: () => Promise<unknown>, text?: string) => {
    setWorking(true)
    void act(work, text).finally(() => setWorking(false))
  }
  const again = (label: string) => (
    <button disabled={working} onClick={() => run(() => sentinel.refreshVersions())}>
      <RefreshCw size={14} aria-hidden /> {label}
    </button>
  )
  if (view.state === 'sem-git')
    return (
      <EmptyState Icon={GitBranch} title="Falta instalar o Git" text={view.reason}>
        <button
          className="primary"
          disabled={working}
          onClick={() =>
            void confirmAction({
              title: 'Instalar o Git neste computador?',
              text: isMac
                ? 'A Apple oferece o Git nas ferramentas de linha de comando. O macOS abre uma janela para você confirmar.'
                : 'O instalador de pacotes do Windows baixa e instala o Git oficial. O Windows pode pedir permissão de administrador.',
              action: 'Instalar o Git',
              safe: true,
            }).then((yes) => yes && run(() => sentinel.installGit(), 'Git instalado.'))
          }
        >
          <Download size={14} aria-hidden /> {working ? 'Aguarde' : 'Instalar o Git'}
        </button>
        {again('Já instalei')}
      </EmptyState>
    )
  if (view.state === 'sem-repositorio')
    return (
      <EmptyState
        Icon={History}
        title="Guarde versões deste projeto"
        text="Cada versão guarda como os testes estavam, com quem mudou e o motivo. Dá para comparar, voltar atrás e trabalhar em equipe. Nada sai deste computador até você enviar."
      >
        <button className="primary" disabled={working} onClick={() => run(() => sentinel.startVersions())}>
          Começar a guardar versões
        </button>
      </EmptyState>
    )
  return (
    <EmptyState Icon={TriangleAlert} title="As versões estão em espera" text={view.reason}>
      {view.state === 'ocupado' && !view.branch && pick}
      {again('Verificar de novo')}
    </EmptyState>
  )
}

function AuthorDialog({ author, close, done }: { author: VersionsView['author']; close: () => void; done: () => void }) {
  const [name, setName] = useState(author?.name ?? '')
  const [email, setEmail] = useState(author?.email ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <Modal title="Quem está salvando?" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          sentinel.setVersionsAuthor(name, email).then(done, (error) => setProblem(messageOf(error)))
        }}
      >
        <p className="hint">O nome e o e-mail ficam gravados em cada versão, e quem tem acesso ao repositório os vê.</p>
        <label>
          Nome
          <input autoFocus value={name} onChange={({ target }) => setName(target.value)} />
        </label>
        <label>
          E-mail
          <input type="email" value={email} onChange={({ target }) => setEmail(target.value)} />
        </label>
        {problem && (
          <p className="error-text" role="alert">
            {problem}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button className="primary">Continuar</button>
        </div>
      </form>
    </Modal>
  )
}

function NameDialog({ from, unsaved, close, done }: { from: string; unsaved: number; close: () => void; done: (name: string) => void }) {
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <Modal title="Criar branch" close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          sentinel.createBranch(name).then(
            () => done(name.trim().replace(/\s+/g, '-')),
            (error) => setProblem(messageOf(error)),
          )
        }}
      >
        <p className="hint">
          Ela nasce de {from}, e você passa a trabalhar nela.
          {unsaved > 0 && ` ${unsaved === 1 ? 'A mudança a salvar vai' : `As ${unsaved} mudanças a salvar vão`} junto.`}
        </p>
        <label>
          Nome
          <input autoFocus placeholder="cupom-desconto" value={name} onChange={({ target }) => setName(target.value)} />
        </label>
        {problem && (
          <p className="error-text" role="alert">
            {problem}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={!name.trim()}>
            Criar branch
          </button>
        </div>
      </form>
    </Modal>
  )
}

function LeaveDialog({
  name,
  changes,
  close,
  carry,
  save,
}: {
  name: string
  /** O que está por salvar. Null quando não dá para salvar, por não haver uma branch. */
  changes: Change[] | null
  close: () => void
  carry: () => void
  save: (message: string) => void
}) {
  const [message, setMessage] = useState(() => suggestMessage(changes ?? []))
  return (
    <Modal title={`Trocar para ${name}`} close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save(message)
        }}
      >
        {changes ? (
          <>
            <p className="hint">
              Há {plural(changes.length, 'mudança a salvar', 'mudanças a salvar')} nesta branch:{' '}
              {changes
                .slice(0, 6)
                .map((change) => change.name)
                .join(', ')}
              {changes.length > 6 && ` e mais ${changes.length - 6}`}.
            </p>
            <label>
              O que mudou
              <input value={message} onChange={({ target }) => setMessage(target.value)} />
            </label>
          </>
        ) : (
          <p className="hint">Há mudanças a salvar. Fora de uma branch, elas só podem ir junto.</p>
        )}
        <div className="row wrap end">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button type="button" className={changes ? undefined : 'primary'} onClick={carry}>
            Levar as mudanças
          </button>
          {changes && (
            <button className="primary" disabled={!message.trim()}>
              Salvar versão e trocar
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
