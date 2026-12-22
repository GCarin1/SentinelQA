import { ideName } from './ide'

export const EFFORTS = { '': 'O padrão do modelo', low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo' } as const
export type Effort = keyof typeof EFFORTS

/** O que a pessoa quer que a IDE use nos pedidos do SentinelQA. Modelo vazio é o do chat. */
export interface IdeModel {
  model: string
  effort: Effort
  /** Só o Cursor aceita, como 300k. */
  context: string
  /** Dólares por 1 milhão de tokens, para estimar o custo. Null não estima. */
  priceIn: number | null
  priceOut: number | null
}
export const NO_IDE_MODEL: IdeModel = { model: '', effort: '', context: '', priceIn: null, priceOut: null }

/** Nome do agente que o aplicativo cria na IDE para fixar o modelo. */
export const IDE_AGENT = 'sentinelqa'

export function checkIdeModel({ model, effort, context, priceIn, priceOut }: IdeModel): IdeModel {
  const name = model.trim()
  const size = context.trim().toLowerCase()
  if (name && !/^[\w.:/@() -]{1,80}$/.test(name)) throw new Error('O nome do modelo tem um caractere que a IDE não aceita.')
  if (!Object.hasOwn(EFFORTS, effort)) throw new Error('Esforço inválido.')
  if (size && !/^\d{1,5}[km]?$/.test(size)) throw new Error('Escreva o contexto como 300k ou 1m.')
  for (const price of [priceIn, priceOut]) if (price !== null && !(price >= 0 && price < 10_000)) throw new Error('Preço inválido.')
  return { model: name, effort: name ? effort : '', context: name ? size : '', priceIn, priceOut }
}

/** O texto que inicia a escuta. Com um modelo escolhido, quem atende é o agente criado para ele. */
export const idePrompt = (client: string, { model }: IdeModel = NO_IDE_MODEL): string => {
  const rest = 'chame esperar_pedido, responda cada pedido com responder_pedido e continue até a ferramenta avisar que a escuta terminou.'
  if (!model) return `Use as ferramentas do SentinelQA: ${rest}`
  return `${client === 'cursor' ? `/${IDE_AGENT} ` : ''}Use o agente ${IDE_AGENT} para atender o SentinelQA, sem responder no lugar dele: ${rest}`
}

export function modelLabel(client: string, { model, effort, context }: IdeModel): string {
  if (!model) return `${ideName(client)}, modelo do chat`
  return [ideName(client), model, effort && `esforço ${EFFORTS[effort].toLowerCase()}`, context && `contexto ${context}`].filter(Boolean).join(', ')
}

/** A IDE não informa o consumo. Quatro caracteres por token é a aproximação usual. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4)

export function estimateCost(input: number, output: number, { priceIn, priceOut }: IdeModel): number | null {
  return priceIn === null || priceOut === null ? null : (input * priceIn + output * priceOut) / 1_000_000
}
