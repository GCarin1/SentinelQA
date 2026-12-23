import { crashNotice, locatorOf, PERMISSION_WINDOW, type AppElement, type AppScreen } from './android'
import type { AppElementInfo, AppEvidence, Evidence, Viewport } from './types'

/** Nome da captura da tela do celular em um relato. */
export const APP_IMAGE = 'tela.png'
export const APP_ELEMENT_IMAGE = 'elemento.png'

/** Por que o relato saiu sem a captura. */
export const NO_IMAGE = {
  outro: 'Sem imagem: o aplicativo não estava na frente, e a tela de outro não é guardada.',
  protegida: 'Sem imagem: o aplicativo protege esta tela contra captura.',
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

/**
 * A tela é do aplicativo em teste, ou uma janela do Android sobre ele. Uma permissão pedida por outro aplicativo
 * e o aviso de erro de outro não servem. `crashed` diz se há um registro recente do fechamento dele.
 */
export function ownScreen(screen: AppScreen, front: Front, app: string, crashed: boolean): boolean {
  if (screen.package === app) return true
  if (PERMISSION_WINDOW.test(screen.package)) return front.inTask
  if (screen.package !== 'android') return false
  const notice = crashNotice(screen)
  return notice === 'fechou' ? crashed : notice === 'travou' && front.package === app
}

export function appElementInfo(element: AppElement): AppElementInfo {
  const { kind, label, className, resourceId, description, text, xpath, box } = element
  return { kind, label, className, resourceId, description, text, locator: locatorOf(element), xpath, box }
}

/**
 * O fechamento mais recente do aplicativo, dos últimos 10 minutos. `log` vem de `logcat -b crash -v epoch`, e `now`,
 * do relógio do celular, em segundos. O que é de outro aplicativo é descartado aqui.
 */
export function crashRecord(log: string, now: number, app: string, age = CRASH_AGE): { at: number; text: string } | null {
  interface Block { at: number; owner: string | null; lines: string[] }
  const open = new Map<string, Block>()
  const blocks: Block[] = []
  for (const row of log.split(/\r?\n/)) {
    const [, seconds, pid, thread, tag, text = ''] = /^\s*(\d+)\.\d+\s+(\d+)\s+(\d+)\s+[A-Z]\s+(AndroidRuntime|DEBUG)\s*: ?(.*)$/.exec(row) ?? []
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
  const text = last.lines.join('\n').trim()
  return { at: last.at, text: text.length > CRASH_LIMIT ? `${text.slice(0, CRASH_LIMIT - 10)}\n[cortado]` : text }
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
