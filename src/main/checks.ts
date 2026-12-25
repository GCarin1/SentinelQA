import { TIME_METRICS } from '../shared/page-time'
import { checkExamples } from '../shared/data'
import { callMethod, checkMethodName, editedMethod, type Method } from '../shared/methods'
import { WCAG_LEVELS } from '../shared/accessibility'
import { checkAccepted, PROBLEM_LEVELS, type Accepted } from '../shared/problems'
import { pathParts } from '../shared/response'
import { checkScreen, ELEMENT_STATUS, type SiteScreen } from '../shared/screens'
import type { TestSession } from '../shared/session'
import { checkSimulation, EFFECTS } from '../shared/simulate'
import { KEYS, METHODS, STATES, type LeafStep, type Step, type Target, type TestCase } from '../shared/steps'
import { parseFolder, parseTags } from '../shared/tags'

// ---- Validação ----
// O arquivo pode ter sido editado ou vir de outra pessoa: só passa o que tem a forma esperada.

/** Conteúdo fora da forma esperada, com o lugar em que está. */
export class Damaged extends Error {
  constructor(readonly where: string) {
    super(`O perfil está danificado (${where}). Nada foi importado.`)
  }
}
export const damaged = (where: string) => new Damaged(where)

export type Check<T> = (value: unknown, where: string) => T
export type Checked<S> = { [K in keyof S]: S[K] extends Check<infer T> ? T : never }

export const string: Check<string> = (value, where) => {
  if (typeof value !== 'string') throw damaged(where)
  return value
}
export const number: Check<number> = (value, where) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw damaged(where)
  return value
}
export const date: Check<string> = (value, where) => {
  if (Number.isNaN(Date.parse(string(value, where)))) throw damaged(where)
  return value as string
}
export const oneOf =
  <T extends string>(options: readonly T[]): Check<T> =>
  (value, where) => {
    if (!options.includes(value as T)) throw damaged(where)
    return value as T
  }
export const matching =
  (pattern: RegExp): Check<string> =>
  (value, where) => {
    if (!pattern.test(string(value, where))) throw damaged(where)
    return value as string
  }
export const nullable =
  <T>(check: Check<T>): Check<T | null> =>
  (value, where) =>
    value === null ? null : check(value, where)
export const array =
  <T>(check: Check<T>): Check<T[]> =>
  (value, where) => {
    if (!Array.isArray(value)) throw damaged(where)
    return value.map((item, index) => check(item, `${where} ${index + 1}`))
  }
export const record: Check<Record<string, unknown>> = (value, where) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw damaged(where)
  return value as Record<string, unknown>
}
export const map: Check<Record<string, string>> = (value, where) =>
  Object.fromEntries(Object.entries(record(value, where)).map(([key, item]) => [key, string(item, where)]))
export const boolean: Check<boolean> = (value, where) => {
  if (typeof value !== 'boolean') throw damaged(where)
  return value
}
export const optional =
  <T>(check: Check<T>): Check<T | undefined> =>
  (value, where) =>
    value === undefined ? undefined : check(value, where)
export const object =
  <S extends Record<string, Check<any>>>(shape: S): Check<Checked<S>> =>
  (value, where) => {
    const source = record(value, where)
    return Object.fromEntries(Object.entries(shape).map(([key, check]) => [key, check(source[key], `${where}, ${key}`)])) as Checked<S>
  }

export const viewport = object({ width: number, height: number })
const target: Check<Target> = (value, where) => {
  const { element } = record(value, where)
  return {
    ...object({ label: string, selectors: array(string) })(value, where),
    ...(element === undefined ? {} : { element: string(element, where) }),
  }
}
export const webUrl = matching(/^https?:\/\//i)

const fieldPath: Check<string> = (value, where) => {
  if (!pathParts(string(value, where))) throw damaged(where)
  return value as string
}

const accepted: Check<Accepted> = (value, where) => {
  const item = object({ rule: string, title: string, elements: array(string), marks: optional(array(string)), reason: string, by: string, at: string, until: optional(string) })(value, where)
  try {
    return checkAccepted(item as Accepted)
  } catch {
    throw damaged(where)
  }
}

const leafStep: Check<LeafStep> = (value, where) => {
  const source = record(value, where)
  const action = source['action']
  const text = (key: string) => string(source[key], where)
  switch (action) {
    case 'abrir':
      return { action, url: webUrl(source['url'], where) }
    case 'voltar':
    case 'recarregar':
      return { action }
    case 'ver-estado':
      return { action, target: target(source['target'], where), state: oneOf(STATES)(source['state'], where) }
    case 'voltar-tela':
      return { action }
    case 'abrir-app':
      return { action, app: text('app') }
    case 'tocar':
    case 'segurar':
    case 'rolar-ate':
    case 'clicar':
    case 'duplo-clique':
    case 'passar-mouse':
    case 'arrastar':
    case 'soltar':
    case 'ver-elemento':
      return { action, target: target(source['target'], where) }
    case 'preencher':
      return {
        action,
        target: target(source['target'], where),
        value: text('value'),
        ...(source['secret'] === true ? { secret: true } : {}),
      }
    case 'enviar-arquivo':
      return { action, target: target(source['target'], where), name: text('name'), size: number(source['size'], where), ...(source['content'] === undefined ? {} : { content: text('content') }) }
    case 'selecionar':
    case 'ver-valor':
      return { action, target: target(source['target'], where), value: text('value') }
    case 'tecla':
      return { action, value: oneOf(KEYS)(source['value'], where) }
    case 'ver-texto':
    case 'nao-ver-texto':
    case 'ver-url':
      return { action, value: text('value') }
    case 'requisicao':
      return {
        action,
        method: oneOf(METHODS)(source['method'], where),
        url: text('url'),
        status: number(source['status'], where),
        ...(source['body'] === undefined ? {} : { body: text('body') }),
        ...(source['contains'] === undefined ? {} : { contains: text('contains') }),
        ...(source['headers'] === undefined ? {} : { headers: map(source['headers'], where) }),
        ...(source['fields'] === undefined ? {} : { fields: array(object({ path: fieldPath, value: string }))(source['fields'], where) }),
        ...(source['save'] === undefined ? {} : { save: array(object({ name: string, path: fieldPath }))(source['save'], where) }),
      }
    case 'ver-evento':
      return { action, event: text('event'), ...(source['params'] === undefined ? {} : { params: array(object({ path: string, value: string }))(source['params'], where) }) }
    case 'simular': {
      const optional = <T>(key: string, check: Check<T>) => (source[key] === undefined ? {} : { [key]: check(source[key], where) })
      try {
        return {
          action,
          ...checkSimulation({
            method: text('method'),
            url: text('url'),
            effect: oneOf(EFFECTS)(source['effect'], where),
            ...optional('status', number),
            ...optional('body', string),
            ...optional('seconds', number),
          }),
        }
      } catch {
        throw damaged(where)
      }
    }
    case 'parar-simulacao':
      return { action }
    case 'ver-acessibilidade':
      return {
        action,
        ...(source['target'] === undefined ? {} : { target: target(source['target'], where) }),
        level: oneOf(WCAG_LEVELS)(source['level'], where),
        impact: oneOf(PROBLEM_LEVELS)(source['impact'], where),
        ...(source['accepted'] === undefined ? {} : { accepted: array(accepted)(source['accepted'], where) }),
      }
    case 'ver-tempo':
      return { action, metric: oneOf(TIME_METRICS)(source['metric'], where), limit: number(source['limit'], where) }
    case 'ver-seguranca':
      return {
        action,
        impact: oneOf(PROBLEM_LEVELS)(source['impact'], where),
        ...(source['accepted'] === undefined ? {} : { accepted: array(accepted)(source['accepted'], where) }),
      }
    case 'ver-tela':
      return {
        action,
        name: text('name'),
        tolerance: number(source['tolerance'], where),
        ...(source['ignore'] === undefined ? {} : { ignore: array(string)(source['ignore'], where) }),
      }
    default:
      throw damaged(where)
  }
}

export const method: Check<Method> = (value, where) => {
  const read = object({ name: string, params: array(string), steps: array(leafStep) })(value, where)
  try {
    return editedMethod({ ...read, name: checkMethodName(read.name, []) }, read.steps)
  } catch {
    throw damaged(where)
  }
}

export const siteScreen: Check<SiteScreen> = (value, where) => {
  const element = object({
    id: string,
    name: string,
    kind: string,
    selectors: array(string),
    status: nullable(oneOf(ELEMENT_STATUS)),
    checkedAt: nullable(date),
  })
  try {
    return checkScreen(object({ id: string, name: string, url: string, elements: array(element) })(value, where), [])
  } catch {
    throw damaged(where)
  }
}

export const steps =
  (methods: Method[]): Check<Step[]> =>
  (value, where) =>
    array<Step>((item, at) => {
      const source = record(item, at)
      if (source['action'] !== 'usar') return leafStep(item, at)
      try {
        return callMethod(methods, string(source['method'], at), map(source['values'], at))
      } catch {
        throw damaged(at)
      }
    })(value, where)

export const table = object({ columns: array(string), rows: array(array(string)) })
export const testCase =
  (
    methods: Method[],
  ): Check<
    Pick<TestCase, 'feature' | 'name' | 'steps' | 'examples' | 'tags' | 'covers' | 'folder' | 'session' | 'viewport' | 'createdAt'>
  > =>
  (value, where) => {
    // Ausentes em perfis de versões anteriores.
    const { examples, tags = [], covers = [], folder = '', session = '' } = record(value, where)
    const test = {
      ...object({ feature: string, name: string, steps: steps(methods), viewport: nullable(viewport), createdAt: date })(value, where),
      tags: parseTags(array(string)(tags, where).join(' ')),
      covers: array(object({ doc: string, rule: string }))(covers, where),
      folder: parseFolder(string(folder, where)),
      session: oneOf(['', 'limpa', 'atual'])(session, where) as TestSession,
    }
    if (examples === undefined || examples === null) return { ...test, examples: null }
    const parsed = table(examples, where)
    try {
      return { ...test, examples: checkExamples(parsed, test.steps) }
    } catch {
      throw damaged(where)
    }
  }
