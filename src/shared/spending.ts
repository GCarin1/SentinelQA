import { isLocal, needsKey, type ConnectorId } from './connectors'
import type { TokenUse } from './budget'
import type { AiChoice, Settings } from './types'

/** Tetos em dólar. Null é sem limite. */
export interface SpendLimits {
  /** Cada agente, do início ao fim. */
  run: number | null
  /** Tudo o que este computador gastou desde o dia 1º. */
  month: number | null
}
export const NO_SPEND_LIMITS: SpendLimits = { run: null, month: null }

/** Dólares por 1 milhão de tokens. */
export interface Price {
  priceIn: number
  priceOut: number
}

/** O preço é de um modelo: trocar de modelo não leva o preço junto. */
export const priceKey = (connector: ConnectorId, model: string): string => `${connector}/${model}`

export type SpendKind = 'execucao' | 'mes'

/** Um teto em vigor e quanto dele já foi usado. */
export interface SpendGauge {
  kind: SpendKind
  spent: number
  limit: number
}

/** Como a pessoa decide seguir quando o agente chega ao teto. */
export type SpendChoice = { way: 'aumentar'; limit: number } | { way: 'so-esta' } | { way: 'parar' }

export interface SpendSource {
  name: string
  runs: number
  /** Null quando nenhuma execução desta conexão tem custo conhecido. */
  costUsd: number | null
  /** Execuções com algum pedido sem custo conhecido, que não conta no limite. */
  unpriced: number
}

export interface SpendingView {
  spent: number
  limit: number | null
  sources: SpendSource[]
}

export const WARN_AT = 0.8
/** A soma de centavos quebra em ponto flutuante: 4 x 0,01 fica um pouco abaixo de 80% de 0,05. */
const reached = (spent: number, target: number): boolean => spent >= target - 1e-9
export const isOver = ({ spent, limit }: Pick<SpendGauge, 'spent' | 'limit'>): boolean => reached(spent, limit)
export const isNear = (gauge: Pick<SpendGauge, 'spent' | 'limit'>): boolean => reached(gauge.spent, gauge.limit * WARN_AT) && !isOver(gauge)
/** Arredonda para baixo: 100% só aparece quando o limite foi mesmo alcançado. */
export const percentOf = ({ spent, limit }: Pick<SpendGauge, 'spent' | 'limit'>): number => Math.floor((spent / limit) * 100 + 1e-6)

export const usd = (value: number): string =>
  `US$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: value > 0 && value < 0.01 ? 4 : 2 })}`

export const monthStart = (now = new Date()): Date => new Date(now.getFullYear(), now.getMonth(), 1)
export const monthName = (now = new Date()): string => now.toLocaleDateString('pt-BR', { month: 'long' })
export const nextMonthName = (now = new Date()): string => monthName(new Date(now.getFullYear(), now.getMonth() + 1, 1))

export const BAD_AMOUNT = 'Escreva um valor maior que zero, como 0,50, ou deixe vazio para ficar sem limite.'

/** Lê um valor escrito pela pessoa. Devolve null para o vazio e NaN para o que não é um número sem dúvida. */
export function parseAmount(text: string): number | null {
  const value = text.replace(/US\$|\s/gi, '')
  if (!value) return null
  if (/^\d+(\.\d{3})*,\d+$/.test(value) && (!value.includes('.') || /^\d{1,3}\./.test(value))) return Number(value.replaceAll('.', '').replace(',', '.'))
  // "1.000" pode ser mil ou um: melhor perguntar que adivinhar.
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(value)) return NaN
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN
}

const MAX_LIMIT = 1_000_000

export function checkSpendLimits({ run, month }: SpendLimits): SpendLimits {
  for (const value of [run, month])
    if (value !== null && !(typeof value === 'number' && value >= 0.01 && value <= MAX_LIMIT)) throw new Error(typeof value === 'number' && value > MAX_LIMIT ? 'O limite vai até US$ 1.000.000.' : BAD_AMOUNT)
  return { run, month }
}

export function checkPrices(prices: Record<string, Price>): Record<string, Price> {
  return Object.fromEntries(
    Object.entries(prices).map(([key, { priceIn, priceOut }]) => {
      for (const price of [priceIn, priceOut])
        if (!(typeof price === 'number' && price >= 0 && price < 10_000)) throw new Error('Escreva os dois preços em dólar por milhão de tokens, como 3 e 15.')
      return [key, { priceIn, priceOut }]
    }),
  )
}

/** Custo de uma resposta: o que a conexão informou ou o consumo pelo preço que a pessoa informou. Null é desconhecido. */
export function costOf(answer: { costUsd: number | null; usage?: TokenUse }, price: Price | undefined): number | null {
  if (answer.costUsd !== null) return answer.costUsd
  if (!answer.usage || !price) return null
  return (answer.usage.input * price.priceIn + answer.usage.output * price.priceOut) / 1_000_000
}

/** A escolha tem um custo que o aplicativo consegue contar. */
export function hasKnownCost({ connector, model }: AiChoice, { prices, ideModels }: Pick<Settings, 'prices' | 'ideModels'>): boolean {
  if (connector === 'claude') return true
  if (needsKey(connector)) return Object.hasOwn(prices, priceKey(connector, model))
  const ide = connector === 'ide' ? ideModels[model] : undefined
  return ide !== undefined && ide.priceIn !== null && ide.priceOut !== null
}

/** Com o mês esgotado, só segue o que não é cobrado. */
export const stopsAtMonth = (connector: ConnectorId): boolean => !isLocal(connector)

export const monthOver = (limit: number, now = new Date()): string => `Os ${usd(limit)} de ${monthName(now)} acabaram`

export const pauseText = ({ kind, limit }: SpendGauge): string =>
  kind === 'mes' ? `O agente parou: ${monthOver(limit).replace('Os', 'os')}` : `O agente parou: chegou ao limite de ${usd(limit)} por execução`

export const stoppedText = (saved: number): string =>
  `Parou no limite de gasto.${saved === 0 ? '' : saved === 1 ? ' O teste já salvo fica.' : ` Os ${saved} testes já salvos ficam.`}`
