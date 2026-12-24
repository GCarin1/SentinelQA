import { erasingWord, forbiddenWord, hasLimits, siteAllowed, siteOf, siteRefusal, wordRefusal } from '../shared/agent-limits'
import type { AgentLimits } from '../shared/preferences'
import type { LeafStep } from '../shared/steps'
import { normalizeUrl, requestUrl, type BrowserPort } from './browsers/port'
import { delay, type Guard, type PageSnapshot, type Touch } from './driver'
import { LEADING_TO } from './driver-scripts'

/** Uma regra da pessoa barrou a ação. Não é uma falha do sistema testado. */
export class LimitRefusal extends Error {
  constructor(
    message: string,
    /** Regra, elemento e página: o que uma liberação cobre. */
    readonly key: string,
    /** O que foi barrado, em poucas palavras. */
    readonly what: string,
  ) {
    super(message)
  }
}

type Site = Pick<BrowserPort, 'url' | 'busy' | 'evaluate' | 'open' | 'leave'>
const plain = (url: string) => url.replace(/#.*$/, '')

/** Faz valer os limites do agente. Existe um por execução, e as liberações da pessoa somem com ele. */
export class Limiter implements Guard {
  private released = new Set<string>()
  /** Site fora da lista em que a pessoa deixou entrar. Vale até o agente sair dele. */
  private visiting = ''
  private inside = false
  /** Última página permitida em que o agente esteve. */
  private last = ''
  private moved = false
  private step: LeafStep | null = null
  private what = ''
  /** Destinos de links barrados: abrir o endereço seria o mesmo que clicar. */
  private closed = new Map<string, { name: string; word: string; key: string }>()
  /** Nome do que a ação em andamento usou de uma liberação. */
  used: string | null = null
  /** Última recusa. */
  refusal: LimitRefusal | null = null

  constructor(
    /** Lidos a cada ação: uma mudança vale para quem já está em execução. */
    private limits: () => AgentLimits,
    /** Null em um aplicativo, que não tem endereço. */
    private site: Site | null,
  ) {}

  get active(): boolean {
    return hasLimits(this.limits())
  }

  /** Há uma lista de sites, que toma o lugar dos endereços do pedido. */
  get listed(): boolean {
    return this.limits().sites.length > 0
  }

  release(key: string): void {
    this.released.add(key)
  }

  private get page(): string {
    return this.site?.url ?? ''
  }

  private refuse(message: string, key: string, what: string): never {
    throw (this.refusal = new LimitRefusal(message, key, what))
  }

  /** Gasta a liberação, se houver uma. */
  private spend(key: string, what: string): boolean {
    if (!this.released.delete(key)) return false
    this.used = what
    return true
  }

  private key(rule: string, element: string, page = this.page): string {
    return JSON.stringify([rule, element, page])
  }

  private outside(url: string): string | null {
    const host = siteOf(url)
    return host && host !== this.visiting && !siteAllowed(host, this.limits().sites) ? host : null
  }

  private checkSite(url: string, element: string): void {
    const host = this.outside(url)
    if (!host) return
    const key = this.key(`site ${host}`, element)
    if (!this.spend(key, host)) this.refuse(siteRefusal(host), key, host)
    this.visiting = host
    this.inside = false
  }

  /** Página cujas chamadas e cujo console não vão para a IA. */
  hides = (page: string): boolean => this.outside(page) !== null

  // ---- Guard: no instante da ação ----

  async touch({ items, field, blind, urls }: Touch): Promise<void> {
    const { words } = this.limits()
    const step = this.step
    const label = step && 'target' in step && !field ? step.target.label : ''
    const element = items[0]?.key ?? label
    const names = [...items.flatMap((item) => item.names), label].filter(Boolean)
    this.what = element
    if (blind && words.length) {
      const name = label || 'Enter'
      const key = this.key('quadro', element)
      if (!this.spend(key, name)) this.refuse(`Não acionei "${name}": é um quadro de outra página, e não dá para conferir os limites do agente nele.`, key, name)
    }
    const passed = new Set<string>()
    for (const name of names) {
      const word = forbiddenWord(name, words.filter((item) => !passed.has(item)))
      if (!word) continue
      const key = this.key(`palavra ${word}`, element)
      if (!this.spend(key, name)) {
        for (const { url, get } of urls) {
          const others = await this.leading(url, get)
          if (others.length && others.every((item) => item.name)) this.closed.set(`${get} ${plain(url)}`, { name, word, key })
        }
        this.refuse(wordRefusal(name, word), key, name)
      }
      passed.add(word)
    }
    for (const { url } of urls) this.checkSite(url, element)
  }

  follow(url: string): void {
    this.checkSite(url, this.what)
  }

  // ---- Em volta de cada passo ----

  /** `shown` é o endereço da requisição como foi escrito, sem os valores secretos. */
  async perform(step: LeafStep, act: () => Promise<void>, shown?: string): Promise<void> {
    this.used = null
    this.refusal = null
    if (!this.active) return act()
    this.step = step
    this.what = 'target' in step ? step.target.label : step.action
    if (step.action === 'abrir') await this.checkAddress(normalizeUrl(step.url))
    else {
      const host = this.outside(this.page)
      // A página pode ter ido embora sozinha depois da última ação.
      if (host) await this.goBack(host, 'sozinha')
      if (step.action === 'requisicao') await this.checkAddress(requestUrl(step.url, this.page), step.method, shown)
    }
    if (!this.outside(this.page)) this.note()
    let failure: unknown = null
    try {
      await act()
    } catch (error) {
      if (error instanceof LimitRefusal) throw error
      failure = error
    }
    this.moved = true
    await this.arrive()
    if (failure) throw failure
  }

  /** O que a página tem que leva ao endereço. `name` falta no que não é proibido. */
  private async leading(url: string, get: boolean): Promise<{ key: string; name: string | undefined }[]> {
    if (!this.site || plain(url) === plain(this.page)) return []
    const { words } = this.limits()
    const found = await this.site.evaluate<Touch['items']>(LEADING_TO(url, get)).catch(() => [])
    return found.map(({ names, key }) => ({ key, name: names.find((name) => forbiddenWord(name, words)) }))
  }

  /** Abrir ou chamar direto o endereço que um botão proibido usaria é o mesmo que acioná-lo. */
  private async checkAddress(url: string, method?: string, shown = siteOf(url) ?? ''): Promise<void> {
    this.what = `${method ?? 'abrir'} ${url}`
    this.checkSite(url, this.what)
    const { words } = this.limits()
    if (!words.length || !this.site) return
    const refuse = (name: string, word: string, key: string) => {
      if (!this.spend(key, name)) this.refuse(wordRefusal(name, word), key, name)
    }
    const get = !method || /^(GET|HEAD|OPTIONS)$/i.test(method)
    const at = `${get} ${plain(url)}`
    const known = this.closed.get(at)
    if (known && forbiddenWord(known.name, words)) {
      // A liberação do botão vale para o endereço dele, na página em que ele estava.
      if (!this.spend(known.key, known.name)) this.refuse(wordRefusal(known.name, known.word), known.key, known.name)
      this.closed.delete(at)
      return
    }
    if (method && !get) {
      let path = new URL(url).pathname
      try {
        path = decodeURIComponent(path)
      } catch {
        // Um endereço mal codificado é conferido como veio.
      }
      const word = forbiddenWord(path, words) ?? (/^DELETE$/i.test(method) ? erasingWord(words) : null)
      if (word) return refuse(`${method} ${shown}`, word, this.key(`palavra ${word}`, this.what))
    }
    const found = await this.leading(url, get)
    // Um endereço com outro link comum, como o do carrinho, continua livre.
    const [first] = found
    if (first?.name && found.every(({ name }) => name)) {
      const word = forbiddenWord(first.name, words)!
      refuse(first.name, word, this.key(`palavra ${word}`, first.key))
    }
  }

  /** Confere onde a ação deixou o navegador. */
  private async arrive(): Promise<void> {
    if (!this.site) return
    const { page } = this
    const host = this.outside(page)
    if (host) return this.goBack(host, this.what)
    this.note()
  }

  /** Guarda a página permitida e percebe que uma visita liberada terminou. */
  private note(): void {
    const { page } = this
    const now = siteOf(page)
    if (now === null) return
    if (now === this.visiting) this.inside = true
    else {
      if (this.inside) this.visiting = ''
      this.last = page
    }
  }

  /** Sai do site e conta a recusa, a não ser que a pessoa a tenha liberado. */
  private async goBack(host: string, element: string): Promise<void> {
    const key = this.key(`site ${host}`, element, this.last)
    if (this.spend(key, host)) {
      this.visiting = host
      this.inside = true
      return
    }
    const way = await this.leave()
    this.refuse(siteRefusal(host, way), key, host)
  }

  private async leave(): Promise<'voltei' | 'antes' | 'parado'> {
    const { site } = this
    // A página que já estava aberta é da pessoa: o agente só não a usa.
    if (!site || !this.moved) return 'parado'
    if (this.last) {
      for (let tries = 0; tries < 3 && this.outside(this.page); tries++) {
        const from = site.url
        await site.leave().catch(() => {})
        for (let wait = 0; wait < 30 && (site.url === from || site.busy); wait++) await delay(100)
      }
      if (this.outside(this.page) || !siteOf(this.page)) await site.open(this.last).catch(() => {})
      if (!this.outside(this.page)) return 'voltei'
    }
    await this.blank()
    return 'antes'
  }

  private async blank(): Promise<void> {
    await this.site?.evaluate("void setTimeout(() => location.replace('about:blank'), 0)").catch(() => {})
    await delay(300)
    this.last = ''
  }

  /** Lê a página, e nunca a de um site fora da lista. `told` recebe cada saída que o agente não pediu. */
  async read(snapshot: () => Promise<PageSnapshot>, told: (refusal: LimitRefusal) => void): Promise<PageSnapshot> {
    for (let tries = 0; tries < 3; tries++) {
      const host = this.outside(this.page)
      if (host && !this.moved) break
      if (host) {
        const stopped = await this.goBack(host, 'sozinha').then(() => null, (error: unknown) => error)
        if (stopped instanceof LimitRefusal) told(stopped)
        else if (stopped) throw stopped
        continue
      }
      const page = await snapshot()
      if (!this.outside(page.url)) {
        if (!this.outside(this.page)) this.note()
        return page
      }
    }
    // Uma página que sempre leva para fora não pode ficar aberta.
    if (this.moved) await this.blank()
    return { url: '', title: '', text: '', elements: [] }
  }
}
