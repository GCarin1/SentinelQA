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
}

export interface NetworkDetail extends NetworkEntry {
  requestHeaders: Record<string, string>
  requestBody: string | null
  responseHeaders: Record<string, string>
  responseBody: string | null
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

export interface Evidence {
  pageUrl: string
  pageTitle: string
  viewport: Viewport
  userAgent: string
  capturedAt: string
  element: ElementInfo | null
  request: NetworkDetail | null
  consoleErrors: string[]
}

export type Severity = 'baixa' | 'media' | 'alta' | 'critica'
export const SEVERITIES: Severity[] = ['baixa', 'media', 'alta', 'critica']
export const SEVERITY_LABEL: Record<Severity, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  critica: 'Crítica',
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
  evidence: Evidence
  images: (BugImage & { dataUrl: string })[]
}

export interface Bug extends BugText {
  id: number
  evidence: Evidence
  images: BugImage[]
  createdAt: string
}

export type ConnectorId = 'claude' | 'cursor'

export interface ModelOption {
  id: string
  label: string
}

export interface ConnectorStatus {
  id: ConnectorId
  name: string
  state: 'pronto' | 'sem-login' | 'nao-instalado' | 'incompativel'
  detail: string
  models: ModelOption[]
}

export interface Settings {
  mask: boolean
  connector: ConnectorId
  models: Record<ConnectorId, string>
  viewport: Viewport | null
  lastUrl: string
}

export const DEFAULT_SETTINGS: Settings = {
  mask: true,
  connector: 'claude',
  models: { claude: 'sonnet', cursor: '' },
  viewport: null,
  lastUrl: '',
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
}

export interface UpdateState {
  status: 'nenhuma' | 'disponivel' | 'baixando' | 'instalando' | 'erro'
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

/** Tudo o que a interface pode pedir ao processo principal. */
export interface Api {
  navigate(url: string): Promise<void>
  goBack(): Promise<void>
  goForward(): Promise<void>
  reload(): Promise<void>
  setBounds(rect: Rect | null): Promise<void>
  setViewport(viewport: Viewport | null): Promise<void>
  setInspecting(on: boolean): Promise<void>
  clearLogs(): Promise<void>
  requestDetail(id: number): Promise<NetworkDetail | null>
  reportRequest(id: number): Promise<Draft>
  discardDraft(id: string): Promise<void>
  saveBug(draftId: string, text: BugText): Promise<Bug>
  listBugs(): Promise<Bug[]>
  updateBug(id: number, text: BugText): Promise<Bug>
  deleteBug(id: number): Promise<void>
  bugImage(id: number, name: string): Promise<string>
  exportMarkdown(id: number): Promise<string | null>
  askDraft(draftId: string, note: string): Promise<BugText>
  askBug(id: number, note: string): Promise<BugText>
  connectors(): Promise<ConnectorStatus[]>
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  version(): Promise<string>
  update(): Promise<void>
}

export interface Events {
  page: PageState
  network: NetworkEntry[]
  console: ConsoleEntry[]
  draft: Draft
  update: UpdateState
}

export type Bridge = Api & {
  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void
}
