import { checkName, mapTexts, nameValues, secretValues } from './data'
import { sameElement } from './locators'
import { isAppStep, isCheck, type LeafStep, type Step, type TestCase, type UseStep } from './steps'

/** Sequência de passos com nome, guardada uma vez e usada por vários testes. */
export interface Method {
  name: string
  params: string[]
  /** Os valores que mudam aparecem como <parâmetro>. */
  steps: LeafStep[]
}

const same = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0

export const findMethod = (methods: Method[], name: string): Method | undefined => methods.find((method) => same(method.name, name.trim()))

function required(methods: Method[], name: string): Method {
  const method = findMethod(methods, name)
  if (!method) throw new Error(`O fluxo ${name} não existe mais.`)
  return method
}

/** Nomes escritos como <nome> nos textos dos passos. */
export function namesIn(steps: LeafStep[]): string[] {
  const names = new Set<string>()
  for (const step of steps) {
    mapTexts(step, (text) => {
      for (const [, name] of text.matchAll(/<([^<>]+)>/g)) names.add(name!)
      return text
    })
  }
  return [...names]
}

/** Só o nome de um dado, sem texto em volta. */
const isName = (value: string) => /^<[^<>]+>$/.test(value)

/** Chamada de um método. Um valor que falta é erro: o passo rodaria com o nome do parâmetro. */
export function callMethod(methods: Method[], name: string, values: Record<string, string>): UseStep {
  const { name: method, params, steps } = required(methods, name)
  const missing = params.find((param) => values[param] === undefined)
  if (missing) throw new Error(`Informe ${missing} em "valores" para usar o fluxo ${method}.`)
  const secret = params.filter((param) => steps.some((step) => secretValues(step).includes(`<${param}>`)))
  return {
    action: 'usar',
    method,
    values: Object.fromEntries(params.map((param) => [param, values[param]!])),
    ...(secret.length ? { secret } : {}),
    ...(steps.every(isCheck) ? { check: true } : {}),
  }
}

/**
 * Senhas já guardadas em testes que chamam o método com os mesmos dados. A IA não as conhece e não precisa pedir de novo.
 * Com duas senhas diferentes para os mesmos dados, não dá para saber qual vale.
 */
export function savedSecrets(tests: Pick<TestCase, 'steps'>[], method: Method, values: Record<string, string>): Record<string, string> {
  const found = new Map<string, Set<string>>()
  for (const step of tests.flatMap(({ steps }) => steps)) {
    if (step.action !== 'usar' || step.method !== method.name) continue
    const secret = step.secret ?? []
    if (method.params.some((param) => !secret.includes(param) && step.values[param] !== values[param])) continue
    for (const param of secret) {
      const value = step.values[param]
      if (value && !isName(value)) found.set(param, (found.get(param) ?? new Set()).add(value))
    }
  }
  return Object.fromEntries([...found].flatMap(([param, options]) => (options.size === 1 ? [[param, [...options][0]!]] : [])))
}

const fill = (step: LeafStep, params: string[], values: Record<string, string>): LeafStep =>
  mapTexts(step, (text, encode = String) => text.replace(/<([^<>]+)>/g, (literal, name: string) => (params.includes(name) ? encode(values[name] ?? '') : literal)))

export function expandStep(step: Step, methods: Method[]): LeafStep[] {
  if (step.action !== 'usar') return [step]
  const { params, steps } = required(methods, step.method)
  return steps.map((item) => fill(item, params, step.values))
}

/** Passos que o motor executa e, para cada um, de que passo do teste ele veio. */
export function expandSteps(steps: Step[], methods: Method[]): { steps: LeafStep[]; from: { step: number; part?: number }[] } {
  const all = steps.flatMap((step, index) =>
    expandStep(step, methods).map((leaf, part) => ({ leaf, from: step.action === 'usar' ? { step: index, part } : { step: index } })),
  )
  return { steps: all.map(({ leaf }) => leaf), from: all.map(({ from }) => from) }
}

/** Teste com os métodos trocados pelos passos deles. A falha passa a apontar para o passo de dentro. */
export function openMethods(test: TestCase, methods: Method[]): TestCase {
  const pieces = test.steps.map((step) => (step.action === 'usar' && findMethod(methods, step.method) ? expandStep(step, methods) : [step]))
  const { lastRun } = test
  const inner = <T extends { failedStep: number; failedPart?: number }>({ failedStep, failedPart, ...rest }: T) => {
    const opened = pieces[failedStep]?.[0] !== test.steps[failedStep]
    return {
      ...rest,
      failedStep: pieces.slice(0, failedStep).flat().length + (opened ? (failedPart ?? 0) : 0),
      ...(opened || failedPart === undefined ? {} : { failedPart }),
    }
  }
  if (!lastRun) return { ...test, steps: pieces.flat() }
  const { failedStep, firstFailure } = lastRun
  return {
    ...test,
    steps: pieces.flat(),
    lastRun: { ...(failedStep === null ? lastRun : inner({ ...lastRun, failedStep })), ...(firstFailure && { firstFailure: inner(firstFailure) }) },
  }
}

/** O elemento é o mesmo quando o seletor preferido é o mesmo. O resto da lista varia com a página. */
export const identity = (step: LeafStep): string =>
  JSON.stringify(Object.entries('target' in step ? { ...step, target: step.target.selectors[0] } : step).sort(([a], [b]) => a.localeCompare(b)))

/** Os dois passos fazem o mesmo. Um teste antigo e uma gravação nova podem achar o mesmo elemento em ordem diferente. */
export function sameStep(a: LeafStep, b: LeafStep): boolean {
  if (!('target' in a) || !('target' in b)) return identity(a) === identity(b)
  return sameElement(a.target, b.target) && identity(a) === identity({ ...b, target: a.target })
}

const textsOf = (step: LeafStep): { text: string; json: boolean }[] => {
  const out: { text: string; json: boolean }[] = []
  mapTexts(step, (text, encode) => {
    out.push({ text, json: encode !== undefined })
    return text
  })
  return out
}

function fromJson(text: string): string {
  try {
    return JSON.parse(`"${text}"`)
  } catch {
    return text
  }
}

/** Valores com que o método repete exatamente estes passos, ou null. */
function valuesFor({ params, steps }: Method, actual: Step[]): Record<string, string> | null {
  if (actual.length !== steps.length) return null
  const leaves = actual.filter((step) => step.action !== 'usar')
  if (leaves.length < steps.length || steps.some((step, index) => step.action !== leaves[index]!.action)) return null
  const values: Record<string, string> = {}
  for (const [index, step] of steps.entries()) {
    const found = textsOf(leaves[index]!)
    const wanted = textsOf(step)
    if (wanted.length !== found.length) return null
    for (const [at, { text, json }] of wanted.entries()) {
      const names: string[] = []
      const pattern = text.split(/(<[^<>]+>)/).map((part) => {
        const name = part.slice(1, -1)
        if (!isName(part) || !params.includes(name)) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        names.push(name)
        return '([\\s\\S]*?)'
      })
      const match = new RegExp(`^${pattern.join('')}$`).exec(found[at]!.text)
      if (!match) return null
      names.forEach((name, group) => (values[name] ??= json ? fromJson(match[group + 1]!) : match[group + 1]!))
    }
  }
  // A volta ao passo original é a prova de que nada muda para o teste.
  return steps.every((step, index) => sameStep(fill(step, params, values), leaves[index]!)) ? values : null
}

/** Troca por métodos as sequências que eles já cobrem. O que o teste faz continua igual. */
export function reuseMethods(steps: Step[], methods: Method[]): Step[] {
  const longest = [...methods].filter((method) => method.steps.length > 1).sort((a, b) => b.steps.length - a.steps.length)
  const out: Step[] = []
  for (let at = 0; at < steps.length; ) {
    let size = 1
    let next = steps[at]!
    for (const method of longest) {
      const values = valuesFor(method, steps.slice(at, at + method.steps.length))
      if (!values) continue
      next = callMethod(methods, method.name, values)
      size = method.steps.length
      break
    }
    out.push(next)
    at += size
  }
  return out
}

/** Método que já faz o mesmo que estes passos. */
export const equivalent = (steps: Step[], methods: Method[]): Method | undefined => methods.find((method) => valuesFor(method, steps) !== null)

export const METHOD_NAME_LIMIT = 80

export function checkMethodName(name: string, methods: Method[]): string {
  if (!name.trim()) throw new Error('Dê um nome ao fluxo.')
  const text = checkName(name.replace(/\s+/g, ' ')).slice(0, METHOD_NAME_LIMIT).trim()
  if (findMethod(methods, text)) throw new Error(`Já existe um fluxo chamado ${text}.`)
  return text
}

/**
 * Monta um método a partir de passos executados. Os valores dos parâmetros dão lugar ao nome deles,
 * e toda senha vira parâmetro, para nunca ficar guardada no método.
 */
export function createMethod(name: string, steps: Step[], values: Record<string, string>, methods: Method[]): Method {
  if (steps.length < 2) throw new Error('Um fluxo precisa de ao menos dois passos.')
  const leaves = steps.filter((step) => step.action !== 'usar')
  if (leaves.length < steps.length) throw new Error('Um fluxo não pode conter outro.')
  const pairs: { name: string; value: string }[] = []
  const add = (param: string, value: string) => {
    if (!value || pairs.some((pair) => pair.value === value)) return
    let label = param
    for (let n = 2; pairs.some((pair) => pair.name === label); n++) label = `${param} ${n}`
    pairs.push({ name: label, value })
  }
  for (const [param, value] of Object.entries(values)) add(checkName(param), value)
  for (const step of leaves) {
    for (const value of secretValues(step)) {
      if (isName(value)) continue
      const label = step.action === 'preencher' ? step.target.label.replace(/[<>|"\n]/g, ' ').trim().toLowerCase().slice(0, 40).trim() : 'token'
      add(label || 'senha', value)
    }
  }
  const named = nameValues(leaves, pairs)
  const used = namesIn(named)
  return { name: checkMethodName(name, methods), params: pairs.map((pair) => pair.name).filter((param) => used.includes(param)), steps: named }
}

/** Confere os passos de um método editado à mão. Um parâmetro que nenhum passo usa deixa de existir. */
export function editedMethod(method: Method, steps: LeafStep[]): Method {
  if (steps.length === 0) throw new Error('O fluxo precisa de ao menos um passo.')
  const open = steps.findIndex((step) => secretValues(step).some((value) => !isName(value)))
  if (open >= 0) throw new Error(`Passo ${open + 1}: a senha fica no teste, não no fluxo. Escreva o nome de um parâmetro, como <senha>.`)
  const used = namesIn(steps)
  return { ...method, params: method.params.filter((param) => used.includes(param)), steps }
}

export const signature = ({ name, params }: Pick<Method, 'name' | 'params'>): string => `${name}${params.length ? ` (${params.join(', ')})` : ''}`

/** O teste roda em um celular, e não em um navegador. */
export const isAppTest = ({ steps }: { steps: Step[] }, methods: Method[]): boolean =>
  steps.some((step) => (step.action === 'usar' ? (findMethod(methods, step.method)?.steps.some(isAppStep) ?? false) : isAppStep(step)))
