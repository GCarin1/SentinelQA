import { maskText } from './mask'
import type { Target } from './steps'

/** O nome entra em comandos do celular: só passa o que o Android aceita como pacote. */
export const isPackage = (name: string) => /^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/.test(name)

export interface AndroidDevice {
  serial: string
  model: string
  state: 'pronto' | 'sem-autorizacao' | 'indisponivel'
}

export interface AndroidApp {
  package: string
  version: string
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Um elemento da tela do aplicativo, como o Android o descreve. */
export interface AppElement {
  id: number
  parent: number | null
  kind: string
  className: string
  package: string
  resourceId: string
  description: string
  text: string
  /** Nome para pessoas: o texto, a descrição ou o que está dentro dele. */
  label: string
  xpath: string
  /** A forma mais estável de achar o elemento nesta tela. */
  best: 'id' | 'descricao' | 'xpath'
  /** Só a posição na árvore o distingue: qualquer mudança na tela pode quebrar o localizador. */
  fragile: boolean
  box: Box
  /** Dá para tocar, digitar ou marcar. */
  active: boolean
  scrollable: boolean
  password: boolean
  enabled: boolean
  focused: boolean
  /** Recebe as teclas sem ser um campo, como um botão alcançado com Tab. */
  keyed?: boolean
  /** Dica do campo vazio. */
  hint: string
  /** Lugar na árvore, que muda quando a tela muda. */
  path: string
  /** O que está escrito no campo. Só vem para quem executa um teste, e nunca de um campo de senha. */
  value?: string
}

export interface AppScreen {
  width: number
  height: number
  package: string
  /** Parte da tela é uma página web, e o Android pode não mostrar tudo o que há nela. */
  webview: boolean
  elements: AppElement[]
}

export interface MappedElement extends Pick<AppElement, 'kind' | 'className' | 'resourceId' | 'description' | 'text' | 'label' | 'xpath' | 'best' | 'fragile' | 'box' | 'active'> {
  /** Nome para o código, sem repetição na tela. */
  name: string
}

export interface MappedScreen {
  id: number
  name: string
  activity: string
  at: string
  elements: MappedElement[]
}

export interface AppMap {
  package: string
  version: string
  device: string
  startedAt: string
  running: boolean
  /** A pessoa saiu do aplicativo, e o que está na tela não é guardado. */
  outside: boolean
  screens: MappedScreen[]
}

/** Endereço fixo do emulador do SentinelQA, para distingui-lo de outros abertos no computador. */
export const EMULATOR = 'emulator-5580'
export const EMULATOR_NAME = 'Emulador do SentinelQA'

export interface EmulatorState {
  step: 'indisponivel' | 'ausente' | 'baixando' | 'instalando' | 'desligado' | 'ligando' | 'ligado' | 'desligando'
  percent: number
  problem: string | null
  /** Falta ligar a virtualização no computador. */
  virtualization: boolean
}

export const NO_EMULATOR: EmulatorState = { step: 'ausente', percent: 0, problem: null, virtualization: false }

export interface AppNetworkState {
  step: 'desligada' | 'ligando' | 'ligada'
  /** Aplicativo da captura, dono da escolha de endereços. */
  app: string
  /** O emulador do SentinelQA, em que o certificado entra sozinho. */
  own: boolean
  since: string | null
  hosts: { host: string; calls: number; chosen: boolean }[]
  problem: string | null
}

export const NO_NETWORK: AppNetworkState = { step: 'desligada', app: '', own: false, since: null, hosts: [], problem: null }

/** Serviços do próprio Android, que qualquer celular chama o tempo todo. */
export const isSystemHost = (host: string): boolean => /(^|\.)(google|googleapis|gstatic|googleusercontent|googlevideo|youtube|ytimg|android|gvt1|gvt2|doubleclick)\.com$/.test(host)

export interface AndroidState {
  tool: 'ausente' | 'baixando' | 'pronta'
  percent: number
  devices: AndroidDevice[]
  serial: string | null
  link: 'nenhum' | 'conectando' | 'conectado' | 'caiu'
  /** Por que a conexão não aconteceu. */
  problem: string | null
  android: string
  app: AndroidApp | null
  map: AppMap | null
  /** Pasta que recebe cada tela nova do mapa. */
  mapFolder: string | null
  /** Quem está com o celular agora. */
  busy: 'gravacao' | 'teste' | 'agente' | null
  /** O agente parou, e a pessoa usa o celular até mandar continuar. */
  attending: boolean
  /** A gravação espera a pessoa escolher o que conferir. */
  picking: boolean
  /** O aplicativo escolhido fechou por um erro, e o relato ainda pode ser feito. */
  crash: { package: string; at: string } | null
  emulator: EmulatorState
  network: AppNetworkState
}

export const NO_ANDROID: AndroidState = { tool: 'ausente', percent: 0, devices: [], serial: null, link: 'nenhum', problem: null, android: '', app: null, map: null, mapFolder: null, busy: null, attending: false, picking: false, crash: null, emulator: NO_EMULATOR, network: NO_NETWORK }

/** Um teste ou um agente toca na tela agora, e a pessoa só olha. */
export const handsOff = ({ busy, attending }: Pick<AndroidState, 'busy' | 'attending'>): boolean => busy === 'teste' || (busy === 'agente' && !attending)

export interface AndroidFrame {
  /** Null quando o aplicativo protege a tela contra cópia. */
  dataUrl: string | null
  width: number
  height: number
}

export type AndroidInput =
  | { type: 'tocar'; x: number; y: number }
  | { type: 'segurar'; x: number; y: number }
  | { type: 'arrastar'; from: { x: number; y: number }; to: { x: number; y: number }; ms: number }
  | { type: 'texto'; text: string }
  | { type: 'tecla'; key: keyof typeof ANDROID_KEYS }

/** Códigos do Android para cada tecla. */
export const ANDROID_KEYS = { voltar: 4, inicio: 3, apagar: 67, enter: 66, cima: 19, baixo: 20, esquerda: 21, direita: 22 } as const

const KINDS: [RegExp, string][] = [
  [/WebView$/, 'Página web'],
  [/EditText$|AutoCompleteTextView$/, 'Campo'],
  [/CheckBox$/, 'Caixa de seleção'],
  [/Switch$|ToggleButton$/, 'Chave'],
  [/RadioButton$/, 'Opção'],
  [/Spinner$/, 'Lista'],
  [/Button$/, 'Botão'],
  [/ImageView$|\.Image$/, 'Imagem'],
  [/TextView$/, 'Texto'],
]

const FIELD = /EditText$|AutoCompleteTextView$/

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }
const decodeXml = (text: string) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, name: string) => {
    if (name[0] !== '#') return ENTITIES[name] ?? all
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1))
    return code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })

interface Node {
  tag: string
  at: Record<string, string>
  children: Node[]
}

/** Lê só o que o UiAutomator escreve: marcas e atributos. O texto entre elas não interessa. */
function parseTree(xml: string): Node {
  const root: Node = { tag: '', at: {}, children: [] }
  const open = [root]
  // O Android usa aspas simples quando o texto tem aspas duplas.
  for (const [, close, tag, rest, self] of xml.matchAll(/<(\/?)([\w.$:-]+)((?:\s+[\w:-]+=(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g)) {
    if (close) {
      if (open.length > 1) open.pop()
      continue
    }
    const at = Object.fromEntries([...rest!.matchAll(/([\w:-]+)=(?:"([^"]*)"|'([^']*)')/g)].map(([, name, double, single]) => [name!, decodeXml(double ?? single!)]))
    const node = { tag: tag!, at, children: [] }
    open.at(-1)!.children.push(node)
    if (!self) open.push(node)
  }
  return root
}

/** O XPath 1.0 não tem escape: um texto com os dois tipos de aspas precisa ser montado. */
const quotedPath = (text: string) =>
  !text.includes('"') ? `"${text}"` : !text.includes("'") ? `'${text}'` : `concat(${text.split('"').map((part) => `"${part}"`).join(`, '"', `)})`

function boxOf(bounds = ''): Box {
  const [left = 0, top = 0, right = 0, bottom = 0] = (bounds.match(/-?\d+/g) ?? []).map(Number)
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
}

/** O que já está escrito no campo em foco. A dica do campo não conta. */
export function focusedField(xml: string): { text: string; password: boolean } | null {
  const find = (nodes: Node[]): Node | undefined => {
    for (const node of nodes) {
      if (node.at['focused'] === 'true' && FIELD.test(node.at['class'] || node.tag)) return node
      const inside = find(node.children)
      if (inside) return inside
    }
    return undefined
  }
  const at = find(parseTree(xml).children)?.at
  return at ? { text: at['showing-hint'] === 'true' ? '' : (at['text'] ?? ''), password: at['password'] === 'true' } : null
}

/** `typed` traz também o que está escrito nos campos. */
export function readScreen(xml: string, typed = false): AppScreen {
  const hierarchy = parseTree(xml).children.find(({ tag }) => tag === 'hierarchy')
  if (!hierarchy) throw new Error('O celular não informou os elementos desta tela.')
  const elements: AppElement[] = []
  const count = new Map<string, number>()
  const seen = (key: string) => count.set(key, (count.get(key) ?? 0) + 1)
  const visit = (node: Node, parent: number | null, path: string): string => {
    const { at, tag } = node
    const className = at['class'] || tag
    const password = at['password'] === 'true'
    const field = FIELD.test(className)
    // O que a pessoa digitou não descreve a tela, e pode ser uma senha ou um dado pessoal.
    const text = field || password ? '' : (at['text'] ?? '').trim()
    const description = (at['content-desc'] ?? '').trim()
    const hinting = at['showing-hint'] === 'true'
    const hint = field ? (at['hint'] || (hinting ? at['text'] : '') || '').trim() : ''
    const active = ['clickable', 'long-clickable', 'checkable'].some((name) => at[name] === 'true') || field
    const element = {
      id: elements.length,
      parent,
      kind: KINDS.find(([pattern]) => pattern.test(className))?.[1] ?? (active ? 'Item' : 'Bloco'),
      className,
      package: at['package'] ?? '',
      resourceId: at['resource-id'] ?? '',
      description,
      text,
      label: text || description || hint,
      xpath: '',
      best: 'xpath' as const,
      fragile: false,
      box: boxOf(at['bounds']),
      active,
      scrollable: at['scrollable'] === 'true',
      password,
      enabled: at['enabled'] !== 'false',
      focused: at['focused'] === 'true' && field,
      ...(at['focused'] === 'true' && !field ? { keyed: true } : {}),
      hint,
      path,
      ...(typed && field && !password ? { value: hinting ? '' : (at['text'] ?? '') } : {}),
    }
    elements.push(element)
    seen(`id ${element.resourceId}`)
    seen(`desc ${description}`)
    seen(`${className} text ${text}`)
    seen(`hint ${hint}`)
    const inside = children(node, element.id, path)
    if (!element.label && active) element.label = inside
    return element.label
  }
  const children = (node: Node, parent: number | null, path: string): string => {
    const order = new Map<string, number>()
    const total = new Map<string, number>()
    for (const { tag } of node.children) total.set(tag, (total.get(tag) ?? 0) + 1)
    let label = ''
    for (const child of node.children) {
      const at = (order.get(child.tag) ?? 0) + 1
      order.set(child.tag, at)
      const found = visit(child, parent, `${path}/${child.tag}${total.get(child.tag)! > 1 ? `[${at}]` : ''}`)
      label ||= found
    }
    return label
  }
  children(hierarchy, null, '/hierarchy')
  const packages = elements.map((item) => item.package).filter(Boolean)
  return {
    width: Number(hierarchy.at['width']) || Math.max(0, ...elements.map(({ box }) => box.x + box.width)),
    height: Number(hierarchy.at['height']) || Math.max(0, ...elements.map(({ box }) => box.y + box.height)),
    package: packages[0] ?? '',
    webview: elements.some(({ className }) => className.endsWith('WebView')),
    elements: elements.map((item) => {
      const only = (key: string) => count.get(key) === 1
      const { resourceId, description, text, className, path } = item
      if (resourceId && only(`id ${resourceId}`)) return { ...item, best: 'id', xpath: `//${className}[@resource-id=${quotedPath(resourceId)}]` }
      if (description && only(`desc ${description}`)) return { ...item, best: 'descricao', xpath: `//${className}[@content-desc=${quotedPath(description)}]` }
      if (text && only(`${className} text ${text}`)) return { ...item, xpath: `//${className}[@text=${quotedPath(text)}]` }
      return { ...item, xpath: path, fragile: true }
    }),
  }
}

/** Do menor ao maior: o que a pessoa vê naquele ponto é o elemento de dentro. */
export function elementAt({ elements }: AppScreen, x: number, y: number): AppElement | null {
  const inside = elements.filter(({ box }) => x >= box.x && y >= box.y && x < box.x + box.width && y < box.y + box.height)
  const area = ({ box }: AppElement) => box.width * box.height
  return inside.reduce<AppElement | null>((best, item) => (!best || area(item) <= area(best) ? item : best), null)
}

// ---- Elementos em um teste ----

/** Formas de achar o elemento de novo, da mais estável para a menos. Vazio quando só a posição o distingue. */
export function appSelectors({ elements }: AppScreen, { resourceId, description, className, text, hint }: AppElement): string[] {
  const only = (same: (item: AppElement) => boolean) => elements.filter(same).length === 1
  return [
    ...(resourceId && only((item) => item.resourceId === resourceId) ? [`app-id=${resourceId}`] : []),
    ...(description && only((item) => item.description === description) ? [`app-descricao=${description}`] : []),
    ...(text && only((item) => item.className === className && item.text === text) ? [`app-texto=${className}|${text}`] : []),
    ...(hint && only((item) => item.hint === hint) ? [`app-dica=${hint}`] : []),
  ]
}

const isInput = ({ className, password }: AppElement) => password || FIELD.test(className) || /(CheckBox|RadioButton)$/.test(className)

/** O nome pode estar no elemento, no que ele tem dentro ou só no identificador. Um botão dentro de um item é outro elemento. */
function touchNames({ elements }: AppScreen, item: AppElement): string[] {
  const within = new Set([item.id])
  const inner = elements.filter(({ id, parent, active }) => parent !== null && within.has(parent) && !active && within.add(id))
  const texts = [item, ...inner].flatMap(({ text, description }) => [text, description]).filter(Boolean)
  return texts.length ? [...texts, ...(inner.length ? [texts.join(' ')] : [])] : [item.resourceId.split('/').at(-1)!].filter(Boolean)
}

/** O que um toque ou Enter aciona, do menor elemento até o primeiro que recebe toques. */
export function appTouch(screen: AppScreen, at: { x: number; y: number } | 'Enter') {
  const { elements } = screen
  const up = (item: AppElement | null | undefined): AppElement[] => (item ? [item, ...(item.active || item.parent === null ? [] : up(elements[item.parent]))] : [])
  const focused = elements.find(({ focused, keyed }) => focused || keyed)
  const hit = at === 'Enter' ? focused : elementAt(screen, at.x, at.y)
  const field = !!hit && isInput(hit)
  const found = field ? [] : up(hit)
  if (field && at === 'Enter') {
    // A tecla costuma acionar o botão ao lado do campo.
    const parents: number[] = []
    for (let id = hit.parent; id !== null; id = elements[id]!.parent) parents.push(id)
    const inside = (item: AppElement, id: number): boolean => item.parent !== null && (item.parent === id || inside(elements[item.parent]!, id))
    const near = parents.map((id) => elements.filter((item) => item.active && !isInput(item) && inside(item, id))).find((buttons) => buttons.length)
    if (near && near.length <= 3) found.push(...near)
  }
  const place = (item: AppElement) => touchNames(screen, item.parent === null ? item : { ...elements[item.parent]!, active: true }).join(' ').slice(0, 400)
  return { items: found.map((item) => ({ names: touchNames(screen, item), key: `${item.path}|${place(item)}` })), field, blind: false, urls: [] }
}

/** Todos os elementos que servem na primeira forma que acha algum. */
export function matchApp({ elements }: AppScreen, selectors: string[]): AppElement[] {
  for (const selector of selectors) {
    const [, how, value = ''] = /^app-(\w+)=([\s\S]*)$/.exec(selector) ?? []
    const [className, text] = [value.slice(0, value.indexOf('|')), value.slice(value.indexOf('|') + 1)]
    const found = elements.filter((item) => {
      if (!item.box.width || !item.box.height) return false
      switch (how) {
        case 'id':
          return item.resourceId === value
        case 'descricao':
          return item.description === value
        case 'texto':
          return item.className === className && item.text === text
        case 'dica':
          return item.hint === value
        case 'caminho':
          return item.path === value
        default:
          return false
      }
    })
    if (found.length) return found
  }
  return []
}

/** Ponto da tela em milésimos, para servir em outro tamanho. */
export const pointOf = (selectors: string[]): { x: number; y: number } | null => {
  const [, x, y] = /^app-ponto=(\d+)\|(\d+)$/.exec(selectors[0] ?? '') ?? []
  return x ? { x: Number(x) / 1000, y: Number(y) / 1000 } : null
}

/**
 * O que gravar quando a pessoa usa um ponto da tela: o que ela vê ali ou, se ele não se distingue dos outros,
 * o botão ou item em volta. `sure` é false quando só a posição serviu.
 */
export function appTarget(screen: AppScreen, x: number, y: number): { target: Target; element: AppElement | null; sure: boolean } {
  const touched = elementAt(screen, x, y)
  const around: AppElement[] = []
  for (let item = touched; item; item = item.parent === null ? null : screen.elements[item.parent]!) around.push(item)
  // Um bloco que ocupa quase a tela toda não diz onde a pessoa tocou.
  const small = around.filter(({ box }) => box.width * box.height < screen.width * screen.height * 0.5)
  const known = small.find((item) => (item.active || item.text || item.description) && appSelectors(screen, item).length > 0)
  if (known) return { target: { label: short(known.label || nameOf(known)), selectors: appSelectors(screen, known) }, element: known, sure: true }
  const active = small.find((item) => item.active)
  if (active) return { target: { label: short(active.label || active.kind), selectors: [`app-caminho=${active.path}`] }, element: active, sure: false }
  const part = (value: number, total: number) => Math.min(999, Math.max(0, Math.round((value / total) * 1000)))
  const [left, top] = [part(x, screen.width), part(y, screen.height)]
  return { target: { label: `ponto a ${Math.round(left / 10)}% da largura e ${Math.round(top / 10)}% da altura`, selectors: [`app-ponto=${left}|${top}`] }, element: null, sure: false }
}

const short = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 80)
const nameOf = ({ resourceId, kind }: AppElement) => resourceId.split('/').at(-1)!.replace(/_/g, ' ') || kind

/** Janela em que o Android pede uma permissão para o aplicativo que está embaixo dela. */
export const PERMISSION_WINDOW = /^com\.(google\.)?android\.(permissioncontroller|packageinstaller)$/

/** O Android avisa que um aplicativo fechou por erro ou travou com uma janela dele. */
export function crashNotice({ elements }: AppScreen): 'fechou' | 'travou' | null {
  const shows = (id: string) => elements.some(({ resourceId }) => resourceId === `android:id/${id}`)
  return shows('aerr_wait') ? 'travou' : shows('aerr_close') || shows('aerr_restart') ? 'fechou' : null
}

// ---- Mapa das telas ----

/** O que vale a pena guardar: o que se usa e o que se lê. Os blocos de organização ficam de fora. */
const useful = (element: AppElement) => element.box.width > 0 && element.box.height > 0 && (element.active || element.text !== '' || element.description !== '')

/** Números e datas mudam a cada visita e não dizem qual é a tela. */
const steady = (text: string) => text.replace(/\d+/g, '#').toLowerCase()

/** O que identifica a tela, sem os textos que mudam a cada visita. */
function signs(elements: AppElement[]): Map<string, Box> {
  const found = new Map<string, Box>()
  for (const { resourceId, description, text, className, active, box } of elements) {
    if (/^android:id\//.test(resourceId) && !active) continue
    const sign = resourceId || (description && steady(description)) || (active && text && steady(text))
    if (sign) found.set(`${className} ${sign}`, box)
  }
  if (!found.size) for (const { text, className, box } of elements) if (text) found.set(`${className} ${steady(text)}`, box)
  return found
}

function alike(a: Map<string, Box>, b: Map<string, Box>): boolean {
  if (!a.size || !b.size) return a.size === b.size
  const shared = [...a.keys()].filter((sign) => b.has(sign))
  if (shared.length / (a.size + b.size - shared.length) >= 0.7) return true
  // Ao rolar, o que continua à vista sobe ou desce. Ao trocar de aba, a barra comum não sai do lugar.
  return shared.some((sign) => a.get(sign)!.x === b.get(sign)!.x && a.get(sign)!.y !== b.get(sign)!.y && a.get(sign)!.height === b.get(sign)!.height)
}

const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z\d])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)

function unique(wanted: string, taken: Set<string>): string {
  const base = /^\d/.test(wanted) ? `n_${wanted}` : wanted || 'elemento'
  let name = base
  for (let index = 2; taken.has(name); index++) name = `${base}_${index}`
  taken.add(name)
  return name
}

/** Junta as telas visitadas. Rolar completa a mesma tela; voltar a uma tela conhecida não a repete. */
export class ScreenMapper {
  private seen: { screen: MappedScreen; signs: Map<string, Box>; last: Map<string, Box> }[] = []
  private nextId = 1
  private variants = new Map<string, number>()

  constructor(private masked: boolean) {}

  get screens(): MappedScreen[] {
    return this.seen.map(({ screen }) => screen)
  }

  /** `force` guarda como tela nova mesmo que pareça uma já conhecida. */
  add(view: AppScreen, activity: string, force = false): { screen: MappedScreen; isNew: boolean; changed: boolean } {
    const now = signs(view.elements)
    // A mais recente primeiro: é nela que a pessoa costuma estar rolando.
    const known = force ? undefined : [...this.seen].reverse().find((item) => item.screen.activity === activity && (alike(item.last, now) || alike(item.signs, now)))
    if (known) {
      const before = known.screen.elements.length
      known.last = now
      for (const [sign, box] of now) known.signs.set(sign, box)
      this.fill(known.screen, view)
      return { screen: known.screen, isNew: false, changed: known.screen.elements.length > before }
    }
    const names = new Set(this.screens.map(({ name }) => name.toLowerCase()))
    const title = this.titleOf(view, activity)
    let name = title
    for (let index = 2; names.has(name.toLowerCase()); index++) name = `${title} ${index}`
    const screen: MappedScreen = { id: this.nextId++, name, activity, at: new Date().toISOString(), elements: [] }
    this.fill(screen, view)
    this.seen.push({ screen, signs: new Map(now), last: now })
    return { screen, isNew: true, changed: true }
  }

  rename(id: number, name: string): void {
    const found = this.screens.find((screen) => screen.id === id)
    if (found && name.trim()) found.name = name.trim().slice(0, 80)
  }

  remove(id: number): void {
    this.seen = this.seen.filter(({ screen }) => screen.id !== id)
  }

  /** O primeiro texto do alto da tela costuma ser o título. */
  private titleOf({ elements, height }: AppScreen, activity: string): string {
    const top = elements
      .filter(({ text, active, box }) => text && !active && box.y < height * 0.25)
      .sort((a, b) => a.box.y - b.box.y || b.box.height - a.box.height)[0]
    const text = top ? this.visible(top.text) : ''
    return (text.length <= 40 ? text : '') || activity.split('.').at(-1)!.replace(/Activity$/, '') || 'Tela'
  }

  private visible = (text: string) => (this.masked ? maskText(text) : text)

  private fill(screen: MappedScreen, view: AppScreen): void {
    const keyOf = (item: Pick<AppElement, 'className' | 'resourceId' | 'description' | 'text' | 'xpath' | 'fragile'>) =>
      item.fragile ? `${item.className} ${item.resourceId} ${item.description} ${item.text}`.trim() + (item.text || item.description || item.resourceId ? '' : item.xpath) : item.xpath
    const known = new Set(screen.elements.map(keyOf))
    const taken = new Set(screen.elements.map(({ name }) => name))
    for (const element of view.elements.filter(useful)) {
      const { kind, className, resourceId, best, fragile, box, active } = element
      const [description, text, label, xpath] = [element.description, element.text, element.label, element.xpath].map(this.visible) as [string, string, string, string]
      const item = { kind, className, resourceId, description, text, label, xpath, best, fragile, box, active }
      const key = keyOf(item)
      if (known.has(key)) continue
      known.add(key)
      if (!resourceId && !description && text) {
        // Um relógio ou contador muda de texto sem parar: guarda os primeiros e ignora o resto.
        const same = `${screen.id} ${className} ${box.x} ${box.y} ${box.width} ${steady(text)}`
        const times = (this.variants.get(same) ?? 0) + 1
        this.variants.set(same, times)
        if (times > 3) continue
      }
      screen.elements.push({ ...item, name: unique(slug(resourceId.split('/').at(-1) || label || kind), taken) })
    }
  }
}

const cell = (text: string) => text.replace(/\s+/g, ' ').replace(/\|/g, '\\|')
/** Uma planilha executa o que começa com estes sinais. */
const csv = (text: string) => `"${(/^[=+\-@\t]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`

const BEST = { id: 'Identificador', descricao: 'Descrição', xpath: 'XPath' } as const
export const locatorOf = ({ best, resourceId, description, xpath }: Pick<MappedElement, 'best' | 'resourceId' | 'description' | 'xpath'>): string =>
  best === 'id' ? resourceId : best === 'descricao' ? description : xpath

/** Nome do arquivo da imagem de uma tela. */
export const screenFile = ({ id, name }: Pick<MappedScreen, 'id' | 'name'>): string => `${String(id).padStart(2, '0')}-${slug(name).replace(/_/g, '-') || 'tela'}.png`

/** Os mesmos dados em quatro formas: para ler, para planilha, para ferramentas e para testes em Python. */
export function mapFiles(map: AppMap): Record<string, string> {
  const head = `${map.package}${map.version ? ` ${map.version}` : ''}, ${map.device}`
  const markdown = [
    `# Mapa de ${map.package}`,
    '',
    `Versão ${map.version || 'não informada'}, ${map.device}. ${map.screens.length} ${map.screens.length === 1 ? 'tela' : 'telas'}.`,
    ...map.screens.flatMap((screen) => [
      '',
      `## ${screen.name}`,
      '',
      `Activity: \`${screen.activity}\``,
      '',
      `![${cell(screen.name)}](telas/${screenFile(screen)})`,
      '',
      '| Elemento | Tipo | Como localizar | Localizador | XPath |',
      '|---|---|---|---|---|',
      ...screen.elements.map((item) => `| ${cell(item.label) || item.name} | ${item.kind} | ${BEST[item.best]}${item.fragile ? ', frágil' : ''} | \`${cell(locatorOf(item))}\` | \`${cell(item.xpath)}\` |`),
    ]),
  ]
  const rows = map.screens.flatMap((screen) =>
    screen.elements.map((item) =>
      [screen.name, item.name, item.label, item.kind, item.resourceId, item.description, item.text, item.className, item.xpath, BEST[item.best], item.fragile ? 'sim' : 'não', item.box.x, item.box.y, item.box.width, item.box.height]
        .map((value) => csv(String(value)))
        .join(';'),
    ),
  )
  const classes = new Set<string>()
  const python = [
    `"""Localizadores de ${head.replace(/["\\]/g, '')}. Arquivo gerado pelo SentinelQA."""`,
    'from appium.webdriver.common.appiumby import AppiumBy',
    ...map.screens.flatMap((screen) => {
      const name = slug(screen.name).split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('')
      const title = unique(/^\d/.test(name) || !name ? `Tela${name}` : name, classes)
      return [
        '',
        '',
        `class ${title}:`,
        ...(screen.elements.length ? [] : ['    pass']),
        ...screen.elements.map((item) => {
          const by = { id: 'ID', descricao: 'ACCESSIBILITY_ID', xpath: 'XPATH' }[item.best]
          // Um texto em JSON é também um texto válido em Python.
          return `    ${item.name.toUpperCase()} = (AppiumBy.${by}, ${JSON.stringify(locatorOf(item))})${item.fragile ? '  # frágil: depende da posição' : ''}`
        }),
      ]
    }),
  ]
  const { running: _running, outside: _outside, ...data } = map
  return {
    'mapa.md': markdown.join('\n') + '\n',
    // O Excel só reconhece os acentos com esta marca no começo.
    'mapa.csv': '\ufeff' + ['Tela;Nome;Elemento;Tipo;Identificador;Descrição;Texto;Classe;XPath;Como localizar;Frágil;X;Y;Largura;Altura', ...rows].join('\r\n') + '\r\n',
    'mapa.json': JSON.stringify(data, null, 2) + '\n',
    'localizadores.py': python.join('\n') + '\n',
  }
}
