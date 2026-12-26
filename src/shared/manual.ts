/** Testes feitos por uma pessoa: o roteiro, passo a passo, e a sessão exploratória, com objetivo e tempo. */

export interface ScriptStep {
  action: string
  expected: string
}

/** Roteiro de um teste manual. */
export interface Script {
  id: number
  feature: string
  title: string
  /** O que precisa estar pronto antes. */
  before: string
  steps: ScriptStep[]
  createdAt: string
}
export type ScriptText = Omit<Script, 'id' | 'createdAt'>

export const RESULTS = ['passou', 'falhou', 'bloqueado'] as const
export type StepResult = (typeof RESULTS)[number]
export const RESULT_LABEL: Record<StepResult, string> = { passou: 'Passou', falhou: 'Falhou', bloqueado: 'Bloqueado' }

export const NOTES = ['nota', 'problema', 'duvida', 'tela'] as const
export type NoteKind = (typeof NOTES)[number]
export const NOTE_LABEL: Record<NoteKind, string> = { nota: 'Nota', problema: 'Problema', duvida: 'Dúvida', tela: 'Tela' }

export interface SessionNote {
  at: string
  kind: NoteKind
  text: string
  /** Página aberta na hora, sem os parâmetros. */
  url: string
  /** Arquivo da captura. */
  image?: string
}

interface Work {
  id: number
  title: string
  startedAt: string
  /** Null enquanto está em andamento. */
  finishedAt: string | null
  environment: string
  /** Bugs relatados durante o trabalho. `step` é o passo do roteiro. */
  /** `item` é o instante do relato, quando ele está dentro de um bug com vários. */
  bugs: { id: number; step?: number; item?: string }[]
}
export interface ScriptRun extends Work {
  kind: 'roteiro'
  script: number
  feature: string
  before: string
  /** Cópia dos passos: mudar o roteiro depois não muda o que foi executado. */
  steps: (ScriptStep & { result: StepResult | null; note: string })[]
}
export interface ExploratorySession extends Work {
  kind: 'sessao'
  minutes: number
  notes: SessionNote[]
  /** Páginas visitadas, na ordem. */
  pages: string[]
  /** Chamadas que falharam. */
  calls: string[]
  /** Conclusão da pessoa. */
  summary: string
}
export type ManualWork = ScriptRun | ExploratorySession

export const MAX_SCRIPT_STEPS = 100
export const SESSION_MINUTES = [30, 60, 90, 120] as const
const MAX_TEXT = 2_000
const MAX_PAGES = 200

const clip = (text: unknown, max = MAX_TEXT): string => (typeof text === 'string' ? text.trim().slice(0, max) : '')

/** Confere o que a pessoa escreveu. Passos vazios saem. */
export function checkScript({ feature, title, before, steps }: ScriptText): ScriptText {
  const next = { feature: clip(feature, 120), title: clip(title, 200), before: clip(before), steps: steps.map(({ action, expected }) => ({ action: clip(action), expected: clip(expected) })).filter(({ action, expected }) => action || expected) }
  if (!next.title) throw new Error('Dê um nome ao roteiro.')
  if (!next.steps.length) throw new Error('Escreva pelo menos um passo.')
  if (next.steps.length > MAX_SCRIPT_STEPS) throw new Error(`Um roteiro tem até ${MAX_SCRIPT_STEPS} passos.`)
  const missing = next.steps.findIndex(({ action }) => !action)
  if (missing >= 0) throw new Error(`Diga o que fazer no passo ${missing + 1}.`)
  return next
}

export function checkSession(goal: string, minutes: number): { title: string; minutes: number } {
  const title = clip(goal, 300)
  if (!title) throw new Error('Escreva o objetivo da sessão.')
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) throw new Error('O tempo da sessão vai de 5 a 480 minutos.')
  return { title, minutes }
}

export type RunState = StepResult | 'incompleto'
export const STATE_LABEL: Record<RunState, string> = { ...RESULT_LABEL, incompleto: 'Incompleto' }

/** O pior resultado vence. Sem falha nem bloqueio, um passo sem resposta deixa o roteiro incompleto. */
export function stateOf({ steps }: Pick<ScriptRun, 'steps'>): RunState {
  const has = (result: StepResult | null) => steps.some((step) => step.result === result)
  return has('falhou') ? 'falhou' : has('bloqueado') ? 'bloqueado' : has(null) ? 'incompleto' : 'passou'
}

/** O primeiro passo ainda sem resultado, ou o último. */
export const currentStep = ({ steps }: Pick<ScriptRun, 'steps'>): number => {
  const next = steps.findIndex(({ result }) => result === null)
  return next < 0 ? steps.length - 1 : next
}

/** Endereço que pode ser guardado: sem parâmetros, onde costumam ir dados. */
export const plainUrl = (url: string): string => (/^https?:/.test(url) ? url.replace(/[?#].*$/s, '').replace(/\/\/[^/@]*@/, '//') : '')

/** Junta sem repetir e sem crescer para sempre. */
export const joined = (list: string[], more: string[]): string[] => [...new Set([...list, ...more.filter(Boolean)])].slice(0, MAX_PAGES)

export const minutesBetween = (from: string, to: string): number => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000))

/** Título e texto de um bug aberto a partir do passo de um roteiro. */
export function bugOfStep(run: ScriptRun, index: number): { title: string; description: string } {
  const step = run.steps[index]
  if (!step) throw new Error('Este passo não existe.')
  return {
    title: `${run.title}: passo ${index + 1}`.slice(0, 200),
    description: [
      `Passos:\n${run.steps.slice(0, index + 1).map(({ action }, position) => `${position + 1}. ${action}`).join('\n')}`,
      `Resultado atual: ${step.note || 'a confirmar'}`,
      `Resultado esperado: ${step.expected || 'a confirmar'}`,
      ...(run.before ? [`Antes de começar: ${run.before}`] : []),
    ].join('\n\n'),
  }
}

/** Bugs do trabalho sem repetição: dois relatos do mesmo passo podem estar no mesmo bug. */
export const bugsOf = ({ bugs }: Pick<ManualWork, 'bugs'>) => bugs.filter(({ id, step }, index) => bugs.findIndex((other) => other.id === id && other.step === step) === index)

/** Resumo em Markdown, para guardar ou colar onde a pessoa quiser. `bugs` são os que ainda existem. */
export function workToMarkdown(work: ManualWork, bugs: { id: number; title: string }[]): string {
  const day = (date: string) => new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ')
  const known = bugsOf(work).flatMap(({ id, step }) => bugs.filter((bug) => bug.id === id).map(({ title }) => `- Bug ${id}: ${oneLine(title)}${step === undefined ? '' : ` (passo ${step + 1})`}`))
  const list = (title: string, lines: string[]) => (lines.length ? [`## ${title}`, '', ...lines, ''] : [])
  const facts = [
    `- Início: ${day(work.startedAt)}`,
    `- Duração: ${minutesBetween(work.startedAt, work.finishedAt ?? new Date().toISOString())} min${work.kind === 'sessao' ? ` de ${work.minutes} min` : ''}`,
    ...(work.environment ? [`- Ambiente: ${work.environment}`] : []),
  ]
  if (work.kind === 'roteiro')
    return [
      `# Teste manual: ${oneLine(work.title)}`, '', `- Resultado: ${STATE_LABEL[stateOf(work)]}`, ...facts, '',
      ...(work.before ? ['## Antes de começar', '', work.before, ''] : []),
      '## Passos', '',
      ...work.steps.flatMap(({ action, expected, result, note }, index) => [
        `${index + 1}. ${oneLine(action)}`,
        ...(expected ? [`   - Esperado: ${oneLine(expected)}`] : []),
        `   - ${result ? RESULT_LABEL[result] : 'Sem resultado'}${note ? `: ${oneLine(note)}` : ''}`,
      ]), '',
      ...list('Bugs', known),
    ].join('\n').trimEnd() + '\n'
  return [
    `# Sessão exploratória: ${oneLine(work.title)}`, '', ...facts, '',
    ...(work.summary ? ['## Conclusão', '', work.summary, ''] : []),
    ...NOTES.toReversed().flatMap((kind) =>
      list({ nota: 'Notas', problema: 'Problemas', duvida: 'Dúvidas', tela: 'Telas' }[kind], work.notes.filter((note) => note.kind === kind).flatMap(({ at, text, url, image }) => [
        `- ${new Date(at).toLocaleTimeString('pt-BR', { timeStyle: 'short' })} ${oneLine(text) || NOTE_LABEL[kind]}${url ? ` (${url})` : ''}`,
        ...(image ? ['', `  ![${oneLine(text) || 'Tela guardada'}](${image})`, ''] : []),
      ])),
    ),
    ...list('Bugs', known),
    ...list('Chamadas com falha', work.calls.map((call) => `- ${call}`)),
    ...list('Páginas visitadas', work.pages.map((page) => `- ${page}`)),
  ].join('\n').trimEnd() + '\n'
}
