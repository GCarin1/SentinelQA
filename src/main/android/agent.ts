import { appSelectors, crashNotice, matchApp, PERMISSION_WINDOW, type AppElement, type AppScreen } from '../../shared/android'
import type { BrowserPort } from '../browsers/port'
import type { Driver, PageElement, PageSnapshot } from '../driver'
import { AppDriver, listOf } from './driver'
import type { Android } from './index'

/** O que o agente usa de um navegador. No celular, só uma parte existe. */
export type AgentPort = Pick<BrowserPort, 'url' | 'hosts' | 'failures' | 'consoleErrors' | 'detail' | 'draft' | 'preview' | 'reset' | 'keepSession' | 'attend' | 'focus'>
export type AgentDriver = Pick<Driver, 'perform' | 'snapshot' | 'stopSimulating' | 'restart' | 'guard' | 'fill' | 'hide' | 'secretsKept'> & {
  /** Rola a tela. Devolve false quando ela já estava no fim. */
  scroll?(down: boolean): Promise<boolean>
}

/** Janelas do Android que fazem parte do uso de qualquer aplicativo: permissões e avisos de erro. */
const isSystem = (name: string) => name === 'android' || PERMISSION_WINDOW.test(name)

/** O celular nas mãos de um agente. `clear` apaga os dados do aplicativo no começo de cada cenário. */
export function agentPhone(android: Pick<Android, 'phone' | 'attend' | 'shoot' | 'reporter'>, app: string, clear: boolean, signal: AbortSignal): { port: AgentPort; driver: AgentDriver } {
  const phone = new AppDriver(android.phone, clear)
  const started = Date.now()
  const port: AgentPort = {
    url: app,
    hosts: new Set([app]),
    failures: () => [],
    consoleErrors: () => [],
    detail: () => null,
    async draft(title, _request, place) {
      const { reporter } = android
      // Um celular que não responde agora não encerra o agente: o bug sai sem imagem.
      const shot = await android.shoot().then((taken) => reporter.check(taken, app, (Date.now() - started) / 1000)).catch(() => reporter.unseen(app))
      const [element = null] = shot.screen && place ? matchApp(shot.screen, [place].flat()) : []
      return { id: '', ...reporter.draft(shot, element, title) }
    },
    preview: () => Promise.reject(new Error('A tela do celular já aparece ao vivo.')),
    reset: clear ? async () => phone.restart() : undefined,
    async keepSession() {
      phone.keepData()
      port.reset = undefined
    },
    attend: (here) => android.attend(here),
  }
  return {
    port,
    driver: {
      perform: (step, stop) => phone.perform(step, stop),
      snapshot: async () => describeApp(await phone.still(signal), app),
      stopSimulating: async () => {},
      restart: () => phone.restart(),
      fill: (step) => phone.fill(step),
      hide: (text) => phone.hide(text),
      secretsKept: () => phone.secretsKept(),
      get guard() {
        return phone.guard
      },
      set guard(guard) {
        phone.guard = guard
      },
      scroll: (down) => phone.scroll(down, signal),
    },
  }
}

/** A tela como a IA a lê. O que é de outros aplicativos do celular não sai dele. */
export function describeApp(screen: AppScreen, app: string): PageSnapshot {
  const page = { url: app, title: '', app: true }
  if (screen.package !== app && !isSystem(screen.package)) {
    return { ...page, elements: [], text: 'O aplicativo não está na frente. Use "abrir-app" para abri-lo do começo.' }
  }
  const mine = screen.elements.filter((item) => item.package === app || isSystem(item.package))
  const notice = crashNotice(screen)
  return {
    ...page,
    elements: mine.filter((item) => shown(item) && !insideNamed(screen, item)).map((item) => toElement(screen, item)),
    text: [
      notice === 'fechou' && 'O Android avisa que o aplicativo fechou por um erro.',
      notice === 'travou' && 'O Android avisa que o aplicativo parou de responder.',
      listOf(screen) && 'Esta tela rola: pode haver mais elementos acima ou abaixo.',
      screen.webview && 'Parte desta tela é uma página web, e alguns elementos podem faltar.',
    ]
      .filter(Boolean)
      .join('\n'),
  }
}

const shown = ({ box, active, text, description }: AppElement) => box.width > 0 && box.height > 0 && (active || text !== '' || description !== '')

/** O texto de um botão já é o nome dele: repetido, só gastaria espaço. */
function insideNamed({ elements }: AppScreen, item: AppElement): boolean {
  if (item.active) return false
  for (let up = item.parent; up !== null; up = elements[up]!.parent) if (elements[up]!.active) return elements[up]!.label === item.label
  return false
}

function toElement(screen: AppScreen, item: AppElement): PageElement {
  const own = appSelectors(screen, item)
  /** Em uma lista, o identificador se repete, e o que distingue o item é o texto dentro dele. */
  const inner = own.length ? [] : inside(screen, item).map((child) => (child.active ? [] : appSelectors(screen, child))).find((found) => found.length) ?? []
  const selectors = own.length ? own : inner
  return {
    kind: item.password ? 'input password' : item.kind.toLowerCase(),
    label: (item.label || item.resourceId.split('/').at(-1)!.replace(/_/g, ' ') || item.kind).replace(/\s+/g, ' ').slice(0, 200),
    value: item.value ?? '',
    options: [],
    disabled: !item.enabled,
    ...(selectors.length ? {} : { notes: ['só a posição o distingue'] }),
    selectors: selectors.length ? selectors : [`app-caminho=${item.path}`],
  }
}

function inside({ elements }: AppScreen, root: AppElement): AppElement[] {
  const ids = new Set([root.id])
  // A árvore vem na ordem: quem está dentro aparece depois.
  return elements.filter(({ id, parent }) => parent !== null && ids.has(parent) && ids.add(id))
}
