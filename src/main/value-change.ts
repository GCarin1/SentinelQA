import { applyChanges, evidentChange, numberIn, parseChanges, pathText, valueQuestion, type Change, type ChangedValue, type SeenValue, type ValueSource } from '../shared/change-value'
import { MASK, maskText } from '../shared/mask'
import type { Simulation } from '../shared/simulate'
import type { NetworkDetail, ValueChange } from '../shared/types'
import { firstJson } from './agents/organize'
import type { SiteBrowser, TargetElement } from './browsers/embedded'

const MAX_TEXT = 200
/** A página pode demorar para repetir a chamada. */
const RELOAD_TIME = 10_000
const PAINT_TIME = 3_000

/** Texto do elemento e do item em que ele está: a linha da tabela, o item da lista ou o primeiro bloco com mais texto que ele. */
const READ_VALUE = `function () {
  const read = (el) => (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ')
  const text = this.localName === 'select' ? read(this.selectedOptions[0] || this) : 'value' in this && this.localName !== 'button' && this.localName !== 'li' ? String(this.value) : read(this)
  let place = this.closest('tr, li, [role=row], [role=listitem]')
  if (!place || place === this) for (place = this.parentElement; place && place !== document.body && read(place).length <= text.length + 1; ) place = place.parentElement
  return { text, around: place ? read(place).slice(0, 400) : '', secret: this.type === 'password' }
}`

/** Endereço que a simulação usa. Os parâmetros ficam só quando a página chama o mesmo caminho com outros. */
export function simulatedUrl({ method, url }: Pick<NetworkDetail, 'method' | 'url'>, all: Pick<NetworkDetail, 'method' | 'url'>[]): string {
  const base = url.split(/[?#]/)[0]!
  const others = all.some((other) => other.method === method && other.url !== url && other.url.split(/[?#]/)[0] === base)
  return others ? url : base
}

/** Mudar um valor pela tela: acha a API que o fornece, simula a resposta com o conteúdo novo e confere o resultado na página. */
export class ValueChanger {
  private current: { selector: string; seen: SeenValue; page: string } | null = null
  private asked = 0

  constructor(
    private browser: SiteBrowser,
    private options: {
      emit: (value: ValueChange | null) => void
      /** Pergunta à IA escolhida em Configurações e registra o gasto. `room` é o que cabe em um pedido, em letras. */
      ask: <T>(title: string, prompt: (room: number) => string, read: (text: string) => T) => Promise<T>
      mask: () => boolean
    },
  ) {}

  async start(target: TargetElement): Promise<void> {
    const { text, around, secret } = await this.browser.callOn<{ text: string; around: string; secret: boolean }>(target.objectId, READ_VALUE)
    if (secret) throw new Error('Uma senha não pode ser mudada pela API.')
    if (!text) throw new Error('Este elemento não mostra um valor. Clique com o botão direito sobre o texto.')
    if (text.length > MAX_TEXT) throw new Error('Este elemento tem muito texto. Clique com o botão direito só sobre o valor.')
    this.browser.endCapture()
    this.current = { selector: target.info.selector, seen: { text, around }, page: this.browser.url }
    this.options.emit({ element: target.name, text, asked: ++this.asked })
  }

  end(): void {
    if (!this.current) return
    this.current = null
    this.options.emit(null)
  }

  async apply(input: string): Promise<ChangedValue> {
    const wanted = input.trim()
    const { current, browser } = this
    if (!current) throw new Error('Escolha de novo o valor na página.')
    if (!wanted) throw new Error('Escreva o valor novo.')
    if (wanted === current.seen.text) throw new Error('O valor novo é igual ao que já está na tela.')
    if (current.page !== browser.url) throw new Error('A página mudou. Escolha de novo o valor.')
    const responses = await browser.jsonResponses()
    // A resposta mais nova de cada endereço é a que está na tela. Ela já traz os valores mudados antes.
    const latest = responses.filter(({ entry }, index) => responses.findIndex(({ entry: other }) => other.method === entry.method && other.url === entry.url && other.requestBody === entry.requestBody) === index)
    if (!latest.length) throw new Error('Esta página não recebeu dados de uma API. O valor pode já vir pronto do servidor ou estar no código da página. Recarregue e tente de novo.')
    const entries = latest.map(({ entry }) => entry)
    const sources: ValueSource[] = latest.map(({ entry, body }) => ({ method: entry.method, url: entry.url, body }))

    const evident = evidentChange(sources, current.seen, wanted)
    const { source, changes } = evident ? { source: evident.source, changes: [evident.change] } : await this.askAi(sources, current.seen, wanted)
    const entry = entries[source]!
    // Em GraphQL, um endereço só atende a pedidos diferentes, e a simulação não os distingue.
    if (entries.some((other) => other !== entry && other.method === entry.method && other.url === entry.url))
      throw new Error(`A página usa ${entry.method} ${new URL(entry.url).pathname} para pedidos diferentes, e a simulação trocaria a resposta de todos. Este valor não pode ser mudado por aqui.`)
    const body = applyChanges(sources[source]!.body, changes)
    const rule: Simulation = { method: entry.method, url: simulatedUrl(entry, entries), effect: 'resposta', status: entry.status!, body: JSON.stringify(body) }
    const others = browser.simulations.filter((item) => item.method !== rule.method || item.url !== rule.url)
    await browser.simulate([...others, rule])
    const shown = (await browser.replay(rule, RELOAD_TIME)) ? await this.appears(current.selector, wanted) : null
    // O próximo valor parte do que está na tela agora.
    if (shown && this.current === current) this.current = { ...current, seen: { ...current.seen, text: wanted }, page: browser.url }
    return { method: rule.method, url: rule.url, byAi: !evident, shown, fields: changes.map(({ path, value }) => ({ path: pathText(path), from: this.old(sources[source]!, path), to: String(value) })) }
  }

  private old({ body }: ValueSource, path: Change['path']): string {
    return String(path.reduce<any>((value, key) => value?.[key], body))
  }

  private async askAi(sources: ValueSource[], seen: SeenValue, wanted: string): Promise<{ source: number; changes: Change[] }> {
    const cover = this.options.mask() ? maskText : (text: string) => text
    const shown = sources.map(({ method, url, body }) => {
      try {
        return { method, url: cover(url), body: JSON.parse(cover(JSON.stringify(body))) as unknown }
      } catch {
        // Sem poder cobrir os dados com segurança, a resposta não vai para a IA.
        return { method, url: cover(url), body: {} }
      }
    })
    let question!: ReturnType<typeof valueQuestion>
    return this.options.ask(
      `Mudar valor da tela: ${cover(seen.text).slice(0, 80)}`,
      (room) => (question = valueQuestion(shown, { text: cover(seen.text), around: cover(seen.around) }, cover(wanted), room)).prompt,
      (text) => {
        const { source, changes } = parseChanges(firstJson(text), question, sources)
        // A IA viu o valor coberto: o de verdade entra aqui.
        return { source, changes: changes.map((change) => (String(change.value).includes(MASK) ? { ...change, value: wanted } : change)) }
      },
    )
  }

  /** A página mostra o valor novo no lugar do antigo. */
  private async appears(selector: string, wanted: string): Promise<boolean> {
    const read = `(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      return el ? (el.localName === 'select' ? el.selectedOptions[0]?.text ?? '' : 'value' in el && !/^(button|li)$/.test(el.localName) ? String(el.value) : el.innerText || '').trim().replace(/\\s+/g, ' ') : ''
    })()`
    const number = numberIn(wanted)
    for (const end = Date.now() + PAINT_TIME; ; await new Promise((resolve) => setTimeout(resolve, 100))) {
      const text = await this.browser.evaluate<string>(read).catch(() => '')
      if (text.toLowerCase().includes(wanted.toLowerCase().replace(/\s+/g, ' ')) || (number !== null && numberIn(text) === number)) return true
      if (Date.now() > end) return false
    }
  }
}
