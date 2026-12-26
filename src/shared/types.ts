import type { ManualWork, NoteKind, Script, ScriptText, StepResult } from './manual'
import type { Cause } from './failure'
import type { MeasuredTime } from './page-time'
import type { ChangedValue } from './change-value'
import type { AutomationExport, AutomationTarget } from './automation'
import type { BugSection } from './bug-template'
import { DEFAULT_PREFERENCES, type NetworkCondition, type Preferences } from './preferences'
import type { NoticeTarget } from './notices'
import type { Cleaned, CleanupPreview, StorageKind, StorageView, UnusedSecret } from './storage'
import { DEFAULT_THEME, type OwnTheme } from './themes'
import type { AppCheck } from './app-accessibility'
import { NO_SPEND_LIMITS, type Price, type SpendChoice, type SpendGauge, type SpendingView, type SpendKind, type SpendLimits } from './spending'
import type { AppTagsState, TagEvent } from './analytics'
import type { VersionNotes } from './notes'
import type { ItemChange } from './changes'
import type { BranchView, Change, Choice, Commit, Discarded, PublishPreview, TestLineage, VersionsView } from './versions'
import type { AndroidApp, AndroidFrame, AndroidInput, AndroidState, AppScreen } from './android'
import { DEFAULT_LIMITS, type ContextLimits, type ContextUse, type TokenUse } from './budget'
import type { ElementMeasures } from './element-style'
import type { Mark } from './marks'
import type { TestSession } from './session'
import type { UpdateChannel } from './version'
import type { BrowserId, BrowserInfo, OpenBrowserId, OpenBrowsersState } from './browsers'
import { DEFAULT_ENDPOINTS, type ApiConnectorId, type ConnectorId, type SecretId } from './connectors'
import type { AccessibilityIssue } from './accessibility'
import type { Cover } from './coverage'
import type { Datum, Examples } from './data'
import type { FieldCheck } from './response'
import type { Doubt } from './doubts'
import type { Environment } from './environments'
import type { DamagedFile, EditedFile, ItemKind } from './project'
import type { PastRun } from './history'
import type { IdeClientId, IdeClientStatus, IdeState } from './ide'
import type { IdeModel } from './ide-model'
import type { Contract, ContractChoice } from './contract'
import type { KnowledgeDoc } from './knowledge'
import type { Lesson, LessonText } from './lessons'
import type { Method } from './methods'
import type { History } from './metrics'
import { NO_FILTER, type ConsoleFilter, type NetworkFilter } from './network'
import type { Accepted, ProblemLevel } from './problems'
import type { SecurityReport } from './security'
import type { SecurityFinding } from './security-rules'
import type { Recording } from './recording'
import type { Suite } from './suites'
import { DEFAULT_SCHEDULE, type BatchProgress, type BatchResult, type Schedule } from './schedule'
import type { PageElement, PickedElement, ScreenProposal, SiteScreen } from './screens'
import type { Simulation } from './simulate'
import type { LeafStep, Step, Target, TestCase } from './steps'
import type { BoardPlaces, BugLink, BusinessmapSettings, JiraSettings, TrackerId } from './trackers'
import type { ScreenChange } from './visual'

export interface Viewport {
  width: number
  height: number
}

export interface NetworkEntry {
  id: number
  method: string
  url: string
  type: string
  status: number | null
  statusText: string
  error: string | null
  startedAt: string
  durationMs: number | null
  /** A resposta veio de uma simulação, e não do sistema testado. */
  simulated?: boolean
  /** Respondeu com sucesso, mas a página não leu o resto. Não é uma falha. */
  interrupted?: boolean
}

export interface NetworkDetail extends NetworkEntry {
  requestHeaders: Record<string, string>
  requestBody: string | null
  responseHeaders: Record<string, string>
  responseBody: string | null
  /** Só o começo do corpo foi guardado. */
  requestCut?: boolean
  responseCut?: boolean
}

export interface ConsoleEntry {
  id: number
  level: 'error' | 'warning' | 'info'
  text: string
  source: string
  at: string
}

export interface ElementInfo {
  selector: string
  tag: string
  text: string
  html: string
  box: { x: number; y: number; width: number; height: number }
  styles: Record<string, string>
}

/** Falha de um teste salvo que virou relato. */
export interface TestEvidence {
  /** Zero quando o relato veio de outro perfil, onde os números dos testes são outros. */
  id: number
  name: string
  feature: string
  /** Passos em Gherkin, até o que falhou. */
  steps: string[]
  message: string
  environment: string
  /** Linha da tabela de exemplos que falhou. */
  example: string | null
  /** Regra do problema relatado, quando o bug veio de uma verificação do teste. */
  rule?: string
}

/** Elemento da tela de um aplicativo. O que foi digitado em um campo não entra. */
export interface AppElementInfo {
  kind: string
  label: string
  className: string
  resourceId: string
  description: string
  text: string
  locator: string
  xpath: string
  box: { x: number; y: number; width: number; height: number }
}

/** Relato feito em um aplicativo Android. */
export interface AppEvidence {
  package: string
  version: string
  activity: string
  /** Modelo e versão do Android. */
  device: string
  element: AppElementInfo | null
  /** Passos do agente até o defeito. Os de um teste ficam em `test`. */
  steps: string[]
  /** Registro do Android quando o aplicativo fechou por um erro. */
  crash: string | null
  /** Por que não há captura. */
  notice: string | null
}

export interface Evidence {
  pageUrl: string
  pageTitle: string
  viewport: Viewport
  userAgent: string
  capturedAt: string
  element: ElementInfo | null
  request: NetworkDetail | null
  consoleErrors: string[]
  /** Rede simulada no momento do relato. Ausente é a internet normal. */
  network?: NetworkCondition
  /** Chamadas que o clique no elemento acionou, quando a pessoa pediu a captura. */
  apis?: NetworkDetail[]
  /** Só em relatos criados a partir de um teste. */
  test?: TestEvidence
  /** Só em relatos de aplicativo. */
  app?: AppEvidence
}

export type Severity = 'baixa' | 'media' | 'alta' | 'critica'
export const SEVERITIES: Severity[] = ['baixa', 'media', 'alta', 'critica']
export const SEVERITY_LABEL: Record<Severity, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  critica: 'Crítica',
}

/** Mudança aplicada a um ou mais bugs. */
export interface BugChange {
  status?: BugStatus
  severity?: Severity
}

export interface BugText {
  title: string
  description: string
  severity: Severity
}

export interface BugImage {
  name: string
  label: string
}

/** Evidência capturada que ainda não virou bug. */
export interface Draft {
  id: string
  title: string
  description?: string
  severity?: Severity
  evidence: Evidence
  images: (BugImage & { dataUrl: string })[]
  /** Aberto a partir da lista: salvar o devolve a ela. */
  collected?: boolean
}

export const BUG_STATUSES = ['aberto', 'corrigido', 'validado'] as const
export type BugStatus = (typeof BUG_STATUSES)[number]
export const BUG_STATUS_LABEL: Record<BugStatus, string> = { aberto: 'Aberto', corrigido: 'Corrigido', validado: 'Validado' }

export interface BugOrigin {
  /** Identifica a execução, para reunir os bugs dela. */
  run: string
  name: string
}

/** Relato reunido em um bug que já tem o próprio. Guarda o que é preciso para voltar a ser um bug. */
export interface BugItem extends BugText {
  status: BugStatus
  origin: BugOrigin | null
  missing?: BugSection[]
  evidence: Evidence
  /** Arquivos na pasta do bug, com nomes que não se repetem entre os itens. */
  images: BugImage[]
  /** Endereços dos itens criados em outras ferramentas a partir deste relato. Os itens ficam em `links` do bug. */
  links: string[]
  createdAt: string
}

/** Um bug por item, ou um bug só com todos. */
export type CollectionMode = 'separados' | 'juntos'

/** Relato guardado na lista, antes de virar bug. */
export interface CollectedBug extends BugText {
  id: string
  /** Página, tela ou API. */
  place: string
  thumb: string | null
  /** Por que ainda não pode ser salvo. */
  problem: string | null
}

export interface Bug extends BugText {
  id: number
  /** Outros relatos reunidos neste bug. */
  items: BugItem[]
  /** Seções exigidas que o agente ou a IDE deixou vazias ao relatar. */
  missing?: BugSection[]
  status: BugStatus
  /** Execução de agente que encontrou o bug, ou null. */
  origin: BugOrigin | null
  /** Salvo depois da última visita à página Bugs. */
  unseen: boolean
  evidence: Evidence
  images: BugImage[]
  /** Itens criados em outras ferramentas, do mais antigo ao mais novo. */
  links: BugLink[]
  createdAt: string
}

export interface ModelOption {
  id: string
  label: string
  /** Por que não dá para escolher agora. */
  unavailable?: string
}

export interface ConnectorStatus {
  id: ConnectorId
  name: string
  state: 'pronto' | 'sem-login' | 'sem-chave' | 'nao-instalado' | 'desligado' | 'incompativel'
  detail: string
  models: ModelOption[]
}

export interface Settings extends Preferences {
  mask: boolean
  connector: ConnectorId
  /** Na IDE, o modelo é a IDE que responde. */
  models: Record<ConnectorId, string>
  /** As outras conexões saem dos seletores e nenhum programa de terminal é aberto. */
  ideOnly: boolean
  /** Modelo que cada IDE usa nos pedidos do aplicativo. Ausente é o do chat dela. */
  ideModels: Record<string, IdeModel>
  /** Teto de tokens de cada pedido de IA. */
  contextLimits: ContextLimits
  /** Tetos de gasto com IA, em dólar. */
  spendLimits: SpendLimits
  /** Preço de cada modelo por chave de API, por `priceKey`. */
  prices: Record<string, Price>
  /** Última resposta do Claude Code sobre a conexão: consultar de novo abriria o programa dele. */
  claudeConnected: boolean
  /** Endereço do servidor de cada conexão por API ou modelo local. */
  endpoints: Record<ApiConnectorId, string>
  viewport: Viewport | null
  lastUrl: string
  /** Navegador e janela usados na reexecução dos testes. */
  testBrowser: BrowserId
  testWindow: boolean
  /** O agente em um navegador externo também abre a janela dele. */
  agentWindow: boolean
  /** Mostra o navegador embutido durante a execução de um teste. */
  testWatch: boolean
  /** Leva o login do embutido para o navegador externo dos testes. */
  testLogin: boolean
  /** Usa o perfil do SentinelQA no Chrome ou no Edge instalado, que guarda o login. */
  testProfile: boolean
  /** Quantos testes de um grupo rodam ao mesmo tempo em navegador externo. */
  testParallel: number
  /** Guarda o vídeo dos testes que falham em navegador externo. */
  testVideo: boolean
  /** Apaga os dados do aplicativo Android antes de cada gravação e de cada teste. */
  appClear: boolean
  /** Endereços de API que a pessoa escolheu ler, por aplicativo Android. */
  appHosts: Record<string, string[]>
  environments: Environment[]
  /** Dados que valem em qualquer ambiente. */
  data: Datum[]
  /** Nome do ambiente das execuções. Vazio usa os endereços gravados em cada teste. */
  environment: string
  /** Pasta do projeto aberto. Vazio usa os testes deste computador. */
  project: string
  /** Projetos já abertos neste computador, do mais recente para o mais antigo. */
  projects: { name: string; dir: string }[]
  schedule: Schedule
  suites: Suite[]
  jira: JiraSettings
  businessmap: BusinessmapSettings
  /** Pasta do cofre do Obsidian. */
  vault: string
  /** Tema escolhido: um padrão, `sistema` ou um dos próprios. */
  theme: string
  themes: OwnTheme[]
  /** Barra lateral só com os ícones. */
  compactSidebar: boolean
  /** Que versões o aplicativo oferece. */
  updateChannel: UpdateChannel
  /** Painel de rede e console. */
  logsOpen: boolean
  logsHeight: number
  networkFilter: NetworkFilter
  consoleFilter: ConsoleFilter
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_PREFERENCES,
  mask: true,
  connector: 'claude',
  models: { claude: 'sonnet', cursor: '', anthropic: 'claude-opus-5-6', openai: '', ollama: '', lmstudio: '', ide: '' },
  ideOnly: false,
  ideModels: {},
  contextLimits: DEFAULT_LIMITS,
  spendLimits: NO_SPEND_LIMITS,
  prices: {},
  claudeConnected: false,
  endpoints: DEFAULT_ENDPOINTS,
  viewport: null,
  lastUrl: '',
  testBrowser: 'embutido',
  testWindow: true,
  agentWindow: false,
  testWatch: false,
  testLogin: false,
  testProfile: false,
  testParallel: 3,
  testVideo: false,
  appClear: false,
  appHosts: {},
  environments: [],
  data: [],
  environment: '',
  project: '',
  projects: [],
  schedule: DEFAULT_SCHEDULE,
  suites: [],
  jira: { site: '', email: '', project: '', issueType: '' },
  businessmap: { site: '', board: '', column: '', lane: '' },
  vault: '',
  theme: DEFAULT_THEME,
  themes: [],
  compactSidebar: false,
  updateChannel: '',
  logsOpen: true,
  logsHeight: 230,
  networkFilter: { ...NO_FILTER, api: true },
  consoleFilter: '',
}

export interface PageState {
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  error: string | null
  viewport: Viewport
  scale: number
  inspecting: boolean
  /** Cada elemento clicado vai para a lista de bugs. */
  collecting: boolean
}

export interface UpdateState {
  status: 'nenhuma' | 'disponivel' | 'baixando' | 'pronta' | 'instalando' | 'erro'
  version: string | null
  percent: number
  message: string | null
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type AgentMode = 'teste' | 'explorar' | 'tarefa'
export type AgentDuration = 'curta' | 'normal' | 'longa'
/** Limite de rodadas. Em cada uma, a IA olha a página e decide até algumas ações. Explorar percorre mais cenários. */
export const AGENT_TURNS: Record<AgentMode, Record<AgentDuration, number>> = {
  teste: { curta: 12, normal: 25, longa: 50 },
  explorar: { curta: 15, normal: 40, longa: 80 },
  tarefa: { curta: 12, normal: 25, longa: 50 },
}

/** Uma conexão e um modelo dela. */
export interface AiChoice {
  connector: ConnectorId
  model: string
}

export interface AgentEntry {
  id: number
  kind: 'pedido' | 'mensagem' | 'plano' | 'duvida' | 'acao' | 'erro' | 'fim'
  text: string
  /** Resultado da ação, quando já terminou. */
  outcome: 'andamento' | 'ok' | 'falhou' | 'limite' | null
  detail: string | null
  /** Ação barrada por um limite: quantas vezes, e se a pessoa já a liberou. */
  limit?: { times: number; released: boolean }
}

export interface AgentOptions {
  goal: string
  /** Explicação opcional, além do pedido. */
  context: string
  /** Especificações de referência. Vazio usa todas, pela ligação com o pedido. */
  docs: number[]
  mode: AgentMode
  browser: BrowserId
  /** Trabalha em um aplicativo do celular conectado, e não em um site. */
  app?: { package: string; clear: boolean } | null
  /** Vazio usa o viewport da aba Navegador. */
  viewport: Viewport | null
  /** Monitor da janela, ou null para distribuir entre os monitores. */
  displayId: number | null
  /** Navegadores externos podem trabalhar sem janela. */
  showWindow: boolean
  /** Leva ao navegador externo o login feito no embutido. */
  useLogin: boolean
  /** Usa o perfil do SentinelQA no Chrome ou no Edge instalado. Tem precedência sobre `useLogin`. */
  useProfile?: boolean
  /** Conexão e modelo só deste agente. Ausentes usam os do modo dele em Configurações. */
  ai?: AiChoice
  /** Quanto o agente pode trabalhar. Ausente é a normal. */
  duration?: AgentDuration
}

/** Perfil do SentinelQA em um navegador instalado. */
export interface BrowserProfile {
  /** Já foi aberto alguma vez e guarda dados neste computador. */
  saved: boolean
  /** Está aberto pela pessoa, por um agente ou por um teste. */
  inUse: boolean
}

export type BrowserProfiles = Record<'chrome' | 'edge', BrowserProfile>

export interface DisplayInfo {
  id: number
  label: string
}

/** Um agente: um pedido, um navegador e uma tela. */
/** Início automático com o computador. */
export interface AutostartState {
  on: boolean
  /** Por que não dá para mudar aqui, ou null. */
  reason: string | null
}

export interface AgentState {
  id: number
  /** O que ele está fazendo, em poucas palavras. O pedido pode ter dados de acesso e não serve de nome. */
  title: string
  goal: string
  mode: AgentMode
  /** Null quando o agente trabalha em um aplicativo. */
  browser: BrowserId | null
  /** Pacote do aplicativo em teste. */
  app?: string
  /** Celular em uso, depois de conectado. */
  device?: string
  connector: ConnectorId
  /** Vazio é o padrão da conta. */
  model: string
  /** Identifica a execução nos bugs que ela relatou. */
  run: string
  /** Rodada atual e o limite. O limite é null quando quem conduz é a IDE. */
  turn: number
  turns: number | null
  /** Cenários do plano. */
  planned: number
  bugs: number
  /** O usuário pediu para concluir. */
  concluding: boolean
  viewport: Viewport
  /** Endereço da página dele, sem o caminho. */
  site?: string
  running: boolean
  /** O que a pessoa precisa fazer no navegador para o agente continuar. */
  waiting: string | null
  /** O teto de gasto que parou o agente, quando é isso que ele espera. */
  paused: SpendKind | null
  /** Quanto a IA já custou nesta execução. Null é desconhecido. */
  costUsd: number | null
  /** Pedidos à IA sem custo conhecido, que não contam no limite. */
  unpriced: number
  /** Tetos que valem para este agente. */
  gauges: SpendGauge[]
  entries: AgentEntry[]
  /** Testes que este agente salvou. */
  testIds: number[]
  /** Dúvidas que este agente registrou. */
  doubts: number
}

/** Teste em execução e o passo atual. */
export interface TestProgress {
  testId: number
  name: string
  step: number
  steps: number
  /** Linha de exemplo em execução. */
  example: number
  /** Vez em andamento, contada de 1, e quantas são no máximo. */
  attempt: number
  attempts: number
  /** Ambiente e rede com que a execução começou. */
  environment: string
  network: NetworkCondition
}

/** Registro para a observabilidade. */
export interface Run {
  id: number
  kind: 'agente' | 'texto' | 'teste'
  title: string
  startedAt: string
  durationMs: number
  ok: boolean
  message: string | null
  connector: string | null
  model: string | null
  costUsd: number | null
  /** Tokens calculados pelo tamanho do texto, quando a conexão não informa o consumo. O custo também é estimado. */
  estimatedTokens?: number
  /** Consumo informado pela conexão. Ausente quando ela não informa. */
  usage?: TokenUse
  /** Tamanho do que foi enviado à IA. Ausente em execuções antigas e nas que a IDE conduz. */
  context?: ContextUse
  browser: BrowserId | null
  /** Celular em que um teste de aplicativo rodou. */
  device?: string
  /** Só em execuções de teste. */
  testId?: number
  environment?: string
  /** Rede simulada. Ausente é a internet normal. */
  network?: NetworkCondition
  /** Quantas vezes o teste rodou até este resultado. Ausente é uma. */
  attempts?: number
  /** Tempos que os passos mediram. */
  times?: MeasuredTime[]
  actions: { text: string; ok: boolean }[]
}

export interface Repair {
  stepIndex: number
  /** Método em que o elemento está: a correção vale para todos os testes que o usam. */
  method?: string
  /** Índice do passo dentro do método. */
  part?: number
  target: Target
}

/** Tudo o que a interface pode pedir ao processo principal. */
export interface Api {
  /** A página do aplicativo está à vista: procura celulares e espelha a tela. */
  androidWatch(on: boolean): Promise<void>
  androidDownload(): Promise<void>
  /** Abre a licença da ferramenta do Google no navegador da pessoa. */
  androidTerms(): Promise<void>
  androidSelect(serial: string): Promise<void>
  emulatorInstall(): Promise<void>
  emulatorCancel(): Promise<void>
  emulatorTurnOn(): Promise<void>
  emulatorTurnOff(): Promise<void>
  emulatorRemove(): Promise<void>
  /** Abre a janela do Windows em que a virtualização é ligada. */
  emulatorFeatures(): Promise<void>
  androidApps(): Promise<string[]>
  /** Pede o APK e instala. Com `replace`, desinstala antes e usa o último arquivo escolhido. Null quando a pessoa desiste. */
  androidInstall(replace: boolean): Promise<{ app: AndroidApp } | { conflict: string } | null>
  androidOpen(name: string): Promise<AndroidApp>
  androidClear(): Promise<void>
  androidRemoveHelper(): Promise<void>
  androidInput(input: AndroidInput): Promise<void>
  androidInspect(): Promise<{ frame: AndroidFrame; screen: AppScreen }>
  /** Procura problemas de acessibilidade na tela aberta do aplicativo escolhido. */
  androidAccessibility(): Promise<AppCheck>
  /** Relata um deles, com a imagem da tela em que ele foi visto. */
  androidReportIssue(issue: AccessibilityIssue, node: number): Promise<Draft>
  /** `elemento` usa a imagem parada da inspeção, e `fechamento`, a última tela antes do erro. */
  androidReport(from: 'tela' | 'elemento' | 'fechamento', element?: number): Promise<Draft>
  androidDismissCrash(): Promise<void>
  /** Começa a ler as chamadas do aplicativo escolhido. Muda a rede do celular até terminar. */
  androidNetworkStart(): Promise<void>
  androidNetworkStop(): Promise<void>
  androidNetworkChoose(host: string, on: boolean): Promise<void>
  androidNetworkClear(): Promise<void>
  androidRequest(id: number): Promise<NetworkDetail | null>
  /** Reabre o aplicativo e começa a ler os eventos do Google Analytics que ele envia. */
  androidTagsStart(): Promise<void>
  androidTagsStop(): Promise<void>
  androidTagsClear(): Promise<void>
  androidCopyCurl(id: number): Promise<void>
  androidExportHar(ids: number[]): Promise<string | null>
  /** Salva os arquivos que o desenvolvedor inclui na versão de teste. Devolve a pasta. */
  androidNetworkConfig(): Promise<string | null>
  /** Troca as chamadas que entram no relato. */
  androidDraftCalls(draftId: string, ids: number[]): Promise<Draft>
  /** Abre, sem limpar os dados, o aplicativo em que o bug foi relatado. Devolve o que dizer à pessoa. */
  androidReopen(bugId: number): Promise<string>
  androidStartMap(): Promise<void>
  androidStopMap(): Promise<void>
  androidMapNow(): Promise<void>
  androidScreenImage(id: number): Promise<string | null>
  androidRenameScreen(id: number, name: string): Promise<void>
  androidRemoveScreen(id: number): Promise<void>
  /** Escolhe uma pasta, que passa a receber cada tela nova. */
  androidSaveMap(): Promise<string | null>
  /** Devolve false quando a página não carregou. O motivo chega no evento `page`. */
  navigate(url: string): Promise<boolean>
  goBack(): Promise<void>
  goForward(): Promise<void>
  reload(): Promise<void>
  setBounds(rect: Rect | null): Promise<void>
  /** Devolve o teclado ao site, depois de um painel aberto a partir dele. */
  focusSite(): Promise<void>
  setViewport(viewport: Viewport | null): Promise<void>
  setInspecting(on: boolean): Promise<void>
  clearLogs(): Promise<void>
  /** Começa a transformar o uso do navegador embutido em teste. */
  /** Com `into`, o que for gravado entra em um teste aberto no construtor. */
  startRecording(into?: { empty: boolean }): Promise<void>
  /** Grava em uma aba nova do navegador que a pessoa já tem aberto. */
  startOpenRecording(id: OpenBrowserId): Promise<void>
  /** Termina a gravação e devolve os passos, sem salvar um teste. */
  /** Grava o que a pessoa faz no aplicativo escolhido, que é aberto do começo. */
  startAppRecording(): Promise<void>
  takeRecording(): Promise<Step[]>
  /** Espera a pessoa clicar em um elemento do site. Null quando ela desiste. */
  pickElement(): Promise<PickedElement | null>
  /** O próximo elemento clicado vira uma verificação. */
  recordCheck(): Promise<void>
  undoRecording(): Promise<void>
  finishRecording(feature: string, name: string, tags?: string[]): Promise<TestCase>
  discardRecording(): Promise<void>
  requestDetail(id: number): Promise<NetworkDetail | null>
  reportRequest(id: number): Promise<Draft>
  /** Copia a requisição como comando cURL, com ou sem os dados sigilosos conforme a opção de mascaramento. */
  copyCurl(id: number): Promise<void>
  /** Salva em HAR as requisições escolhidas, ou devolve null se a pessoa desistiu. */
  exportHar(ids: number[]): Promise<string | null>
  /** Cria um teste que repete a requisição. */
  testFromRequest(id: number): Promise<TestCase>
  /** Troca as respostas simuladas na aba Navegador. */
  setSimulations(rules: Simulation[]): Promise<void>
  /** Troca a rede do navegador embutido até a pessoa voltar ao normal ou fechar o aplicativo. */
  setNetworkCondition(condition: NetworkCondition): Promise<void>
  checkAccessibility(): Promise<AccessibilityIssue[]>
  /** Destaca na página um elemento apontado pela verificação. */
  highlight(selector: string): Promise<void>
  reportAccessibility(issue: AccessibilityIssue, node: number): Promise<Draft>
  discardDraft(id: string): Promise<void>
  /** Há um relato aberto, e o menu do elemento não pode trocá-lo por outro. */
  setReporting(on: boolean): Promise<void>
  /** Tira uma chamada da captura. */
  dropApiCall(id: number): Promise<void>
  /** Relato do elemento com as chamadas que ficaram na captura. */
  reportApiCapture(): Promise<Draft>
  endApiCapture(): Promise<void>
  /** Acha a API que fornece o valor escolhido, simula a resposta com o conteúdo novo e recarrega a página. */
  changeValue(wanted: string): Promise<ChangedValue>
  endValueChange(): Promise<void>
  /** Relata o elemento medido, com os valores do painel. */
  reportMeasures(): Promise<Draft>
  /** Salva um teste montado passo a passo, novo ou já existente. */
  saveTest(form: TestForm): Promise<TestCase>
  /** Escolhe um arquivo OpenAPI ou Swagger e devolve os casos de cada operação, ou null se a pessoa desistiu. */
  readContract(): Promise<Contract | null>
  /** Cria um teste por caso do último contrato lido. Os que já existem ficam como estão. */
  createContractTests(choice: ContractChoice): Promise<{ created: number; repeated: number; folder: string }>
  /** Salva um bug novo ou, com `into`, reúne o relato em um bug que já existe. */
  saveBug(draftId: string, text: BugText, into?: number): Promise<Bug>
  /** Liga ou desliga a marcação de vários elementos, um atrás do outro. */
  setCollecting(on: boolean): Promise<void>
  /** Põe o relato na lista, ou atualiza o que veio dela. */
  collectDraft(draftId: string, text: BugText): Promise<void>
  /** Abre um item da lista para escrever ou marcar a captura. */
  openCollected(id: string): Promise<Draft>
  /** Tira um item da lista, ou todos com null. */
  dropCollected(id: string | null): Promise<void>
  /** Salva a lista inteira, ou nada. O primeiro item dá o título quando ela vira um bug só. */
  createCollected(mode: CollectionMode): Promise<Bug[]>
  /** Reúne os outros bugs no principal. Eles saem da lista de bugs. */
  mergeBugs(main: number, others: number[]): Promise<Bug>
  /** Transforma um item em um bug próprio e devolve o bug novo. */
  splitBug(id: number, index: number): Promise<Bug>
  listBugs(): Promise<Bug[]>
  seeBugs(ids: number[]): Promise<void>
  changeBugs(ids: number[], change: BugChange): Promise<void>
  /** Miniatura da captura para a lista. Null quando o bug não tem imagem. */
  bugThumb(id: number): Promise<string | null>
  /** Exporta vários bugs em Markdown para uma pasta. Devolve a pasta, ou null se a pessoa desistiu. */
  exportBugs(ids: number[]): Promise<string | null>
  exportTests(ids: number[]): Promise<string | null>
  /** Uma pasta pronta para rodar em outra linguagem. Null quando a pessoa desiste de escolher o lugar. */
  exportAutomation(target: AutomationTarget, ids: number[]): Promise<AutomationExport | null>
  /** Acrescenta etiquetas sem tirar as que cada teste já tem. */
  addTags(ids: number[], tags: string[]): Promise<TestCase[]>
  updateBug(id: number, text: BugText): Promise<Bug>
  /** Só a pessoa muda o status: um reteste apenas sugere. */
  deleteBugs(ids: number[]): Promise<void>
  bugImage(id: number, name: string): Promise<string>
  /** Troca a captura pela versão marcada. A anterior não fica guardada. */
  replaceBugImage(id: number, name: string, dataUrl: string, covers: Mark[]): Promise<void>
  replaceDraftImage(draftId: string, name: string, dataUrl: string, covers: Mark[]): Promise<Draft>
  exportMarkdown(id: number): Promise<string | null>
  exportObsidian(id: number): Promise<string>
  /** Cria o item na ferramenta. O aviso diz o que não acompanhou o bug. */
  sendBug(id: number, target: TrackerId): Promise<{ link: BugLink; warning: string | null }>
  /**
   * Pergunta ao Jira e ao Businessmap como estão os itens dos bugs. Sem `asked`, espera um intervalo entre as consultas.
   * Devolve quantos itens foram consultados e o que não respondeu, ou null quando ainda não era hora.
   */
  checkLinks(asked: boolean): Promise<{ checked: number; problems: string[] } | null>
  /** Deixa abertos bugs cujo item foi concluído na outra ferramenta. */
  keepOpen(ids: number[]): Promise<void>
  /** Abre no navegador do computador um item já criado. */
  openLink(id: number, url: string): Promise<void>
  jiraProjects(): Promise<ModelOption[]>
  jiraTypes(project: string): Promise<ModelOption[]>
  boards(): Promise<ModelOption[]>
  boardPlaces(board: string): Promise<BoardPlaces>
  /** Escolhe a pasta do cofre do Obsidian. */
  chooseVault(): Promise<Settings>
  /** Execuções e bugs dos últimos dias, contando hoje. */
  history(days: number): Promise<History>
  exportProfile(): Promise<string | null>
  /** Devolve o que entrou, ou null se a pessoa desistiu. */
  importProfile(): Promise<{ tests: number; knowledge: number; bugs: number; maskLeft?: number } | null>
  /** Sem `ai`, usa a conexão de Configurações. */
  askDraft(draftId: string, note: string, ai?: AiChoice): Promise<BugText>
  askBug(id: number, note: string, ai?: AiChoice): Promise<BugText>
  browsers(): Promise<BrowserInfo[]>
  browserProfiles(): Promise<BrowserProfiles>
  openBrowsers(): Promise<OpenBrowsersState>
  /** Espera a pessoa autorizar no próprio navegador. */
  connectBrowser(id: OpenBrowserId): Promise<void>
  /** Fecha só as abas do SentinelQA. Também cancela a espera. */
  disconnectBrowser(id: OpenBrowserId): Promise<void>
  copyInspectAddress(id: OpenBrowserId): Promise<void>
  /** Abre o perfil sem automação, para a pessoa entrar nos sistemas. */
  openBrowserProfile(id: BrowserId): Promise<void>
  clearBrowserProfile(id: BrowserId): Promise<void>
  downloadBrowser(id: BrowserId): Promise<BrowserInfo[]>
  displays(): Promise<DisplayInfo[]>
  /** Inicia o agente e devolve o número dele, sem esperar a conclusão. */
  startAgent(options: AgentOptions): Promise<number>
  /** Manda uma orientação a um agente em execução. */
  instructAgent(id: number, text: string): Promise<void>
  /** O agente fecha o que está fazendo e termina com o que já salvou. */
  concludeAgent(id: number): Promise<void>
  /** A pessoa terminou o que o agente pediu, e ele continua. */
  resumeAgent(id: number): Promise<void>
  /** Deixa passar uma vez a ação barrada nesta entrada do registro. */
  releaseAgentLimit(id: number, entry: number): Promise<void>
  /** Decide o que fazer com um agente parado no teto de gasto. */
  continueAgent(id: number, choice: SpendChoice): Promise<void>
  /** Gasto com IA deste mês. */
  spending(): Promise<SpendingView>
  stopAgent(id: number): Promise<void>
  removeAgent(id: number): Promise<void>
  /** O que o formulário de um projeto novo sugere. */
  projectDefaults(): Promise<ProjectDefaults>
  /** Pasta em que o projeto será criado, ou null quando a pessoa desiste. */
  chooseProjectPlace(): Promise<string | null>
  createProject(options: NewProject): Promise<ProjectView>
  /** Sem a pasta, pergunta qual abrir. */
  openProject(dir: string | null): Promise<ProjectView | null>
  closeProject(): Promise<void>
  /** Mostra na pasta do sistema a raiz do projeto ou um arquivo dele. */
  revealProject(file?: string): Promise<void>
  projectCode(kind: ItemKind, id: string): Promise<{ file: string; text: string }[]>
  /** Fluxo que entra no sistema antes dos testes, ou null. */
  setProjectLogin(method: string | null): Promise<void>
  /** O código alterado à mão passa a ser da pessoa, e o item sai da edição visual. */
  keepProjectCode(kind: ItemKind, id: string): Promise<void>
  /** Gera o código de novo e devolve a pasta com a cópia do que havia. */
  regenerateProjectCode(kind: ItemKind, id: string): Promise<string>
  /** Confere as novidades no repositório, a pedido da pessoa. */
  checkVersions(): Promise<void>
  /** Procura o Git de novo e lê o estado do repositório. */
  refreshVersions(): Promise<void>
  /** Instala o Git pelo instalador do Windows. A tela confirma antes. */
  installGit(): Promise<void>
  /** Começa a guardar versões na pasta do projeto. */
  startVersions(): Promise<void>
  setVersionsAuthor(name: string, email: string): Promise<void>
  listChanges(): Promise<Change[]>
  saveVersion(keys: string[], message: string): Promise<void>
  /** Devolve o número da cópia, que fica guardada por 30 dias. */
  discardChanges(keys: string[]): Promise<string>
  listDiscarded(): Promise<Discarded[]>
  restoreDiscarded(id: string): Promise<void>
  /** Recebe e depois envia. Para sem enviar quando há conflito. */
  syncVersions(): Promise<'pronto' | 'conflito'>
  bringBranch(name: string): Promise<'pronto' | 'conflito'>
  concludeJoining(choices: Record<string, Choice>): Promise<void>
  giveUpJoining(): Promise<void>
  cancelVersions(): Promise<void>
  listIncoming(): Promise<{ versions: Commit[]; changes: ItemChange[] }>
  listOutgoing(): Promise<Commit[]>
  listVersions(limit: number): Promise<Commit[]>
  versionChanges(sha: string): Promise<ItemChange[]>
  listBranches(): Promise<BranchView[]>
  branchChanges(name: string): Promise<ItemChange[]>
  createBranch(name: string): Promise<void>
  switchBranch(name: string, carry: boolean): Promise<void>
  linkBranch(name: string, what: 'origem' | 'destino', other: string): Promise<void>
  /** Abre a página de repositório novo do GitHub, preenchida. */
  openNewRepository(): Promise<void>
  previewPublish(url: string): Promise<PublishPreview>
  publishProject(url: string): Promise<void>
  /** Envia o que falta e abre a comparação no GitHub. */
  requestReview(): Promise<void>
  testLineage(id: number): Promise<TestLineage>
  /** O teste em uma versão, comparado com o de agora. Null quando são iguais. */
  compareTestVersion(id: number, sha: string): Promise<ItemChange | null>
  /** Aplica uma versão antiga como uma mudança nova. */
  restoreTestVersion(id: number, sha: string): Promise<void>
  listTests(): Promise<TestCase[]>
  /** Últimas execuções por número do teste, da mais nova para a mais antiga. */
  testHistory(): Promise<Record<number, PastRun[]>>
  /** Tela no momento da última falha, em data URL, ou null. Com `first`, a da primeira tentativa de uma execução que repetiu. */
  failureImage(id: number, first?: boolean): Promise<string | null>
  /** Vídeo da última falha, em WebM, ou null. */
  failureVideo(id: number, first?: boolean): Promise<Uint8Array<ArrayBuffer> | null>
  hasFailureVideo(id: number, first?: boolean): Promise<boolean>
  saveVideo(id: number, first?: boolean): Promise<string | null>
  /** O gravador de vídeo do Playwright já foi baixado. */
  /** A tela da falha saiu na limpeza. */
  failureCleaned(id: number): Promise<boolean>
  hasVideoRecorder(): Promise<boolean>
  downloadVideoRecorder(): Promise<void>
  /** Prepara o relato da última falha. Nada é salvo até `saveBug`. */
  reportTest(id: number, first?: boolean): Promise<Draft>
  /** Relato de um problema da última execução, pela posição dele no resultado. */
  /** Análise da página aberta, só com o que ela já recebeu. */
  checkSecurity(): Promise<SecurityReport>
  /** Salva um teste que abre a página e confere a segurança a partir da gravidade. */
  testSecurity(impact: ProblemLevel): Promise<TestCase>
  reportSecurity(finding: SecurityFinding): Promise<Draft>
  /** Acrescenta à gravação a conferência de um evento do Google Analytics. */
  recordTag(event: string, params: FieldCheck[]): Promise<void>
  testTag(from: 'site' | 'aplicativo', event: string, params: FieldCheck[]): Promise<TestCase>
  /** Relato de um evento errado, ou de um que não foi enviado, sem `id`. */
  reportTag(from: 'site' | 'aplicativo', event: string, id?: number): Promise<Draft>
  reportProblem(id: number, index: number): Promise<Draft>
  /** O problema deixa de derrubar o teste a partir da próxima execução. */
  acceptProblem(id: number, index: number, why: Pick<Accepted, 'reason' | 'by' | 'until'>): Promise<TestCase>
  rejectProblem(id: number, index: number): Promise<TestCase>
  runTest(id: number): Promise<TestCase>
  /** Abre o navegador ou o aplicativo e espera: cada passo só roda quando a pessoa pede. */
  startDebug(form: Pick<TestForm, 'id' | 'steps'>): Promise<void>
  /** Roda um passo como ele está agora na tela, salvo ou não. `row` é a linha dos exemplos. */
  debugStep(step: Step, examples: Examples | null, row: number): Promise<DebugResult>
  /** Desiste do passo em andamento, sem encerrar a depuração. */
  pauseDebug(): Promise<void>
  stopDebug(): Promise<void>
  /** Executa os testes em grupo, na ordem dada. */
  runTests(ids: number[]): Promise<BatchResult>
  stopTest(id: number): Promise<void>
  /** Interrompe a execução em grupo. */
  stopTests(): Promise<void>
  setTags(ids: number[], tags: string[]): Promise<TestCase[]>
  /** Vazio tira os testes da pasta. */
  moveTests(ids: number[], folder: string): Promise<TestCase[]>
  setSession(id: number, session: TestSession): Promise<TestCase>
  /** Diz que regras dos documentos o teste confere. */
  setCovers(id: number, covers: Cover[]): Promise<TestCase>
  /** Telas que não bateram com a imagem aprovada na última execução. */
  screenChanges(id: number): Promise<ScreenChange[]>
  /** A tela atual passa a ser a aprovada. */
  approveScreen(id: number, key: string): Promise<ScreenChange[]>
  duplicateTest(id: number): Promise<TestCase>
  renameTest(id: number, feature: string, name: string): Promise<TestCase>
  setTestSecret(id: number, stepIndex: number, value: string): Promise<TestCase>
  deleteTest(id: number): Promise<void>
  deleteTests(ids: number[]): Promise<void>
  /** `ai` vale só para este pedido. */
  proposeRepair(id: number, ai?: AiChoice): Promise<Repair>
  listManual(): Promise<{ scripts: Script[]; works: ManualWork[] }>
  /** Sem `id`, cria. */
  saveScript(id: number | null, text: ScriptText): Promise<Script>
  deleteScript(id: number): Promise<void>
  startScript(id: number): Promise<ManualWork>
  startSession(goal: string, minutes: number): Promise<ManualWork>
  setManualResult(id: number, step: number, result: StepResult | null, note: string): Promise<ManualWork>
  /** Com `shot`, a nota leva a tela aberta no navegador embutido. */
  addManualNote(id: number, kind: NoteKind, text: string, shot: boolean): Promise<ManualWork>
  removeManualNote(id: number, at: string): Promise<ManualWork>
  finishManual(id: number, summary?: string): Promise<ManualWork>
  deleteManual(id: number): Promise<void>
  /** Abre um relato com a página de agora. O bug salvo entra no trabalho em andamento. */
  reportManual(id: number, step?: number): Promise<void>
  manualImage(id: number, name: string): Promise<string | null>
  /** Resumo em Markdown. */
  manualText(id: number): Promise<string>
  /** Grava o resumo e as telas em uma pasta. Null se a pessoa desistir. */
  exportManual(id: number): Promise<string | null>
  /** A IA diz de onde veio a última falha. A sugestão fica no teste até a próxima execução. */
  explainFailure(id: number, ai?: AiChoice): Promise<TestCase>
  stopExplaining(id: number): Promise<void>
  /** A pessoa decide de onde veio a falha da execução que ela está vendo. */
  setCause(id: number, startedAt: string, cause: Cause): Promise<TestCase>
  applyRepair(id: number, repair: Repair): Promise<TestCase>
  exportTest(id: number): Promise<string | null>
  /** Salva em HTML o último resultado dos testes. */
  exportReport(ids: number[]): Promise<string | null>
  listMethods(): Promise<Method[]>
  /** Muda o nome ou os passos de um método em todos os testes que o usam. */
  saveMethod(name: string, next: { name: string; steps: LeafStep[] }): Promise<Method[]>
  /** Desfaz o método e devolve os passos a cada teste. */
  dissolveMethod(name: string): Promise<Method[]>
  listScreens(): Promise<SiteScreen[]>
  /** Um id vazio cria. Tirar um elemento em uso só passa com a confirmação da pessoa. */
  saveScreen(screen: SiteScreen, confirmed?: boolean): Promise<SiteScreen[]>
  deleteScreen(id: string, confirmed?: boolean): Promise<SiteScreen[]>
  /** Telas que os testes salvos já usam sem apontar para elas. Nada muda. */
  proposeScreens(): Promise<ScreenProposal[]>
  /** Cria as telas confirmadas e aponta os testes para elas. */
  confirmScreens(proposals: ScreenProposal[]): Promise<{ screens: SiteScreen[]; changed: number }>
  /** Elementos da página aberta no navegador embutido. */
  pageElements(): Promise<{ url: string; name: string; elements: PageElement[] }>
  /** Confere no site aberto como cada elemento é achado. */
  checkScreen(id: string): Promise<SiteScreen[]>
  /** Destaca o elemento na página aberta. */
  showElement(selectors: string[]): Promise<void>
  listDoubts(): Promise<Doubt[]>
  /** A resposta vai ao agente nos próximos pedidos. Null reabre a dúvida. */
  answerDoubt(id: number, answer: string | null): Promise<Doubt[]>
  deleteDoubt(id: number): Promise<Doubt[]>
  listKnowledge(): Promise<KnowledgeDoc[]>
  saveKnowledge(doc: Omit<KnowledgeDoc, 'id'> & { id: number | null }): Promise<KnowledgeDoc[]>
  /** Sem arquivos, abre a janela de escolha. */
  importKnowledge(files?: string[]): Promise<KnowledgeDoc[]>
  deleteKnowledge(id: number): Promise<KnowledgeDoc[]>
  /** Lê a pasta a cada chamada: a pessoa pode ter mexido nela por fora. */
  listLessons(): Promise<Lesson[]>
  /** Devolve o nome do arquivo gravado. */
  saveLesson(lesson: LessonText & { file: string | null }): Promise<string>
  deleteLesson(file: string): Promise<Lesson[]>
  openLessons(): Promise<void>
  connectors(): Promise<ConnectorStatus[]>
  /** Conexões com chave guardada. A chave em si nunca volta para a interface. */
  savedKeys(): Promise<SecretId[]>
  /** Guarda a chave no cofre do sistema, ou apaga quando o texto é vazio. */
  setKey(id: SecretId, key: string): Promise<SecretId[]>
  ideClients(): Promise<IdeClientStatus[]>
  connectIde(id: IdeClientId): Promise<IdeClientStatus[]>
  disconnectIde(id: IdeClientId): Promise<IdeClientStatus[]>
  /** Configuração para colar à mão em outro cliente MCP. */
  ideConfig(): Promise<string>
  /** Desiste de um pedido feito à IDE. */
  cancelIdeRequest(id: number): Promise<void>
  /** Abre de novo o chat da IDE para um pedido em espera. */
  reopenIde(id: number): Promise<void>
  copyText(text: string): Promise<void>
  /** Fecha sem perguntar de novo. */
  closeWindow(): Promise<void>
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  version(): Promise<string>
  /** Quanto cada coisa ocupa neste computador. */
  storage(): Promise<StorageView>
  cleanStorage(kind: StorageKind): Promise<Cleaned>
  /** O que a limpeza automática apagaria agora com este prazo. */
  cleanupPreview(days: number): Promise<CleanupPreview>
  /** Aplica agora o prazo já salvo. */
  cleanOld(): Promise<Cleaned>
  unusedSecrets(): Promise<UnusedSecret[]>
  /** Devolve quantas saíram. Só sai o que continua sem uso. */
  deleteUnusedSecrets(keys: string[]): Promise<number>
  noticeSupport(): Promise<boolean>
  testNotice(): Promise<void>
  /** Início com o computador, lido do sistema. */
  autostart(): Promise<AutostartState>
  setAutostart(on: boolean): Promise<AutostartState>
  /** Texto exato que `saveDiagnostic` grava. */
  diagnostic(): Promise<string>
  saveDiagnostic(): Promise<string | null>
  /** Anota um erro da interface. */
  logError(message: string, stack: string): Promise<void>
  /** Procura uma versão mais nova. Devolve o número dela, ou null. */
  checkUpdate(): Promise<string | null>
  update(): Promise<void>
  /** O que mudou em cada versão do canal escolhido, da mais nova para a mais antiga. */
  releaseNotes(): Promise<VersionNotes[]>
}

export interface ApiCapture {
  /** Nome do elemento, como a pessoa o vê. */
  element: string
  /** Espera o clique da pessoa, escuta as chamadas ou já terminou. */
  phase: 'espera' | 'escuta' | 'pronto'
  calls: NetworkEntry[]
  /** Muda a cada pedido no menu. */
  asked: number
  /** O que a pessoa pediu no menu: relatar as chamadas ou simular uma falha nelas. */
  purpose: 'relatar' | 'simular'
}

/** Valor da tela que a pessoa quer mudar pela API. */
export interface ValueChange {
  element: string
  text: string
  /** Muda a cada pedido no menu. */
  asked: number
}

/** Problemas de acessibilidade só de um elemento e do que está dentro dele. */
export interface ElementAudit {
  element: string
  url: string
  issues: AccessibilityIssue[]
}

/** Teste começado a partir de um elemento. Nada foi salvo. */
/** O que o construtor de testes salva. */
export interface TestForm {
  /** Null cria. */
  id: number | null
  /** Teste de que o novo é uma cópia. */
  copyOf?: number
  feature: string
  name: string
  folder: string
  tags: string[]
  covers: Cover[]
  steps: Step[]
  examples: Examples | null
}

export interface TestDraft {
  element: string
  steps: Step[]
}

export interface NewProject {
  name: string
  /** Pasta nova ou vazia. */
  dir: string
  site: string
  /** Copia os testes, telas, fluxos, suítes, ambientes e dados deste computador. */
  copy: boolean
  login: string | null
  /** Inclui o arquivo que executa os testes no GitHub Actions da pessoa. */
  workflow: boolean
}

export interface ProjectDefaults {
  /** Pasta em que o projeto novo entra. */
  parent: string
  site: string
  tests: number
  /** Fluxos que podem entrar no sistema. */
  logins: string[]
  login: string | null
}

/** Item do projeto como a interface o conhece: o teste também tem o número deste computador. */
export type ProjectItem = { kind: ItemKind; id: string; name: string; test: number | null }

export interface ProjectView {
  id: string
  name: string
  dir: string
  login: string | null
  /** Fluxos que podem entrar no sistema. */
  logins: string[]
  damaged: DamagedFile[]
  edited: (EditedFile & ProjectItem)[]
  /** Itens cujo código é mantido por uma pessoa. */
  manual: ProjectItem[]
}

export interface DebugResult {
  ok: boolean
  /** Por que falhou, ou o que a depuração deixou de conferir. */
  message: string | null
  durationMs: number
  /** A pessoa pausou antes de o passo terminar. */
  paused?: boolean
}

export interface Events {
  /** A pessoa pediu os atalhos com o foco dentro do site. */
  help: true
  project: ProjectView | null
  versions: VersionsView | null
  android: AndroidState
  androidFrame: AndroidFrame
  androidNetwork: NetworkEntry[]
  /** Eventos do Google Analytics que a página enviou. */
  tags: TagEvent[]
  androidTags: AppTagsState
  page: PageState
  network: NetworkEntry[]
  console: ConsoleEntry[]
  /** Respostas simuladas na aba Navegador. */
  simulations: Simulation[]
  /** Rede simulada no navegador embutido. */
  networkCondition: NetworkCondition
  draft: Draft
  agents: AgentState[]
  /** Imagem atual do navegador de um agente. */
  preview: { agentId: number; dataUrl: string }
  testProgress: TestProgress[]
  /** Um teste está sendo depurado passo a passo. */
  debug: boolean
  /** Execução em grupo em andamento, ou null. */
  batch: BatchProgress | null
  /** Gravação em andamento, ou null. */
  recording: Recording | null
  browserProfiles: BrowserProfiles
  /** Ligação com o navegador que a pessoa já tem aberto. */
  openBrowsers: OpenBrowsersState
  /** Fim de uma execução agendada. */
  scheduled: { ok: boolean; text: string }
  /** IDEs conectadas e os pedidos feitos a elas. */
  ide: IdeState
  /** Bug alterado fora da interface. */
  bugChanged: number
  /** Quantos bugs a pessoa ainda não viu. */
  unseenBugs: number
  /** Teste manual ou sessão exploratória em andamento. */
  manual: ManualWork | null
  /** Relatos que esperam na lista. */
  collection: CollectedBug[]
  /** Captura das chamadas de um elemento, ou null. */
  apiCapture: ApiCapture | null
  /** Valor escolhido para mudar pela API, ou null. */
  valueChange: ValueChange | null
  /** Pedidos do menu do elemento. */
  elementAudit: ElementAudit
  measures: ElementMeasures
  testDraft: TestDraft
  /** Resultado de uma ação do menu do elemento. */
  notice: { ok: boolean; text: string }
  /** Pedido para o agente, a partir de um elemento. */
  agentGoal: string
  /** A pessoa clicou em um aviso do computador. */
  openNotice: NoticeTarget
  /** A pessoa quer fechar o aplicativo com algo por salvar. */
  closing: true
  update: UpdateState
}

export type Bridge = Api & {
  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void
  /** Caminho de um arquivo arrastado para a janela. */
  pathOf(file: File): string
}
