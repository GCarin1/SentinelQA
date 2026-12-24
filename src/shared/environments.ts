import { checkName, type Datum } from './data'
import { ENVIRONMENT_COLORS, PAGE_WAITS, PREFERENCE_CHECKS, STEP_WAITS, type EnvironmentColor, type Preferences } from './preferences'
import type { Step } from './steps'

export const COLOR_LABEL: Record<EnvironmentColor, string> = { azul: 'Azul', verde: 'Verde', ocre: 'Ocre', vinho: 'Vinho', violeta: 'Violeta', cinza: 'Cinza' }

export interface Environment {
  name: string
  /** Endereços sem caminho, como https://homologacao.exemplo.com. */
  site: string
  /** Vazio quando a API está no endereço do site. */
  api: string
  /** Ausente em ambientes salvos por uma versão anterior. */
  data?: Datum[]
  /** Faixa que identifica o ambiente nas telas. */
  color?: EnvironmentColor
  /** Esperas em segundos, quando são diferentes das gerais. */
  stepWait?: number
  pageWait?: number
}

/** Quanto um teste espera, em segundos. O do ambiente vale mais que o geral. */
export function waitsIn({ stepWait, pageWait, environments, environment }: Pick<Preferences, 'stepWait' | 'pageWait'> & { environments: Environment[]; environment: string }): Pick<Preferences, 'stepWait' | 'pageWait'> {
  const own = environments.find(({ name }) => name === environment)
  return { stepWait: own?.stepWait ?? stepWait, pageWait: own?.pageWait ?? pageWait }
}

/** Uma cor de outra versão do aplicativo vale como "Sem cor". */
/** Um tempo que esta versão não conhece vale como o geral, e o ambiente continua. */
export const knownWait = (value: unknown): number | undefined => (STEP_WAITS.includes(value as never) ? (value as number) : undefined)
export const knownPageWait = (value: unknown): number | undefined => (PAGE_WAITS.includes(value as never) ? (value as number) : undefined)
export const knownColor = (value: unknown): EnvironmentColor | undefined => ENVIRONMENT_COLORS.find((color) => color === value)

/** Ambiente da página aberta. Quando dois têm o mesmo endereço, vale o escolhido em Testes. */
export function environmentOf(address: string, environments: Environment[], chosen: string): Environment | null {
  if (!URL.canParse(address)) return null
  const { origin: from } = new URL(address)
  const same = environments.filter(({ site, api }) => site === from || api === from)
  return same.find(({ name }) => name === chosen) ?? same[0] ?? null
}

export function origin(address: string, where: string): string {
  const text = address.trim()
  if (!/^https?:\/\//i.test(text) || !URL.canParse(text)) throw new Error(`${where}: informe um endereço completo, com http ou https.`)
  const url = new URL(text)
  if (url.pathname !== '/' || url.search || url.hash || url.username) throw new Error(`${where}: informe só o endereço do servidor, sem caminho.`)
  return url.origin
}

/** Confere uma lista de dados. Sem ambiente, são os que valem em qualquer um. */
export function checkData(data: Datum[], environment: string): Datum[] {
  const names = new Set<string>()
  return data.map((item) => {
    const name = checkName(item.name)
    if (names.has(name)) throw new Error(environment ? `${environment} já tem o dado ${name}.` : `Já existe um dado chamado ${name}.`)
    names.add(name)
    return { ...item, name }
  })
}

/** Confere e normaliza os ambientes antes de salvar. */
export function checkEnvironments(list: Environment[]): Environment[] {
  const names = new Set<string>()
  return list.map(({ name, site, api, data = [], color, stepWait, pageWait }) => {
    const label = name.trim()
    if (!label) throw new Error('Dê um nome ao ambiente.')
    if (names.has(label.toLowerCase())) throw new Error(`Já existe um ambiente chamado ${label}.`)
    names.add(label.toLowerCase())
    if (color !== undefined && !ENVIRONMENT_COLORS.includes(color)) throw new Error(`${label}: escolha uma cor da lista.`)
    return {
      name: label,
      site: origin(site, `Site de ${label}`),
      api: api.trim() ? origin(api, `API de ${label}`) : '',
      data: checkData(data, label),
      ...(color && { color }),
      ...(stepWait !== undefined && { stepWait: PREFERENCE_CHECKS.stepWait(stepWait) }),
      ...(pageWait !== undefined && { pageWait: PREFERENCE_CHECKS.pageWait(pageWait) }),
    }
  })
}

/** Troca os endereços de qualquer ambiente conhecido pelos do escolhido. Nome vazio mantém os gravados. */
export function inEnvironment<T extends Step>(steps: T[], environments: Environment[], name: string): T[] {
  if (!name) return steps
  const chosen = environments.find((item) => item.name === name)
  if (!chosen) throw new Error(`O ambiente ${name} não existe mais. Escolha outro.`)
  const origins = new Map<string, string>()
  // O site tem prioridade quando o mesmo endereço aparece como site de um ambiente e API de outro.
  for (const { api } of environments) if (api) origins.set(api, chosen.api || chosen.site)
  for (const { site } of environments) origins.set(site, chosen.site)

  const url = (text: string): string => {
    if (!URL.canParse(text)) return text
    const { origin: from, href } = new URL(text)
    const to = origins.get(from)
    if (!to) return text
    // O texto original mantém nomes de dados, como <pedido>, que a normalização codificaria.
    return to + (text.toLowerCase().startsWith(from) ? text : href).slice(from.length)
  }
  const hosts = new Map([...origins].map(([from, to]) => [new URL(from).host, new URL(to).host]))
  const known = [...origins.keys(), ...hosts.keys()].map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(?<![\\w.-])(?:${known.join('|')})(?![\\w.:-])`, 'gi')
  // O trecho conferido pode ser só uma parte do endereço, como "loja.exemplo.com/painel".
  const fragment = (text: string) => text.replace(pattern, (found) => origins.get(found.toLowerCase()) ?? hosts.get(found.toLowerCase()) ?? found)

  return steps.map((step) => {
    if (step.action === 'abrir' || step.action === 'requisicao') return { ...step, url: url(step.url) }
    // Um trecho sem servidor, como /api/pedidos, serve em qualquer ambiente.
    if (step.action === 'simular') return { ...step, url: fragment(step.url) }
    if (step.action === 'ver-url') return { ...step, value: fragment(step.value) }
    return step
  })
}
