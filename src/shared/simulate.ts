import { METHODS } from './steps'

/** Resposta combinada para as chamadas que a página faz. Vale para XHR e fetch, nunca para a página em si. */
export interface Simulation {
  /** Vazio vale para qualquer método. */
  method: string
  /** Trecho do endereço. */
  url: string
  effect: Effect
  /** Só em `resposta`. */
  status?: number
  body?: string
  /** Só em `lenta`. */
  seconds?: number
}

export const EFFECTS = ['resposta', 'lenta', 'sem-conexao'] as const
export type Effect = (typeof EFFECTS)[number]
export const MAX_SECONDS = 30

/** Aparece no lugar do texto do status, para uma resposta simulada não passar por real em um relato. */
export const SIMULATED = 'Simulada pelo SentinelQA'

/** A regra mais nova vale quando mais de uma serve. */
export const ruleFor = (rules: Simulation[], method: string, url: string): Simulation | undefined =>
  rules.findLast((rule) => (!rule.method || rule.method === method.toUpperCase()) && url.includes(rule.url))

export function checkSimulation(rule: Simulation): Simulation {
  const url = rule.url.trim()
  const method = rule.method.trim().toUpperCase()
  if (!url) throw new Error('informe o endereço, ou parte dele.')
  if (method && !(METHODS as readonly string[]).includes(method)) throw new Error(`o método ${method} não é aceito.`)
  if (rule.effect === 'sem-conexao') return { method, url, effect: rule.effect }
  if (rule.effect === 'lenta') {
    const { seconds = 0 } = rule
    if (!(seconds > 0 && seconds <= MAX_SECONDS)) throw new Error(`a demora vai de 1 a ${MAX_SECONDS} segundos.`)
    return { method, url, effect: rule.effect, seconds }
  }
  if (rule.effect !== 'resposta') throw new Error('escolha uma resposta, uma demora ou a falta de conexão.')
  const { status = 0, body } = rule
  // Um 1xx ou um redirecionamento não é uma resposta que a página leia.
  if (!Number.isInteger(status) || status < 200 || status > 599 || (status >= 300 && status < 400)) throw new Error('o status simulado é 2xx, 4xx ou 5xx.')
  return { method, url, effect: rule.effect, status, ...(body?.trim() ? { body } : {}) }
}

export function describeSimulation({ method, url, effect, status, body, seconds }: Simulation, quote: (text: string) => string): string {
  const where = `${method ? `${method} ` : ''}${quote(url)}`
  if (effect === 'lenta') return `simulo ${seconds} s de demora em ${where}`
  if (effect === 'sem-conexao') return `simulo falta de conexão em ${where}`
  return `simulo a resposta ${status} em ${where}${body ? ` com o corpo ${quote(body)}` : ''}`
}

/** Cabeçalhos de uma resposta simulada. A página pode estar em outro servidor, então a origem dela é liberada. */
export function simulatedHeaders(body: string | undefined, origin: string | undefined): Record<string, string> {
  let type = 'text/plain; charset=utf-8'
  try {
    JSON.parse(body ?? '')
    type = 'application/json'
  } catch {
    // Um texto qualquer também serve de resposta.
  }
  return {
    ...(body ? { 'Content-Type': type } : {}),
    'Access-Control-Allow-Origin': origin ?? '*',
    ...(origin ? { 'Access-Control-Allow-Credentials': 'true' } : {}),
  }
}

/** A mesma resposta com todas as listas vazias, para ver a tela sem dados. */
export function emptied(body: string | null): string {
  const clear = (value: unknown): unknown => {
    if (Array.isArray(value)) return []
    if (typeof value !== 'object' || value === null) return value
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clear(item)]))
  }
  try {
    return JSON.stringify(clear(JSON.parse(body ?? '')))
  } catch {
    return '[]'
  }
}
