import {
  Ban,
  Bug as BugIcon,
  Check,
  ChevronRight,
  CircleAlert,
  FileUp,
  Flag,
  HelpCircle,
  ListChecks,
  LoaderCircle,
  Plus,
  SendHorizontal,
  Square,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { goalWarning } from '../../shared/agent-limits'
import type { AndroidState } from '../../shared/android'
import { BROWSER_LABEL, isOpenBrowser, keepsProfile, placeOf, type BrowserId } from '../../shared/browsers'
import type { KnowledgeDoc } from '../../shared/knowledge'
import { replaceRepeated } from './repeated-docs'
import {
  AGENT_TURNS,
  type AgentDuration,
  type AgentEntry,
  type AgentMode,
  type AgentState,
  type AiChoice,
  type DisplayInfo,
  type Settings,
  type Viewport,
} from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel, useOnce } from './bridge'
import { taskAi } from '../../shared/task-models'
import { AiSelect, aiName } from './AiSelect'
import { BrowserSelect } from './BrowserSelect'
import { OpenBrowser } from './OpenBrowser'
import { ProfileOption } from './ProfileOption'
import { SpendPause, SpendProgress, SpendWarnings, StartMoney, useStartMoney } from './AgentSpending'
import { StatusIcon, type Tone } from './ui/Badge'
import { PRESETS } from './viewports'
import { Menu, MenuItem } from './ui/Menu'

const MODES: { id: AgentMode; label: string; hint: string }[] = [
  { id: 'teste', label: 'Criar teste', hint: 'Percorre cada cenário do pedido e salva um teste automatizado para cada um.' },
  {
    id: 'explorar',
    label: 'Explorar',
    hint: 'Escolhe os cenários pelo risco, inclusive negativos, relata os defeitos e salva um teste para cada cenário.',
  },
  { id: 'tarefa', label: 'Só executar', hint: 'Faz o que você pediu, sem salvar teste.' },
]

const DURATIONS: Record<AgentDuration, string> = { curta: 'Curta', normal: 'Normal', longa: 'Longa' }

export function agentStatus({ running, concluding, waiting, entries }: AgentState): { label: string; tone: Tone } {
  if (waiting) return { label: 'Esperando você', tone: 'aviso' }
  if (running) return { label: concluding ? 'Concluindo' : 'Em execução', tone: 'andamento' }
  return entries.at(-1)?.kind === 'fim' ? { label: 'Concluído', tone: 'ok' } : { label: 'Parou', tone: 'erro' }
}

interface Props {
  /** Pedido trazido de um elemento do site. */
  /** Com `app`, o pedido é para um aplicativo do celular. */
  goal: { text: string; app?: string } | null
  goalTaken: () => void
  /** A pessoa clicou em um aviso: mostra a conversa, com o foco no que o agente espera. */
  called: boolean
  answered: () => void
  android: AndroidState
  /** Avisa o que o agente em preparo vai testar, para a tela ao lado acompanhar. */
  aim: (target: 'site' | 'aplicativo' | null) => void
  agents: AgentState[]
  agent: AgentState | null
  select: (id: number) => void
  /** Mostra todos lado a lado, e não só o escolhido. */
  all: boolean
  setAll: (all: boolean) => void
  settings: Settings
  /** Relê as preferências depois de mudar um limite. */
  reload: () => Promise<unknown>
  openSettings: () => void
  /** Abre a seção com os limites do agente. */
  openLimits: () => void
  notify: (notice: Notice | null) => void
  openTest: (id: number) => void
  openDoubts: () => void
  /** Mostra só os bugs desta execução. */
  openBugs: (run: { id: string; name: string }) => void
}

export function AgentPanel({
  goal,
  goalTaken,
  called,
  answered,
  android,
  aim,
  agents,
  agent,
  select,
  all,
  setAll,
  settings,
  reload,
  openSettings,
  openLimits,
  notify,
  openTest,
  openDoubts,
  openBugs,
}: Props) {
  const [creating, setCreating] = useState(false)
  const once = useOnce()
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const showForm = creating || !agent
  useEffect(() => void (goal && setCreating(true)), [goal])
  useEffect(() => {
    if (!called) return
    setCreating(false)
    answered()
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.agent-waiting')?.focus())
  }, [called])

  return (
    <aside className={agent?.paused && !showForm ? 'report agent paused' : 'report agent'}>
      <header className="row">
        <h2>Agentes</h2>
        {!showForm && (
          <button onClick={() => setCreating(true)}>
            <Plus size={14} /> Novo agente
          </button>
        )}
      </header>
      {agents.length > 1 && (
        <div className="segmented" role="group" aria-label="O que mostrar">
          <button aria-pressed={all} onClick={() => setAll(true)}>
            Todos lado a lado
          </button>
          <button aria-pressed={!all} onClick={() => setAll(false)}>
            Só um
          </button>
        </div>
      )}
      {agents.length > 0 && (
        <ul className="agent-list">
          {agents.map((item) => {
            const { label, tone } = agentStatus(item)
            return (
              <li key={item.id} className="row">
                <button
                  className="pick"
                  aria-current={!showForm && item.id === agent?.id ? 'true' : undefined}
                  onClick={() => {
                    setCreating(false)
                    setAll(false)
                    select(item.id)
                  }}
                >
                  <StatusIcon tone={tone} />
                  <div>
                    <span title={item.title}>{item.title}</span>
                    <small>
                      {[
                        label,
                        ...(item.app ? [item.device, item.app] : [placeOf(item), `${item.viewport.width} x ${item.viewport.height}`]),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </small>
                  </div>
                </button>
                {item.running ? (
                  <button
                    className="icon"
                    aria-label="Interromper agente"
                    title="Interromper"
                    onClick={() => sentinel.stopAgent(item.id).catch(fail)}
                  >
                    <Square size={13} />
                  </button>
                ) : (
                  <button
                    className="icon"
                    aria-label="Remover agente"
                    title="Remover da lista"
                    onClick={() => once(() => sentinel.removeAgent(item.id).catch(fail))}
                  >
                    <X size={14} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {showForm ? (
        <NewAgent
          request={goal}
          taken={goalTaken}
          android={android}
          aim={aim}
          settings={settings}
          reload={reload}
          openSettings={openSettings}
          openLimits={openLimits}
          notify={notify}
          cancel={agent ? () => setCreating(false) : null}
          started={(id) => {
            setAll(agents.some(({ running }) => running))
            select(id)
            setCreating(false)
          }}
        />
      ) : (
        <Conversation
          key={agent.id}
          agent={agent}
          reload={reload}
          openSettings={openSettings}
          openLimits={openLimits}
          notify={notify}
          openTest={openTest}
          openDoubts={openDoubts}
          openBugs={openBugs}
        />
      )}
    </aside>
  )
}

interface NewAgentProps extends Pick<Props, 'settings' | 'reload' | 'openSettings' | 'openLimits' | 'notify' | 'android' | 'aim'> {
  request: Props['goal']
  taken: () => void
  cancel: (() => void) | null
  started: (id: number) => void
}

/** Pedido ainda não enviado. Sobrevive à ida até Configurações. */
const unsent = { goal: '', context: '' }

function NewAgent({ request, taken, android, aim, settings, reload, openSettings, openLimits, notify, cancel, started }: NewAgentProps) {
  const [goal, setGoal] = useState(unsent.goal)
  useEffect(() => {
    if (!request) return
    // O que a pessoa já escreveu continua.
    setGoal((text) => (text.trim() ? `${text.trim()}\n${request.text}` : request.text))
    if (request.app) {
      setTarget('aplicativo')
      setApp(request.app)
    }
    taken()
  }, [request])
  const [context, setContext] = useState(unsent.context)
  useEffect(() => void Object.assign(unsent, { goal, context }), [goal, context])
  const [docs, setDocs] = useState<KnowledgeDoc[]>([])
  const [chosen, setChosen] = useState<number[]>([])
  const [mode, setMode] = useState<AgentMode>('teste')
  const [browser, setBrowser] = useState<BrowserId>('embutido')
  const [viewport, setViewport] = useState<Viewport | null>(null)
  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  const [displayId, setDisplayId] = useState<number | null>(null)
  const [showWindow, setShowWindow] = useState(settings.agentWindow)
  const [useLogin, setUseLogin] = useState(false)
  const [useProfile, setUseProfile] = useState(false)
  const onProfile = useProfile && keepsProfile(browser)
  /** Trocada só neste pedido. Sem troca, segue a do modo. */
  const [picked, setPicked] = useState<AiChoice | null>(null)
  const ai = picked ?? taskAi(settings, mode)
  const money = useStartMoney(ai, settings)
  const [duration, setDuration] = useState<AgentDuration>('normal')
  const [target, setTarget] = useState<'site' | 'aplicativo'>('site')
  const [apps, setApps] = useState<string[]>([])
  const [app, setApp] = useState(android.app?.package ?? '')
  const [clearApp, setClearApp] = useState(false)
  const onApp = target === 'aplicativo'
  const connected = android.link === 'conectado'
  useEffect(() => {
    aim(target)
    return () => aim(null)
  }, [target])
  useEffect(() => {
    if (!onApp || !connected) return
    void sentinel.androidApps().then(setApps, (error) => notify({ kind: 'erro', text: messageOf(error) }))
  }, [onApp, connected, android.serial])
  const warning = goalWarning(goal, settings.agentLimits.words)
  const ready = goal.trim() !== '' && (!onApp || (connected && apps.includes(app)))

  useEffect(() => {
    void sentinel.displays().then(setDisplays)
    void sentinel.listKnowledge().then(setDocs, () => {})
  }, [])
  const attach = () =>
    sentinel
      .importKnowledge()
      .catch((error) => {
        notify({ kind: 'erro', text: messageOf(error) })
        // Os arquivos que vieram antes do erro já entraram.
        return sentinel.listKnowledge()
      })
      .then((next) => replaceRepeated(docs, next))
      .then(({ docs: next, imported }) => {
        setDocs(next)
        setChosen((now) => [...new Set([...now, ...imported])])
      })
      .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))

  /** Um segundo clique abriria outro agente, com outro gasto. */
  const [starting, setStarting] = useState(false)
  const sending = useRef(false)
  const start = () => {
    if (!ready || money.blocked || sending.current) return
    sending.current = true
    setStarting(true)
    sentinel
      .startAgent({
        app: onApp ? { package: app, clear: clearApp } : null,
        goal,
        context,
        docs: chosen,
        mode,
        browser,
        viewport,
        displayId,
        showWindow,
        useLogin,
        useProfile,
        ...(picked && { ai: picked }),
        duration,
      })
      .then((id) => {
        Object.assign(unsent, { goal: '', context: '' })
        started(id)
      })
      .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
      .finally(() => {
        sending.current = false
        setStarting(false)
      })
  }

  return (
    <form
      className="ask grow scroll"
      onSubmit={(event) => {
        event.preventDefault()
        start()
      }}
    >
      {android.tool === 'pronta' && (
        <div className="segmented" role="group" aria-label="O que testar">
          <button type="button" aria-pressed={!onApp} onClick={() => setTarget('site')}>
            Site
          </button>
          <button type="button" aria-pressed={onApp} onClick={() => setTarget('aplicativo')}>
            Aplicativo
          </button>
        </div>
      )}
      <label>
        Pedido ao agente
        <textarea
          rows={5}
          autoFocus
          placeholder={
            onApp
              ? 'Exemplo: confira o cupom de desconto no carrinho, válido e vencido.'
              : 'Exemplo: faça um teste exploratório no cadastro de clientes.'
          }
          value={goal}
          onChange={({ target }) => setGoal(target.value)}
          onKeyDown={(event) => submitOnEnter(event, start)}
        />
      </label>
      {warning && (
        <p className="hint limit-warning" role="status">
          {warning}{' '}
          <button type="button" className="link" onClick={openLimits}>
            Mudar os limites
          </button>
        </p>
      )}
      <div className="segmented" role="group" aria-label="Modo">
        {MODES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>
      <p className="hint">{MODES.find(({ id }) => id === mode)!.hint}</p>
      <AiSelect label="IA do agente" value={ai} ideOnly={settings.ideOnly} onChange={setPicked} />
      <label>
        Duração
        <select value={duration} onChange={({ target }) => setDuration(target.value as AgentDuration)}>
          {Object.entries(DURATIONS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}, até {AGENT_TURNS[mode][id as AgentDuration]} rodadas
            </option>
          ))}
        </select>
      </label>
      <p className="hint">
        Em cada rodada, a IA olha a tela e decide o que fazer. O agente termina quando cumpre o plano, no limite de rodadas ou quando você
        pede para concluir.
      </p>
      <details className="agent-options">
        <summary>
          <ChevronRight size={14} aria-hidden /> <span>Contexto e documentos</span>{' '}
          <small>
            {[context.trim() && 'com contexto', chosen.length > 0 && (chosen.length === 1 ? '1 documento' : `${chosen.length} documentos`)]
              .filter(Boolean)
              .join(', ') || 'opcional'}
          </small>
        </summary>
        <div className="fold-body">
          <label>
            Contexto
            <textarea
              rows={4}
              placeholder="O que ajuda a testar: regras, dados de teste, o que mudou, o que não pode ser alterado."
              value={context}
              onChange={({ target }) => setContext(target.value)}
            />
          </label>
          {docs.length > 0 && (
            <fieldset className="doc-list">
              <legend>Documentos de referência</legend>
              {docs.map(({ id, title }) => (
                <label key={id} className="check">
                  <input
                    type="checkbox"
                    checked={chosen.includes(id)}
                    onChange={({ target }) => setChosen(target.checked ? [...chosen, id] : chosen.filter((item) => item !== id))}
                  />
                  {title}
                </label>
              ))}
            </fieldset>
          )}
          <div>
            <button type="button" onClick={() => void attach()}>
              <FileUp size={14} aria-hidden /> Adicionar documento
            </button>
          </div>
          <p className="hint">
            {chosen.length
              ? 'O agente compara a tela com os documentos marcados. Quando divergem, ele registra uma dúvida para você decidir.'
              : 'Sem documento marcado, o agente usa as partes de Conhecimento ligadas ao pedido.'}
          </p>
        </div>
      </details>
      {onApp ? (
        <details className="agent-options" open>
          <summary>
            <ChevronRight size={14} aria-hidden /> <span>Aparelho e aplicativo</span> <small>{app || 'escolha o aplicativo'}</small>
          </summary>
          <div className="fold-body">
            <label>
              Aparelho
              <select
                value={android.serial ?? ''}
                disabled={android.busy !== null || !android.devices.length}
                onChange={({ target: { value } }) =>
                  void sentinel.androidSelect(value).catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
                }
              >
                {!android.devices.some(({ serial }) => serial === android.serial) && <option value="">Nenhum celular conectado</option>}
                {android.devices.map(({ serial, model, state }) => (
                  <option key={serial} value={serial} disabled={state !== 'pronto'}>
                    {model}
                    {state !== 'pronto' && ', sem autorização'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Aplicativo
              <select value={apps.includes(app) ? app : ''} disabled={!connected} onChange={({ target: { value } }) => setApp(value)}>
                <option value="" disabled>
                  Escolha o aplicativo
                </option>
                {apps.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={clearApp} onChange={({ target: { checked } }) => setClearApp(checked)} />
              Limpar os dados do aplicativo antes de cada cenário
            </label>
            <p className="hint">
              {clearApp
                ? 'Logins e tudo o que foi salvo nele neste celular são apagados. Para os testes salvos rodarem do mesmo jeito, ligue a opção igual em Testes, Como executar.'
                : 'O aplicativo começa com o login e os dados que já tem.'}{' '}
              O celular atende um agente ou teste por vez.
            </p>
          </div>
        </details>
      ) : (
        <details className="agent-options agent-browser">
          <summary>
            <ChevronRight size={14} aria-hidden /> <span>Navegador e tela</span>{' '}
            <small>
              {BROWSER_LABEL[browser]}, {viewport ? `${viewport.width} x ${viewport.height}` : 'tela da aba Navegador'}
            </small>
          </summary>
          <div className="fold-body">
            <BrowserSelect label="Navegador do agente" value={browser} onChange={setBrowser} notify={notify} />
            <label>
              Viewport do agente
              <select
                value={viewport ? PRESETS.findIndex(({ size }) => size === viewport) : -1}
                onChange={({ target }) => setViewport(PRESETS[Number(target.value)]?.size ?? null)}
              >
                <option value={-1}>O mesmo da aba Navegador</option>
                {PRESETS.map(({ label }, index) => (
                  <option key={label} value={index}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {browser === 'embutido' ? (
              <p className="hint">O embutido usa o login que você já fez nele e atende um agente por vez.</p>
            ) : isOpenBrowser(browser) ? (
              <OpenBrowser browser={browser} notify={notify} />
            ) : (
              <>
                <label className="check">
                  <input type="checkbox" checked={showWindow} onChange={({ target }) => {
                      setShowWindow(target.checked)
                      void sentinel.setSettings({ agentWindow: target.checked }).then(reload)
                    }}
                  />
                  Abrir também a janela do navegador
                </label>
                {!showWindow && (
                  <p className="hint">O trabalho aparece aqui no SentinelQA. Marque se você vai precisar entrar no sistema com as próprias mãos.</p>
                )}
                {showWindow && displays.length > 1 && (browser === 'chrome' || browser === 'edge') && (
                  <label>
                    Monitor
                    <select value={displayId ?? ''} onChange={({ target }) => setDisplayId(target.value ? Number(target.value) : null)}>
                      <option value="">Distribuir entre os monitores</option>
                      {displays.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <ProfileOption browser={browser} checked={useProfile} onChange={setUseProfile} notify={notify} />
                {!onProfile && (
                  <>
                    <label className="check">
                      <input type="checkbox" checked={useLogin} onChange={({ target }) => setUseLogin(target.checked)} />
                      Usar o login do navegador embutido
                    </label>
                    <p className="hint">
                      {useLogin
                        ? 'Entre no sistema pela aba Navegador e deixe a página dele aberta. O agente começa com essa sessão.'
                        : 'O agente abre com sessão limpa. Se o sistema exige login, inclua o usuário e a senha de teste no pedido.'}
                    </p>
                  </>
                )}
              </>
            )}
          </div>
        </details>
      )}
      <p className="hint">
        {onApp
          ? 'O nome e o texto do que aparece no aplicativo vão à IA. Cada defeito vira um bug com a imagem da tela, sem a sua revisão: a barra de status e uma notificação podem aparecer nela. Confira em Bugs, onde dá para cobrir uma área. '
          : 'Sem endereço no pedido, o agente testa o site aberto na aba Navegador. '}
        O pedido e o contexto vão à IA ({aiName(ai)}) como você escreveu, sem mascaramento.
      </p>
      <StartMoney money={money} openSettings={openSettings} />
      <div className="row wrap go">
        <button className="primary" disabled={!ready || money.blocked || starting}>
          Iniciar agente
        </button>
        {cancel && (
          <button
            type="button"
            onClick={() => {
              Object.assign(unsent, { goal: '', context: '' })
              cancel()
            }}
          >
            Cancelar
          </button>
        )}
      </div>
    </form>
  )
}

function Conversation({
  agent,
  reload,
  openSettings,
  openLimits,
  notify,
  openTest,
  openDoubts,
  openBugs,
}: { agent: AgentState } & Pick<Props, 'reload' | 'openSettings' | 'openLimits' | 'notify' | 'openTest' | 'openDoubts' | 'openBugs'>) {
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })

  useEffect(() => {
    // Sem retorno: nesta versão do Chromium scrollIntoView devolve uma Promise, e o React a chamaria.
    void end.current?.scrollIntoView({ block: 'end' })
  }, [agent.entries.length])

  const once = useOnce()
  const instruct = () => {
    if (!text.trim()) return
    once(() =>
      sentinel
        .instructAgent(agent.id, text)
        .then(() => setText(''))
        .catch((error) => notify({ kind: 'erro', text: messageOf(error) })),
    )
  }

  return (
    <>
      <Progress agent={agent} openBugs={openBugs} openTest={openTest} conclude={() => sentinel.concludeAgent(agent.id).catch(fail)} />
      {agent.paused && <SpendPause key={agent.paused} agent={agent} reload={reload} />}
      {!agent.paused && <SpendWarnings agent={agent} openSettings={openSettings} />}
      {agent.waiting && !agent.paused && (
        <section className="agent-waiting" tabIndex={-1} role="alert" aria-label="O agente espera você">
          <strong>{agent.waiting}</strong>
          <p className="hint">
            Faça isso{' '}
            {agent.app
              ? 'no celular ou na imagem dele, ao lado'
              : agent.browser === 'embutido'
                ? 'aqui, na página ao lado'
                : 'na janela do navegador que o agente abriu'}
            . O agente não lê a tela enquanto espera, e os testes salvos não guardam este login.
          </p>
          <button className="primary" onClick={() => sentinel.resumeAgent(agent.id).catch(fail)}>
            <Check size={14} aria-hidden /> Já entrei, continuar
          </button>
        </section>
      )}
      <div className="entries scroll" role="log">
        {agent.entries.map((entry) => (
          <div key={entry.id} className={`entry ${entry.kind}`}>
            {entry.kind === 'duvida' && <HelpCircle size={14} className="warning-text" aria-label="Dúvida" />}
            {entry.outcome === 'andamento' && <LoaderCircle size={14} className="spin" aria-label="Em andamento" />}
            {entry.outcome === 'ok' && <Check size={14} className="ok-text" aria-label="Concluído" />}
            {entry.outcome === 'limite' && <Ban size={14} className="warning-text" role="img" aria-label="Não acionado" />}
            {entry.outcome === 'falhou' && <CircleAlert size={14} className="error-text" aria-label="Falhou" />}
            <div>
              {entry.text}
              {entry.limit && <LimitActions agent={agent} entry={entry.id} limit={entry.limit} openLimits={openLimits} fail={fail} />}
              {entry.detail && <p className="error-text">{entry.detail}</p>}
            </div>
          </div>
        ))}
        {agent.running && !agent.waiting && agent.entries.at(-1)?.outcome !== 'andamento' && (
          <p className="hint thinking">Aguardando: {aiName(agent)}.</p>
        )}
        {!agent.running &&
          agent.testIds.map((id) => (
            <button key={id} onClick={() => openTest(id)}>
              <ListChecks size={14} aria-hidden /> {agent.testIds.length === 1 ? 'Abrir o teste salvo' : `Abrir o teste ${id}`}
            </button>
          ))}
        {!agent.running && agent.doubts > 0 && (
          <button onClick={openDoubts}>
            <HelpCircle size={14} aria-hidden /> {agent.doubts === 1 ? 'Responder a dúvida' : `Responder as ${agent.doubts} dúvidas`}
          </button>
        )}
        <div ref={end} />
      </div>
      {agent.running && !agent.concluding && (
        <form
          className="ask"
          onSubmit={(event) => {
            event.preventDefault()
            instruct()
          }}
        >
          <textarea
            rows={2}
            aria-label="Orientação ao agente"
            placeholder="Oriente este agente enquanto ele trabalha"
            value={text}
            onChange={({ target }) => setText(target.value)}
            onKeyDown={(event) => submitOnEnter(event, instruct)}
          />
          <button disabled={!text.trim()}>
            <SendHorizontal size={14} aria-hidden /> Enviar orientação
          </button>
        </form>
      )}
    </>
  )
}

/** A ação barrada: quantas vezes, e a liberação, que só vale com o agente em execução. */
function LimitActions({ agent, entry, limit: { times, released }, openLimits, fail }: { agent: AgentState; entry: number; limit: NonNullable<AgentEntry['limit']>; openLimits: () => void; fail: (error: unknown) => void }) {
  const done = useRef<HTMLSpanElement>(null)
  const pressed = useRef(false)
  useEffect(() => {
    // O botão some: sem isto, quem usa o teclado perderia o lugar.
    if (released && pressed.current) done.current?.focus()
  }, [released])
  const release = () => {
    pressed.current = true
    sentinel.releaseAgentLimit(agent.id, entry).catch((error) => {
      pressed.current = false
      fail(error)
    })
  }
  return (
    <>
      {times > 1 && ` ${times} vezes.`}
      <div className="limit-actions">
        {released ? (
          <span ref={done} tabIndex={-1}>
            Liberado uma vez
          </span>
        ) : !agent.running ? (
          <button className="link" onClick={openLimits}>
            Mudar os limites
          </button>
        ) : (
          !agent.concluding && <button onClick={release}>Liberar uma vez</button>
        )}
      </div>
    </>
  )
}

/** Onde o agente está e quanto falta. */
function Progress({ agent, openBugs, openTest, conclude }: { agent: AgentState; openBugs: Props['openBugs']; openTest: Props['openTest']; conclude: () => void }) {
  const { running, turn, turns, planned, testIds, bugs, concluding } = agent
  const see = !running && bugs > 0 && (
    <button onClick={() => openBugs({ id: agent.run, name: agent.title })}>
      <BugIcon size={13} aria-hidden /> Ver os bugs
    </button>
  )
  const open = running ? null : testIds.length === 1 ? (
    <button onClick={() => openTest(testIds[0]!)}>
      <ListChecks size={13} aria-hidden /> Abrir o teste
    </button>
  ) : testIds.length > 1 ? (
    <Menu label="Abrir um teste" icon={<ListChecks size={13} aria-hidden />}>
      {testIds.map((id) => (
        <MenuItem key={id} onClick={() => openTest(id)}>
          Teste {id}
        </MenuItem>
      ))}
    </Menu>
  ) : null
  if (turns === null) return see || open ? <section className="agent-progress"><div className="row wrap">{open}{see}</div></section> : null
  const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`
  return (
    <section className="agent-progress" aria-label="Andamento do agente">
      <div className="row">
        <span>
          {running ? 'Rodada' : 'Terminou na rodada'} {turn} de {turns}
        </span>
        <small>{aiName(agent)}</small>
      </div>
      {running && !agent.paused && <progress aria-label="Rodadas" max={turns} value={turn} />}
      <SpendProgress agent={agent} />
      <div className="row wrap">
        <small>
          {agent.mode !== 'tarefa' &&
            (planned > 0
              ? `${testIds.length} de ${count(planned, 'cenário previsto', 'cenários previstos')}${agent.app ? '' : ', '}`
              : `${count(testIds.length, 'teste salvo', 'testes salvos')}${agent.app ? '' : ', '}`)}
          {!agent.app && count(bugs, 'bug', 'bugs')}
        </small>
        {running && !agent.paused && (
          <button disabled={concluding} title="Fecha o cenário atual e termina com o que já salvou" onClick={conclude}>
            <Flag size={13} aria-hidden /> {concluding ? 'Concluindo' : 'Concluir agora'}
          </button>
        )}
        {open}
        {see}
      </div>
    </section>
  )
}

function submitOnEnter(event: React.KeyboardEvent, submit: () => void) {
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
  event.preventDefault()
  submit()
}
