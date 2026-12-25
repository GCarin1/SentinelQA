/** De onde veio a falha de um teste. A IA sugere, e quem decide é a pessoa. */
export const CAUSES = ['sistema', 'teste', 'ambiente'] as const
export type Cause = (typeof CAUSES)[number]
export const CAUSE_LABEL: Record<Cause, string> = { sistema: 'Defeito do sistema', teste: 'Teste desatualizado', ambiente: 'Problema do ambiente' }
export const CAUSE_NEXT: Record<Cause, string> = {
  sistema: 'Relate como bug.',
  teste: 'Corrija o elemento ou edite os passos.',
  ambiente: 'Confira se o ambiente está no ar e execute de novo.',
}

export const CERTAINTIES = ['alta', 'media', 'baixa'] as const
export type Certainty = (typeof CERTAINTIES)[number]
export const CERTAINTY_LABEL: Record<Certainty, string> = { alta: 'certeza alta', media: 'certeza média', baixa: 'certeza baixa' }

/** O que a página mostrava quando o teste parou, já sem senhas. */
export interface SeenAtFailure {
  /** Chamadas que falharam durante o teste, sem os parâmetros. */
  calls: string[]
  /** Erros do console. */
  errors: string[]
  text: string
}

export interface Explanation {
  cause: Cause
  certainty: Certainty
  why: string
  /** O que, na execução, aponta para isso. */
  signs: string[]
}

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T => list.includes(value as T)
const line = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Lê a resposta da IA, ou lança quando ela não serve. */
export function parseExplanation(text: string): Explanation {
  let value: Record<string, unknown> = {}
  try {
    value = Object(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)))
  } catch {
    // Sem JSON, a causa falta e o erro abaixo diz isso.
  }
  const why = line(value['motivo'], 600)
  if (!isOneOf(CAUSES, value['causa']) || !why) throw new Error('A IA não respondeu no formato esperado. Tente de novo.')
  return {
    cause: value['causa'],
    // Sem dizer a certeza, vale a menor.
    certainty: isOneOf(CERTAINTIES, value['certeza']) ? value['certeza'] : 'baixa',
    why,
    signs: (Array.isArray(value['sinais']) ? value['sinais'] : []).map((item) => line(item, 200)).filter(Boolean).slice(0, 4),
  }
}

export interface RunSummary {
  name: string
  startedAt: string
  ok: boolean
  message: string | null
}

const NEAR = 30 * 60_000
const ago = (from: string, to: string) => Math.abs(Date.parse(from) - Date.parse(to))
/** Como foram os outros testes perto da falha: muitos caindo juntos apontam para o ambiente. */
export function nearbyRuns(at: string, others: RunSummary[]): string {
  const near = others.filter(({ startedAt }) => ago(startedAt, at) <= NEAR)
  if (!near.length) return 'Nenhum outro teste rodou perto desta falha.'
  const failed = near.filter(({ ok }) => !ok)
  return [
    `Outros testes até 30 minutos antes ou depois: ${near.length - failed.length} com sucesso e ${failed.length} com falha.`,
    ...failed.slice(0, 5).map(({ name, message }) => `- ${name}: ${(message ?? 'Falhou.').slice(0, 200)}`),
  ].join('\n')
}
