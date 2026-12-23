import type { Item } from './budget'
import { mapTexts } from './data'
import { sameElement } from './locators'
import { expandSteps, sameStep, type Method } from './methods'
import { appOf, describeStep, type LeafStep, type Target, type TestCase } from './steps'

/** O caminho de um teste salvo, pronto para o agente repetir em vez de refazer. */
export interface SavedPath {
  id: number
  name: string
  /** Resultado da última execução. Null quando nunca rodou. */
  ok: boolean | null
  /** Com os métodos abertos e, em um teste com exemplos, os valores da primeira linha. */
  steps: LeafStep[]
}

export function savedPaths(tests: TestCase[], methods: Method[]): SavedPath[] {
  return tests.flatMap((test) => {
    try {
      const [row = []] = test.examples?.rows ?? []
      const cells = new Map((test.examples?.columns ?? []).map((name, index) => [name, row[index] ?? '']))
      const steps = expandSteps(test.steps, methods).steps.map((step) =>
        mapTexts(step, (text, encode = String) => text.replace(/<([^<>]+)>/g, (literal, name: string) => (cells.has(name) ? encode(cells.get(name)!) : literal))),
      )
      return steps[0] ? [{ id: test.id, name: `${test.feature}: ${test.name}`, ok: test.lastRun?.ok ?? null, steps }] : []
    } catch {
      return [] // Um teste que usa um método excluído não tem caminho para repetir.
    }
  })
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Um documento com ou sem pontuação é o mesmo. */
const bare = (text: string) => plain(text).replace(/[^\p{L}\d]/gu, '')
const words = (text: string) => new Set(plain(text).match(/[\p{L}\d]{4,}/gu) ?? [])

/** Servidor do site ou pacote do aplicativo que o caminho abre. */
export function openedHost(steps: LeafStep[]): string {
  const app = appOf(steps)
  if (app) return app
  const open = steps.find((step) => step.action === 'abrir')
  return open?.action === 'abrir' && URL.canParse(open.url) ? new URL(open.url).host : ''
}

const typed = (steps: LeafStep[]) => steps.flatMap((step) => (step.action === 'preencher' && !step.secret && bare(step.value) ? [bare(step.value)] : []))
export const hasPassword = (steps: LeafStep[]): boolean => steps.some((step) => step.action === 'preencher' && step.secret && step.value)

const MAX_PATHS = 6
const MAX_STEPS = 30

/** Os testes mais próximos do pedido, começando pelos que usam os mesmos dados. */
export function relatedPaths(paths: SavedPath[], goal: string, hosts: Set<string>): SavedPath[] {
  const wanted = words(goal)
  const asked = bare(goal)
  return paths
    .filter(({ steps }) => !hosts.size || hosts.has(openedHost(steps)))
    .map((path) => {
      const own = words(`${path.name} ${path.steps.map(describeStep).join(' ')}`)
      const shared = [...wanted].filter((word) => own.has(word)).length
      const sameData = typed(path.steps).some((value) => value.length > 3 && asked.includes(value))
      return { path, score: shared + (sameData ? 5 : 0) + (hasPassword(path.steps) ? 1 : 0) + (path.ok ? 0.5 : 0) }
    })
    .filter(({ score }) => score >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_PATHS)
    .map(({ path }) => path)
}

const pathTitle = ({ id, name, ok }: Pick<SavedPath, 'id' | 'name' | 'ok'>) => `Teste ${id}. ${name} (${ok === null ? 'nunca executado' : ok ? 'passou' : 'falhou'})`

/** O teste inteiro e, quando ele não cabe no pedido, só a existência dele. */
export const pathItem = (path: SavedPath, goal: string): Item => ({ text: describePath(path, goal), short: `${pathTitle(path)}: ${path.steps.length} passos, com os detalhes fora por falta de espaço` })

/** Texto para a IA. A senha nunca aparece: só que ela existe. */
export function describePath({ id, name, ok, steps }: SavedPath, goal: string): string {
  const asked = bare(goal)
  const lines = steps.slice(0, MAX_STEPS).map((step, index) => {
    const same = step.action === 'preencher' && !step.secret && bare(step.value).length > 3 && asked.includes(bare(step.value))
    return `  ${index + 1}. ${describeStep(step)}${same ? ' (o mesmo dado do pedido)' : ''}`
  })
  return [pathTitle({ id, name, ok }), ...lines, ...(steps.length > MAX_STEPS ? [`  ... mais ${steps.length - MAX_STEPS} passos`] : [])].join('\n')
}

/** Trecho de um teste salvo que o agente quer repetir. Os números são os dos passos mostrados a ele. */
export function pickPath(paths: SavedPath[], id: number, from: number | null, to: number | null): { path: SavedPath; steps: LeafStep[] } {
  const path = paths.find((item) => item.id === id)
  if (!path) throw new Error(`O teste ${Number.isFinite(id) ? id : '(sem número)'} não existe ou não pode ser repetido.`)
  const first = from ?? 1
  const last = to ?? path.steps.length
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > path.steps.length) {
    throw new Error(`O teste ${id} tem os passos 1 a ${path.steps.length}. Informe um trecho dentro deles.`)
  }
  return { path, steps: path.steps.slice(first - 1, last) }
}

/** Um teste que confere a recusa do login guarda uma senha errada de propósito. */
const REFUSAL = /errad|invalid|incorret|bloque|recus|expirad|negativ|nao (entra|acessa|loga)/

/**
 * Senha guardada para este campo, quando um teste do mesmo sistema já entrou com os mesmos dados.
 * A senha de outra pessoa não serve: tentar bloquearia a conta dela.
 */
export function savedPassword(paths: SavedPath[], target: Target, done: LeafStep[], host: string): string {
  const now = new Set(typed(done))
  const site = openedHost(done) || host
  const matches = paths.flatMap((path) => {
    if (openedHost(path.steps) !== site) return []
    const at = path.steps.findIndex((step) => step.action === 'preencher' && step.secret && step.value && sameElement(step.target, target))
    const step = path.steps[at]
    if (step?.action !== 'preencher' || !typed(path.steps.slice(0, at)).every((value) => now.has(value))) return []
    return [{ path, value: step.value }]
  })
  const usual = matches.filter(({ path }) => !REFUSAL.test(plain(path.name)))
  const passed = usual.filter(({ path }) => path.ok)
  for (const group of [usual, passed]) if (new Set(group.map(({ value }) => value)).size === 1) return group[0]!.value
  if (!matches.length) throw new Error(`Nenhum teste salvo tem a senha de "${target.label}" para os dados preenchidos.`)
  throw new Error(`Não dá para saber qual senha usar em "${target.label}". Escolha pelo nome do teste e use "usar-passos": ${matches.map(({ path }) => `teste ${path.id}, ${path.name}`).join('; ')}.`)
}

/** Teste que começa exatamente com o que o agente já fez e ainda tem mais passos. */
export function samePathSoFar(paths: SavedPath[], done: LeafStep[]): SavedPath | undefined {
  if (done.length < 2) return undefined
  return paths.find(({ steps }) => steps.length > done.length && done.every((step, index) => sameStep(step, steps[index]!)))
}
