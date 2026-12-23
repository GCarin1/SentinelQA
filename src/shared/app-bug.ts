import { crashNotice, locatorOf, PERMISSION_WINDOW, type AppElement, type AppScreen } from './android'
import type { AppElementInfo, AppEvidence, Evidence, Viewport } from './types'

/** Nome da captura da tela do celular em um relato. */
export const APP_IMAGE = 'tela.png'
export const APP_ELEMENT_IMAGE = 'elemento.png'

/** Por que o relato saiu sem a captura. */
export const NO_IMAGE = {
  outro: 'Sem imagem: o aplicativo não estava na frente, e a tela de outro não é guardada.',
  protegida: 'Sem imagem: o aplicativo protege esta tela contra captura.',
  incerta: 'Sem imagem: não deu para confirmar que só o aplicativo estava na tela.',
  falhou: 'Sem imagem: o celular não devolveu a captura.',
  fechou: 'Sem imagem: o aplicativo fechou antes de o SentinelQA confirmar uma tela dele.',
  antiga: 'Sem imagem: esta execução é de uma versão anterior. Execute o teste de novo para incluir a tela.',
} as const

const CRASH_LIMIT = 8_000
const CRASH_AGE = 10 * 60

/** O que o Android diz estar na frente. */
export interface Front {
  package: string
  activity: string
  /** O aplicativo em teste está na mesma tarefa, embaixo do que aparece. */
  inTask: boolean
}

const COMPONENT = /\s([\w.]+)\/([\w.$]+)/
const taskOf = (line: string) => /\st(\d+)\b/.exec(line)?.[1]

/** Lê as linhas `ResumedActivity` e `Hist` do estado das telas do Android. */
export function readFront(output: string, app: string): Front {
  const lines = output.split(/\r?\n/)
  const resumed = lines.find((line) => line.includes('ResumedActivity') && COMPONENT.test(line)) ?? ''
  const [, name = '', activity = ''] = COMPONENT.exec(resumed) ?? []
  const task = taskOf(resumed)
  return {
    package: name,
    activity: activity.startsWith('.') ? name + activity : activity,
    inTask: name === app || (!!task && lines.some((line) => line.includes('Hist') && COMPONENT.exec(line)?.[1] === app && taskOf(line) === task)),
  }
}

interface Window {
  title: string
  owner: string
  type: string
  visible: boolean
}

/** Depois de um travamento, `dumpsys window` repete por horas as janelas daquele momento. Só valem as de agora. */
export const nowOnScreen = (output: string): string => output.replace(/^WINDOW MANAGER LAST ANR[\s\S]*?(?=^WINDOW MANAGER )/gm, '')

/** Lê as janelas de `dumpsys window`. Cada campo vale na primeira vez em que aparece no bloco da janela. */
function readWindows(output: string): Window[] {
  return nowOnScreen(output)
    .split(/^\s*Window #\d+ (?=Window\{)/m)
    .slice(1)
    .map((block) => ({
      title: /^Window\{\S+ u\d+ (.*?)\}?:?\s*$/m.exec(block)?.[1] ?? '',
      owner: /\bpackage=([\w.]+)/.exec(block)?.[1] ?? '',
      type: /\bty=(\w+)/.exec(block)?.[1] ?? '',
      visible: (/\bisVisible=(\w+)/.exec(block) ?? /\bisReadyForDisplay\(\)=(\w+)/.exec(block))?.[1] === 'true',
    }))
}

/** Telas, janelas flutuantes e avisos rápidos de aplicativos. O Android 8 usa os números. */
const APP_WINDOW = /^(BASE_APPLICATION|APPLICATION|APPLICATION_STARTING|APPLICATION_OVERLAY|TOAST|PHONE|PRIORITY_PHONE|SYSTEM_ALERT|SYSTEM_OVERLAY|SYSTEM_ERROR|[123]|2002|2003|2005|2006|2007|2010|2038)$/
/** O que o próprio Android desenha. */
const NEUTRAL = /^android$|^com\.android\.systemui$|^io\.appium\./

/**
 * Por que a tela não pode entrar no relato, ou null quando nela só há o aplicativo em teste e as janelas do Android sobre ele.
 * A captura pega a tela inteira: em tela dividida ou com uma janela flutuante, o outro aplicativo sairia junto.
 */
export function foreign(screen: AppScreen, front: Front, windows: string, app: string): 'outro' | 'incerta' | null {
  const visible = readWindows(windows).filter((item) => item.visible)
  if (!visible.length) return 'incerta'
  // A tela inicial aparece atrás de um aviso de erro.
  const home = /^HOME=([\w.]+)\//m.exec(windows)?.[1]
  if (visible.some(({ owner, type }) => owner !== app && owner !== home && APP_WINDOW.test(type) && !NEUTRAL.test(owner) && !PERMISSION_WINDOW.test(owner))) return 'outro'
  if (screen.package === app) return null
  if (PERMISSION_WINDOW.test(screen.package)) return front.inTask ? null : 'outro'
  // O título da janela de erro traz o processo que fechou ou travou.
  const mine = visible.some(({ title }) => /^Application (?:Error|Not Responding): (\S+)$/.exec(title)?.[1]?.split(':')[0] === app)
  return screen.package === 'android' && crashNotice(screen) && mine ? null : 'outro'
}

/** Corta em um espaço ou quebra de linha, para não deixar metade de um dado que o mascaramento reconheceria inteiro. */
function shorten(text: string, size: number): string {
  if (text.length <= size) return text
  const part = text.slice(0, size)
  const end = Math.max(part.lastIndexOf('\n'), part.lastIndexOf(' '))
  return part.slice(0, end > size / 2 ? end : size).trimEnd()
}

/** Título de um relato. As senhas saem antes do corte. */
export const elementTitle = ({ label, kind }: AppElement, clean: (text: string) => string): string => `Problema em ${shorten(clean(label || kind).replace(/\s+/g, ' '), 50)}`

export function appElementInfo(element: AppElement): AppElementInfo {
  const { kind, label, className, resourceId, description, text, xpath, box } = element
  return { kind, label, className, resourceId, description, text, locator: locatorOf(element), xpath, box }
}

/**
 * O fechamento mais recente do aplicativo, dos últimos 10 minutos. `log` vem de `logcat -b crash -v epoch`, e `now`,
 * do relógio do celular, em segundos. O que é de outro aplicativo é descartado aqui.
 */
export function crashRecord(log: string, now: number, app: string, age = CRASH_AGE, clean = (text: string) => text): { at: number; text: string } | null {
  interface Block { at: number; owner: string | null; lines: string[] }
  const open = new Map<string, Block>()
  const blocks: Block[] = []
  for (const row of log.split(/\r?\n/)) {
    const [, seconds, pid, thread, tag, text = ''] = /^\s*(\d+\.\d+)\s+(\d+)\s+(\d+)\s+[A-Z]\s+(AndroidRuntime|DEBUG)\s*: ?(.*)$/.exec(row) ?? []
    if (!tag) continue
    // Dois aplicativos podem fechar juntos, com as linhas misturadas.
    const key = `${tag} ${pid} ${thread}`
    let block = open.get(key)
    // O Android reaproveita os números de processo: o que vem depois é outro fechamento.
    if (block && Number(seconds) - block.at > 2) block = undefined
    if (tag === 'DEBUG' ? /^\*\*\* \*\*\*/.test(text) : !block && /^FATAL EXCEPTION/.test(text)) {
      block = { at: Number(seconds), owner: null, lines: [] }
      blocks.push(block)
    }
    if (!block) {
      open.delete(key)
      continue
    }
    open.set(key, block)
    // Só a primeira identificação vale: a mensagem do erro pode ter qualquer texto.
    block.owner ??= (tag === 'DEBUG' ? />>> (\S+) <<</ : /^Process: ([^\s,]+)/).exec(text)?.[1]?.split(':')[0] ?? null
    block.lines.push(text)
  }
  const mine = blocks.filter(({ at, owner }) => owner === app && at >= now - Math.min(age, CRASH_AGE) && at <= now + 5)
  const last = mine.reduce<Block | null>((best, block) => (!best || block.at >= best.at ? block : best), null)
  if (!last) return null
  const text = clean(last.lines.join('\n').trim())
  return { at: last.at, text: text.length > CRASH_LIMIT ? `${shorten(text, CRASH_LIMIT - 10)}\n[cortado]` : text }
}

/** Página, elemento e requisição não existem em um aplicativo: os dados dele ficam em `app`. */
export const appEvidence = (app: AppEvidence, viewport: Viewport, capturedAt: string): Evidence => ({
  pageUrl: '',
  pageTitle: '',
  viewport,
  userAgent: app.device,
  capturedAt,
  element: null,
  request: null,
  consoleErrors: [],
  app,
})

/** Passa por `clean` tudo o que veio da tela, dos passos e do registro. */
export const cleanApp = (app: AppEvidence, clean: (text: string) => string): AppEvidence => ({
  ...app,
  element: app.element && {
    ...app.element,
    label: clean(app.element.label),
    resourceId: clean(app.element.resourceId),
    description: clean(app.element.description),
    text: clean(app.element.text),
    locator: clean(app.element.locator),
    xpath: clean(app.element.xpath),
  },
  steps: app.steps.map(clean),
  crash: app.crash && clean(app.crash),
})

/** Aplicativo e tela, sem o endereço completo da activity. */
export const appPlace = ({ package: name, activity }: Pick<AppEvidence, 'package' | 'activity'>): string => [name, activity.split('.').at(-1)].filter(Boolean).join(', ')
