import type { TestCase } from './steps'
import { parseTags } from './tags'

export const SUITE_GOALS = ['fumaca', 'regressao', 'reteste', 'outro'] as const
export type SuiteGoal = (typeof SUITE_GOALS)[number]
export const GOAL_LABEL: Record<SuiteGoal, string> = { fumaca: 'Fumaça', regressao: 'Regressão', reteste: 'Reteste', outro: 'Outro' }

/** Conjunto de testes com um objetivo. Entram os que têm qualquer uma das etiquetas. */
export interface Suite {
  id: string
  name: string
  goal: SuiteGoal
  tags: string[]
}

export const foldName = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

export function testsOfSuite<T extends Pick<TestCase, 'tags'>>({ tags }: Pick<Suite, 'tags'>, tests: T[]): T[] {
  const wanted = new Set(tags.map(foldName))
  return tests.filter((test) => test.tags?.some((tag) => wanted.has(foldName(tag))))
}

export function checkSuite(suite: Suite, others: Suite[]): Suite {
  const name = suite.name.replace(/\s+/g, ' ').trim().slice(0, 80)
  if (!name) throw new Error('Dê um nome à suíte.')
  if (others.some((item) => item.id !== suite.id && foldName(item.name) === foldName(name))) throw new Error(`Já existe uma suíte chamada ${name}.`)
  const tags = parseTags(suite.tags.join(' '))
  if (!tags.length) throw new Error('Informe ao menos uma etiqueta para a suíte.')
  return { id: suite.id, name, goal: suite.goal, tags }
}

/** Confere a lista inteira, na ordem em que está guardada. */
export const checkSuites = (suites: Suite[]): Suite[] =>
  suites.reduce<Suite[]>((done, suite) => {
    if (!suite.id || done.some(({ id }) => id === suite.id)) throw new Error('Há duas suítes com a mesma identificação.')
    return [...done, checkSuite(suite, done)]
  }, [])

const PREFIX = 'suite:'
/** Como um agendamento guarda a escolha de uma suíte. */
export const suiteGroup = ({ id }: Pick<Suite, 'id'>): string => PREFIX + id
export const suiteOf = (group: string, suites: Suite[]): Suite | undefined =>
  group.startsWith(PREFIX) ? suites.find(({ id }) => id === group.slice(PREFIX.length)) : undefined
export const isSuiteGroup = (group: string): boolean => group.startsWith(PREFIX)
