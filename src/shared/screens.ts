import { describeLocator, parseLocator, roleName, sameElement } from './locators'
import type { Method } from './methods'
import { isAppStep, type LeafStep, type Step, type Target, type TestCase } from './steps'

/** Maior nome de tela e de elemento. */
export const NAME_LIMIT = 80

export const ELEMENT_STATUS = ['estavel', 'fragil', 'nao-achado'] as const
export type ElementStatus = (typeof ELEMENT_STATUS)[number]
export const STATUS_LABEL: Record<ElementStatus, string> = { estavel: 'Estável', fragil: 'Frágil', 'nao-achado': 'Não achado' }

/** Um elemento do sistema testado, com o nome que aparece nos testes. */
export interface ScreenElement {
  id: string
  name: string
  /** Papel do elemento, como em getByRole. Vazio quando não se sabe. */
  kind: string
  /** Formas de achar, da preferida para a última. */
  selectors: string[]
  /** Resultado da última conferência no site. */
  status: ElementStatus | null
  checkedAt: string | null
}

/** Uma tela do sistema testado. */
export interface SiteScreen {
  id: string
  name: string
  /** Caminho sem o servidor, que muda com o ambiente. */
  url: string
  elements: ScreenElement[]
}

/** Elemento visto na página aberta. */
export interface PageElement {
  name: string
  kind: string
  selectors: string[]
  status: ElementStatus
}

/** Elemento em que a pessoa clicou, com a tela em que ele está. */
export interface PickedElement {
  url: string
  /** Nome sugerido para a tela. */
  screen: string
  element: PageElement
}

export interface ScreenProposal {
  /** Tela que já existe e recebe os elementos, ou null para criar outra. */
  screen: string | null
  name: string
  url: string
  elements: ProposedElement[]
}

export interface ProposedElement {
  /** Elemento que já existe na tela. */
  id: string | null
  name: string
  kind: string
  selectors: string[]
  /** Quantos testes e fluxos usam. */
  uses: number
}

const VARIABLE = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27,}|[0-9a-f]{16,})$/i

/** Caminho que identifica a tela: sem servidor nem busca, e com os números trocados por :id. */
export function screenPath(url: string): string {
  if (!URL.canParse(url, 'http://base.exemplo')) return ''
  const { pathname, hash } = new URL(url, 'http://base.exemplo')
  const path = hash.startsWith('#/') ? `${pathname}${hash.split('?')[0]}` : pathname
  return path.split('/').map((part) => (VARIABLE.test(part) ? ':id' : part)).join('/').replace(/(.)\/$/, '$1')
}

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** Nome para uma tela que ainda não tem um: "/meus-pedidos" vira "Meus pedidos". */
export function screenName(url: string): string {
  const part = screenPath(url).split('/').filter((item) => item && item !== ':id' && item !== '#').at(-1)
  const words = decoded(part ?? '').replace(/\.\w+$/, '').replace(/[-_+]+/g, ' ').trim()
  return words ? words[0]!.toUpperCase() + words.slice(1) : 'Início'
}

const same = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0

/** O nome, com um número no fim quando já está em uso. */
export function freeName(name: string, taken: string[], max = Infinity): string {
  let free = name
  for (let n = 2; taken.some((item) => same(item, free)); n++) free = `${name.slice(0, max - ` ${n}`.length)} ${n}`
  return free
}

/** Papel que se deduz de como o elemento é achado e do que o teste faz com ele. */
export function kindOf(selectors: string[], action = ''): string {
  for (const selector of selectors) {
    const locator = parseLocator(selector)
    const inner = locator.by === 'dentro' ? locator.inner : locator
    if (inner.by === 'papel') return inner.role
  }
  return ({ preencher: 'textbox', selecionar: 'combobox', clicar: 'button' } as Record<string, string>)[action] ?? ''
}

/** Tipo do elemento como a pessoa o chama. */
export const kindName = (kind: string): string => {
  const name = kind ? roleName(kind) : 'texto'
  return name[0]!.toUpperCase() + name.slice(1)
}

/** O que os testes costumam fazer com um elemento deste tipo. */
export function usualAction(kind: string): 'preencher' | 'selecionar' | 'clicar' | 'ver-elemento' {
  if (/^(textbox|searchbox|spinbutton)$/.test(kind)) return 'preencher'
  if (/^(combobox|listbox)$/.test(kind)) return 'selecionar'
  return /^(button|link|checkbox|radio|switch|tab|menuitem)/.test(kind) ? 'clicar' : 'ver-elemento'
}

/** O que a contagem de cada forma de achar diz sobre o elemento. */
export function statusFrom(selectors: string[], counts: number[]): ElementStatus {
  if (!counts.some((count) => count > 0)) return 'nao-achado'
  return counts[0] === 1 && !describeLocator(selectors[0]!).fragile ? 'estavel' : 'fragil'
}

export const targetFrom = ({ id, name, selectors }: Pick<ScreenElement, 'id' | 'name' | 'selectors'>): Target => ({ label: name, selectors, element: id })

/** Troca o alvo de cada passo. O passo que não muda continua o mesmo objeto. */
export function mapTargets<S extends Step>(steps: S[], change: (target: Target, index: number) => Target): S[] {
  return steps.map((step, index) => {
    if (!('target' in step)) return step
    const target = change(step.target, index)
    return target === step.target ? step : { ...step, target }
  })
}

const sameTarget = (a: Target, b: Target) => a.label === b.label && a.element === b.element && JSON.stringify(a.selectors) === JSON.stringify(b.selectors)

/** Atualiza os passos pelos elementos guardados. O que aponta para um elemento apagado continua com a última cópia dele. */
export function relink<S extends Step>(steps: S[], screens: SiteScreen[]): S[] {
  const elements = new Map(screens.flatMap((screen) => screen.elements.map((element) => [element.id, element] as const)))
  return mapTargets(steps, (target) => {
    if (target.element === undefined) return target
    const element = elements.get(target.element)
    if (!element) return { label: target.label, selectors: target.selectors }
    const next = targetFrom(element)
    return sameTarget(next, target) ? target : next
  })
}

/** Caminho da tela em que cada passo acontece, até onde os passos dizem. */
function pathsOf(steps: Step[], methods: Method[], start = ''): string[] {
  let path = start
  return steps.map((step) => {
    if (step.action === 'usar') {
      path = pathAfter(methods.find(({ name }) => name === step.method)?.steps ?? [], path)
      return path
    }
    path = nextPath(step, path)
    return path
  })
}

const nextPath = (step: LeafStep, path: string): string => {
  if (step.action === 'abrir') return screenPath(step.url)
  // Depois de um clique, só a conferência do endereço diz em que tela o teste está.
  if (step.action === 'ver-url' && /^(https?:\/)?\//.test(step.value)) return screenPath(step.value)
  return path
}
const pathAfter = (steps: LeafStep[], path: string): string => steps.reduce((at, step) => nextPath(step, at), path)

/** Aponta passos novos para os elementos já guardados. Na dúvida entre duas telas, o passo fica como está. */
export function adopt<S extends Step>(steps: S[], screens: SiteScreen[], methods: Method[] = [], start = ''): S[] {
  const paths = pathsOf(steps, methods, start)
  return mapTargets(relink(steps, screens), (target, index) => {
    if (target.element !== undefined) return target
    const found = screens.flatMap((screen) => screen.elements.filter((element) => sameElement(element, target)).map((element) => ({ screen, element })))
    const here = found.filter(({ screen }) => screen.url === paths[index])
    const match = here.length ? here : found
    return match.length === 1 ? targetFrom(match[0]!.element) : target
  })
}

export interface ElementUse {
  tests: Pick<TestCase, 'id' | 'name'>[]
  methods: string[]
}

type TestSteps = Pick<TestCase, 'id' | 'name' | 'steps'>

/** Testes e fluxos que usam cada elemento. O teste que chega a ele por um fluxo também conta. */
export function elementUses(tests: TestSteps[], methods: Method[]): Map<string, ElementUse> {
  const uses = new Map<string, ElementUse>()
  const use = (id: string) => uses.get(id) ?? uses.set(id, { tests: [], methods: [] }).get(id)!
  const idsOf = (steps: Step[]) => new Set(steps.flatMap((step) => ('target' in step && step.target.element !== undefined ? [step.target.element] : [])))
  const inside = new Map(methods.map(({ name, steps }) => [name, idsOf(steps)]))
  for (const [name, ids] of inside) for (const id of ids) use(id).methods.push(name)
  for (const { id, name, steps } of tests) {
    const all = new Set([...idsOf(steps), ...steps.flatMap((step) => (step.action === 'usar' ? [...(inside.get(step.method) ?? [])] : []))])
    for (const element of all) use(element).tests.push({ id, name })
  }
  return uses
}

interface Place {
  path: string
  target: Target
  action: string
  owner: string
  put: (target: Target) => void
}

/** Passos com alvo que ainda não apontam para uma tela, na ordem dos testes, com o lugar em que acontecem. */
function loose(tests: TestSteps[], methods: Method[]): { places: Place[]; tests: Map<number, Step[]>; methods: Map<string, LeafStep[]> } {
  const nextTests = new Map<number, Step[]>()
  const nextMethods = new Map<string, LeafStep[]>()
  const places: Place[] = []
  const seen = new Set<string>()
  const scan = <K, S extends Step>(key: K, steps: S[], start: string, owner: string, into: Map<K, S[]>) => {
    const paths = pathsOf(steps, methods, start)
    steps.forEach((step, index) => {
      if (step.action === 'usar') {
        const method = methods.find(({ name }) => name === step.method)
        // O fluxo é um só: vale a tela em que o primeiro teste o usa.
        if (method && !seen.has(method.name)) {
          seen.add(method.name)
          scan(method.name, method.steps, paths[index - 1] ?? start, `fluxo ${method.name}`, nextMethods)
        }
      } else if ('target' in step && step.target.element === undefined && !isAppStep(step)) {
        const put = (target: Target) => void into.set(key, (into.get(key) ?? steps).with(index, { ...step, target }))
        places.push({ path: paths[index]!, target: step.target, action: step.action, owner, put })
      }
    })
  }
  for (const { id, steps } of [...tests].sort((a, b) => a.id - b.id)) scan(id, steps, '', `teste ${id}`, nextTests)
  for (const { name, steps } of methods) if (!seen.has(name)) scan(name, steps, '', `fluxo ${name}`, nextMethods)
  return { places, tests: nextTests, methods: nextMethods }
}

/** Telas e elementos tirados dos testes salvos. Nada muda até a pessoa confirmar. */
export function proposeScreens(tests: TestSteps[], methods: Method[], screens: SiteScreen[]): ScreenProposal[] {
  const proposals = new Map<string, ScreenProposal & { owners: Set<string>[] }>()
  const names = screens.map(({ name }) => name)
  for (const { path, target, action, owner } of loose(tests, methods).places) {
    const known = screens.find(({ url }) => url === path)
    let proposal = proposals.get(path)
    if (!proposal) {
      const name = known?.name ?? freeName(path ? screenName(path) : 'Sem endereço', names)
      if (!known) names.push(name)
      proposals.set(path, (proposal = { screen: known?.id ?? null, name, url: path, elements: [], owners: [] }))
    }
    let at = proposal.elements.findIndex((element) => sameElement(element, target))
    if (at < 0) {
      const saved = known?.elements.find((element) => sameElement(element, target))
      const taken = [...(known?.elements ?? []), ...proposal.elements].map(({ name }) => name)
      proposal.elements.push(
        saved
          ? { id: saved.id, name: saved.name, kind: saved.kind, selectors: saved.selectors, uses: 0 }
          : { id: null, name: freeName(target.label.trim().slice(0, NAME_LIMIT) || 'Elemento', taken), kind: kindOf(target.selectors, action), selectors: target.selectors, uses: 0 },
      )
      proposal.owners.push(new Set())
      at = proposal.elements.length - 1
    }
    proposal.owners[at]!.add(owner)
    proposal.elements[at]!.uses = proposal.owners[at]!.size
  }
  return [...proposals.values()].map(({ owners: _owners, ...proposal }) => proposal)
}

/** Aponta os testes e fluxos para os elementos confirmados. Devolve só o que mudou. */
export function linkConfirmed(tests: TestSteps[], methods: Method[], confirmed: SiteScreen[]): { tests: Map<number, Step[]>; methods: Map<string, LeafStep[]> } {
  const found = loose(tests, methods)
  for (const { path, target, put } of found.places) {
    const element = confirmed.find(({ url }) => url === path)?.elements.find((item) => sameElement(item, target))
    if (element) put(targetFrom(element))
  }
  return found
}

/** Confere uma tela escrita à mão ou lida de um arquivo. */
export function checkScreen(screen: SiteScreen, others: SiteScreen[]): SiteScreen {
  const name = screen.name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT)
  if (!name) throw new Error('Dê um nome à tela.')
  if (others.some((item) => same(item.name, name))) throw new Error(`Já existe uma tela chamada ${name}.`)
  const names: string[] = []
  const elements = screen.elements.map((element) => {
    const label = element.name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT)
    if (!label) throw new Error('Dê um nome ao elemento.')
    if (names.some((item) => same(item, label))) throw new Error(`Já existe um elemento chamado ${label} nesta tela.`)
    names.push(label)
    if (!element.selectors.length) throw new Error(`O elemento ${label} não tem como ser achado.`)
    return { ...element, name: label }
  })
  return { ...screen, name, url: screen.url.trim() ? screenPath(screen.url.trim()) : '', elements }
}

/** Junta à tela do endereço os elementos que faltam nela. Cria a tela quando ainda não há uma. */
export function withElements(screens: SiteScreen[], url: string, name: string, found: PageElement[]): { screen: SiteScreen; names: string[] } {
  const known = screens.find((screen) => screen.url === url)
  const screen: SiteScreen = known ?? { id: '', name: freeName(name, screens.map((item) => item.name)), url, elements: [] }
  const elements = [...screen.elements]
  const names = found.map((element) => {
    const saved = elements.find((item) => sameElement(item, element))
    if (saved) return saved.name
    const label = freeName(element.name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT) || 'Elemento', elements.map((item) => item.name))
    elements.push({ id: '', name: label, kind: element.kind, selectors: element.selectors, status: element.status, checkedAt: null })
    return label
  })
  return { screen: { ...screen, elements }, names }
}
