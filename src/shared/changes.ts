import type { Datum } from './data'
import { describeLocator } from './locators'
import { COLOR_LABEL } from './environments'
import { DEFAULT_PREFERENCES } from './preferences'
import type { ItemKind, ProjectContent } from './project'
import { gherkinLines, splitKeyword, type Keywords, type Step, type TestCase } from './steps'
import { GOAL_LABEL } from './suites'

/** O que mudou entre duas versões do projeto, nas palavras de quem testa. */
export type ChangeKind = ItemKind | 'suite' | 'dado' | 'opcao' | 'arquivo'
export const CHANGE_LABEL: Record<ChangeKind, string> = {
  teste: 'Teste',
  tela: 'Tela',
  fluxo: 'Fluxo',
  suite: 'Suíte',
  dado: 'Dados',
  opcao: 'Opções',
  arquivo: 'Arquivo',
}
export type How = 'novo' | 'alterado' | 'apagado'

/** Uma linha das duas versões, alinhada. Null quando a linha não existe em um dos lados. */
export interface DiffRow {
  before: string | null
  after: string | null
  /** Mudou, embora o texto seja o mesmo. */
  changed: boolean
}

export interface ItemChange {
  /** Tipo e identidade, como teste:1234. */
  key: string
  kind: ChangeKind
  id: string
  name: string
  how: How
  /** Pasta do teste, ou vazio. */
  place: string
  /** O que mudou, uma frase por mudança. */
  lines: string[]
  /** As duas versões lado a lado. Vazio quando não há texto a comparar. */
  rows: DiffRow[]
}

/** As opções ficam em um arquivo só, e por isso vão juntas para uma versão. */
export const OPTIONS_ID = 'preferencias'
export const OPTIONS_NAME = 'Escrita dos testes e metas'

export const keyOf = (kind: ChangeKind, id: string): string => `${kind}:${id}`

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const many = (count: number, one: string, more: string) => (count === 1 ? `1 ${one}` : `${count} ${more}`)

/** Alinha duas listas pela maior sequência em comum. O que sobra dos dois lados no mesmo ponto forma um par. */
export function align<T>(before: T[], after: T[], equal: (a: T, b: T) => boolean): [T | null, T | null][] {
  const size = after.length + 1
  const longest = new Uint32Array((before.length + 1) * size)
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--)
      longest[i * size + j] = equal(before[i]!, after[j]!)
        ? longest[(i + 1) * size + j + 1]! + 1
        : Math.max(longest[(i + 1) * size + j]!, longest[i * size + j + 1]!)
  const out: [T | null, T | null][] = []
  let removed: T[] = []
  let added: T[] = []
  const flush = () => {
    for (let at = 0; at < Math.max(removed.length, added.length); at++) out.push([removed[at] ?? null, added[at] ?? null])
    removed = []
    added = []
  }
  let [i, j] = [0, 0]
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && equal(before[i]!, after[j]!)) {
      flush()
      out.push([before[i++]!, after[j++]!])
    } else if (j >= after.length || (i < before.length && longest[(i + 1) * size + j]! >= longest[i * size + j + 1]!))
      removed.push(before[i++]!)
    else added.push(after[j++]!)
  }
  flush()
  return out
}

interface Line {
  text: string
  /** O que o texto não mostra, como o modo de achar o elemento. */
  full: string
  position: number
}
/** Um elemento de uma tela muda na tela, e não no teste. O idioma das palavras-chave também não conta. */
const stepLines = (steps: Step[], language: Keywords): Line[] => {
  const texts = gherkinLines(steps, language)
  return steps.map((step, position) => ({
    text: texts[position]!,
    full: JSON.stringify('target' in step && step.target.element ? { ...step, target: step.target.element } : step),
    position,
  }))
}
const bare = (text: string) => splitKeyword(text).rest

function compareSteps(before: Step[], after: Step[], [old, now]: Languages): { lines: string[]; rows: DiffRow[] } {
  const pairs = align(stepLines(before, old), stepLines(after, now), (a, b) => a.full === b.full)
  const lines: string[] = []
  const rows = pairs.map(([old, now]): DiffRow => {
    const changed = !old || !now || old.full !== now.full
    if (old && now && changed)
      lines.push(
        bare(old.text) === bare(now.text)
          ? `Passo ${now.position + 1}: ${bare(now.text)}, com outro modo de achar o elemento ou outra opção`
          : `Passo ${now.position + 1}: era ${bare(old.text)}, agora ${bare(now.text)}`,
      )
    else if (old && changed) lines.push(`Passo ${old.position + 1} saiu: ${bare(old.text)}`)
    else if (now && changed) lines.push(`Passo ${now.position + 1} novo: ${bare(now.text)}`)
    return { before: old?.text ?? null, after: now?.text ?? null, changed }
  })
  return { lines, rows }
}

/** Idioma das palavras-chave de cada lado. */
type Languages = [Keywords, Keywords]

const fromTo = (what: string, before: string, after: string): string[] =>
  before === after ? [] : [!before ? `${what}: ${after}` : !after ? `${what} saiu: ${before}` : `${what}: era ${before}, agora ${after}`]

function compareList(what: string, before: string[], after: string[]): string[] {
  const added = after.filter((item) => !before.includes(item))
  const removed = before.filter((item) => !after.includes(item))
  return [
    ...(added.length ? [`${what}: entrou ${added.join(', ')}`] : []),
    ...(removed.length ? [`${what}: saiu ${removed.join(', ')}`] : []),
  ]
}

function compareExamples(before: TestCase['examples'], after: TestCase['examples']): { lines: string[]; rows: DiffRow[] } {
  if (same(before ?? null, after ?? null)) return { lines: [], rows: [] }
  const text = (examples: TestCase['examples']) =>
    examples ? [examples.columns, ...examples.rows].map((row) => `| ${row.join(' | ')} |`) : []
  const rows = align(text(before), text(after), (a, b) => a === b).map(([old, now]) => ({ before: old, after: now, changed: old !== now }))
  if (!before) return { lines: [`Exemplos novos: ${many(after!.rows.length, 'linha', 'linhas')}`], rows }
  if (!after) return { lines: ['Os exemplos saíram'], rows }
  const body = align(before.rows, after.rows, same)
  const count = (test: (pair: [string[] | null, string[] | null]) => boolean) => body.filter(test).length
  const parts = [
    [count(([old, now]) => old !== null && now !== null && !same(old, now)), 'linha alterada', 'linhas alteradas'],
    [count(([old]) => old === null), 'linha nova', 'linhas novas'],
    [count(([, now]) => now === null), 'linha a menos', 'linhas a menos'],
  ] as const
  return {
    lines: [
      ...compareList('Colunas dos exemplos', before.columns, after.columns),
      ...parts.flatMap(([total, one, more]) =>
        total && same(before.columns, after.columns) ? [`Exemplos: ${many(total, one, more)}`] : [],
      ),
    ],
    rows,
  }
}

type Test = ProjectContent['tests'][number]
function compareTests(
  before: Test,
  after: Test,
  rules: (cover: NonNullable<TestCase['covers']>[number]) => string,
  languages: Languages,
): Pick<ItemChange, 'lines' | 'rows'> {
  const steps = compareSteps(before.steps, after.steps, languages)
  const examples = compareExamples(before.examples, after.examples)
  const size = ({ viewport }: Test) => (viewport ? `${viewport.width} x ${viewport.height}` : '')
  return {
    lines: [
      ...fromTo('Nome', before.name, after.name),
      ...fromTo('Funcionalidade', before.feature, after.feature),
      ...fromTo('Pasta', before.folder ?? '', after.folder ?? ''),
      ...steps.lines,
      ...examples.lines,
      ...compareList('Etiquetas', before.tags ?? [], after.tags ?? []),
      ...compareList('Regras', (before.covers ?? []).map(rules), (after.covers ?? []).map(rules)),
      ...fromTo('Tamanho da tela', size(before), size(after)),
      ...((before.session ?? '') === (after.session ?? '') ? [] : ['Mudou a sessão em que o navegador começa']),
      ...(before.manual === after.manual
        ? []
        : [after.manual ? 'O código passou a ser mantido à mão' : 'O código voltou a seguir os passos']),
    ],
    rows: [...steps.rows, ...examples.rows],
  }
}

type Screen = ProjectContent['screens'][number]
function compareScreens(before: Screen, after: Screen): string[] {
  const old = new Map(before.elements.map((element) => [element.id, element]))
  const now = new Set(after.elements.map(({ id }) => id))
  return [
    ...fromTo('Nome', before.name, after.name),
    ...fromTo('Endereço', before.url, after.url),
    ...after.elements.flatMap((element) => {
      const was = old.get(element.id)
      if (!was) return [`Elemento novo: ${element.name}`]
      return [
        ...fromTo('Elemento', was.name, element.name),
        ...(same(was.selectors, element.selectors)
          ? []
          : [
              `${element.name}: era achado por ${describeLocator(was.selectors[0] ?? '')}, agora por ${describeLocator(element.selectors[0] ?? '')}`,
            ]),
      ]
    }),
    ...before.elements.flatMap(({ id, name }) => (now.has(id) ? [] : [`Elemento saiu: ${name}`])),
  ]
}

/** O valor de um dado secreto nunca aparece, nem para dizer que mudou. */
function compareData(before: Datum[], after: Datum[]): string[] {
  const old = new Map(before.map((datum) => [datum.name, datum]))
  const shown = ({ secret, value }: Datum) => (secret ? 'valor secreto' : value || 'vazio')
  const names = new Set(after.map(({ name }) => name))
  return [
    ...after.flatMap((datum) => {
      const was = old.get(datum.name)
      if (!was) return [`Dado novo: ${datum.name}`]
      return was.secret === datum.secret && (datum.secret || was.value === datum.value)
        ? []
        : [`${datum.name}: era ${shown(was)}, agora ${shown(datum)}`]
    }),
    ...before.flatMap(({ name }) => (names.has(name) ? [] : [`Dado saiu: ${name}`])),
  ]
}

/** As opções do projeto, com o padrão no lugar do que ninguém escolheu. */
const optionsOf = ({ testStyle = DEFAULT_PREFERENCES.testStyle, goals = DEFAULT_PREFERENCES.goals }: ProjectContent) => ({ testStyle, goals })
type Options = ReturnType<typeof optionsOf>
function compareOptions(before: Options, after: Options): string[] {
  const language = ({ testStyle }: Options) => (testStyle.keywords === 'en' ? 'inglês' : 'português')
  const goal = (value: number | null, unit: string) => (value === null ? '' : `${value}${unit}`)
  return [
    ...fromTo('Palavras-chave', language(before), language(after)),
    ...compareList('Etiquetas de todo teste novo', before.testStyle.tags, after.testStyle.tags),
    ...fromTo('Regra para o nome do cenário', before.testStyle.nameRule, after.testStyle.nameRule),
    ...fromTo('Meta de testes passando, no mínimo', goal(before.goals.pass, '%'), goal(after.goals.pass, '%')),
    ...fromTo('Meta de testes instáveis, no máximo', goal(before.goals.unstable, ''), goal(after.goals.unstable, '')),
  ]
}

const onlySide = (steps: Step[], side: 'before' | 'after', language: Keywords): DiffRow[] =>
  gherkinLines(steps, language).map((text) => ({ before: null, after: null, [side]: text, changed: true }))

/** As mudanças de um conteúdo para o outro. Os itens novos vêm no fim de cada tipo. */
export function compareContents(
  before: ProjectContent,
  after: ProjectContent,
  ruleName: (doc: string, rule: string) => string = (_doc, rule) => rule,
): ItemChange[] {
  const out: ItemChange[] = []
  const compare = <T extends { name: string }>(
    kind: ChangeKind,
    [old, now]: [T[], T[]],
    id: (item: T) => string,
    changed: (old: T, now: T) => Pick<ItemChange, 'lines'> & Partial<ItemChange>,
    whole: (item: T, side: 'before' | 'after') => Pick<ItemChange, 'lines'> & Partial<ItemChange>,
  ) => {
    const olds = new Map(old.map((item) => [id(item), item]))
    const add = (item: T, how: How, more: Pick<ItemChange, 'lines'> & Partial<ItemChange>) =>
      out.push({ key: keyOf(kind, id(item)), kind, id: id(item), name: item.name, how, place: '', rows: [], ...more })
    for (const item of now) {
      const was = olds.get(id(item))
      if (was && !same(was, item)) {
        const more = changed(was, item)
        if (more.lines.length) add(item, 'alterado', more)
      }
    }
    for (const item of now) if (!olds.has(id(item))) add(item, 'novo', whole(item, 'after'))
    const kept = new Set(now.map(id))
    for (const item of old) if (!kept.has(id(item))) add(item, 'apagado', whole(item, 'before'))
  }
  const steps = (count: number) => many(count, 'passo', 'passos')
  const options = { before: optionsOf(before), after: optionsOf(after) }
  const languages: Languages = [options.before.testStyle.keywords, options.after.testStyle.keywords]
  const language = (side: 'before' | 'after') => options[side].testStyle.keywords

  compare(
    'teste',
    [before.tests, after.tests],
    ({ uid }) => uid,
    (old, now) => ({ place: now.folder ?? '', ...compareTests(old, now, ({ doc, rule }) => ruleName(doc, rule), languages) }),
    (test, side) => ({ place: test.folder ?? '', lines: [steps(test.steps.length)], rows: onlySide(test.steps, side, language(side)) }),
  )
  compare(
    'tela',
    [before.screens, after.screens],
    ({ id }) => id,
    (old, now) => ({ lines: compareScreens(old, now) }),
    (screen) => ({ lines: [many(screen.elements.length, 'elemento', 'elementos')] }),
  )
  compare(
    'fluxo',
    [before.methods, after.methods],
    ({ uid }) => uid,
    (old, now) => {
      const { lines, rows } = compareSteps(old.steps, now.steps, languages)
      return { lines: [...fromTo('Nome', old.name, now.name), ...compareList('Dados que recebe', old.params, now.params), ...lines], rows }
    },
    (method, side) => ({ lines: [steps(method.steps.length)], rows: onlySide(method.steps, side, language(side)) }),
  )
  compare(
    'suite',
    [before.suites, after.suites],
    ({ id }) => id,
    (old, now) => ({
      lines: [
        ...fromTo('Nome', old.name, now.name),
        ...fromTo('Objetivo', GOAL_LABEL[old.goal], GOAL_LABEL[now.goal]),
        ...compareList('Etiquetas', old.tags, now.tags),
      ],
    }),
    ({ tags }) => ({ lines: [`Etiquetas: ${tags.join(', ')}`] }),
  )
  // Os ambientes ficam em um arquivo só, e por isso vão juntos para uma versão.
  const general = (content: ProjectContent) =>
    content.data.length ? [{ name: 'Dados de qualquer ambiente', id: 'dados', list: content.data }] : []
  compare(
    'dado',
    [general(before), general(after)],
    ({ id }) => id,
    (old, now) => ({ lines: compareData(old.list, now.list) }),
    ({ list }) => ({ lines: [`Dados: ${list.map(({ name }) => name).join(', ')}`] }),
  )
  const wait = (value: number | undefined) => (value === undefined ? '' : `${value} s`)
  const places = ({ environments }: ProjectContent) =>
    environments.length ? [{ name: 'Ambientes', id: 'ambientes', list: environments }] : []
  compare(
    'dado',
    [places(before), places(after)],
    ({ id }) => id,
    (old, now) => {
      const was = new Map(old.list.map((item) => [item.name, item]))
      const names = new Set(now.list.map(({ name }) => name))
      return {
        lines: [
          ...now.list.flatMap((item) => {
            const before = was.get(item.name)
            if (!before) return [`Ambiente novo: ${item.name}`]
            const lines = [
              ...fromTo('Site', before.site, item.site),
              ...fromTo('API', before.api, item.api),
              ...fromTo('Cor', before.color ? COLOR_LABEL[before.color] : '', item.color ? COLOR_LABEL[item.color] : ''),
              ...fromTo('Espera em cada passo', wait(before.stepWait), wait(item.stepWait)),
              ...fromTo('Espera para abrir uma página', wait(before.pageWait), wait(item.pageWait)),
              ...compareData(before.data ?? [], item.data ?? []),
            ]
            return lines.map((line) => `${item.name}, ${line}`)
          }),
          ...old.list.flatMap(({ name }) => (names.has(name) ? [] : [`Ambiente saiu: ${name}`])),
        ],
      }
    },
    ({ list }) => ({ lines: [`Ambientes: ${list.map(({ name }) => name).join(', ')}`] }),
  )
  const lines = compareOptions(options.before, options.after)
  if (lines.length) out.push({ key: keyOf('opcao', OPTIONS_ID), kind: 'opcao', id: OPTIONS_ID, name: OPTIONS_NAME, how: 'alterado', place: '', lines, rows: [] })
  return out
}

/** Itens de que um conteúdo precisa para abrir: as telas e os fluxos que cada teste e fluxo usa. */
export function usesOf({ tests, methods, screens }: Pick<ProjectContent, 'tests' | 'methods' | 'screens'>): Map<string, Set<string>> {
  const screenOf = new Map(screens.flatMap(({ id, elements }) => elements.map((element) => [element.id, id] as const)))
  const flows = new Map(methods.map(({ name, uid }) => [name, uid]))
  const of = (steps: Step[]) => {
    const out = new Set<string>()
    for (const step of steps) {
      if (step.action === 'usar') {
        const uid = flows.get(step.method)
        if (uid) out.add(keyOf('fluxo', uid))
      } else if ('target' in step && step.target.element) {
        const screen = screenOf.get(step.target.element)
        if (screen) out.add(keyOf('tela', screen))
      }
    }
    return out
  }
  return new Map([
    ...tests.map(({ uid, steps }) => [keyOf('teste', uid), of(steps)] as const),
    ...methods.map(({ uid, steps }) => [keyOf('fluxo', uid), of(steps)] as const),
  ])
}

/**
 * Mudanças que só fazem sentido juntas. Um teste que passou a usar uma tela nova precisa dela,
 * e uma tela só pode sair com os testes que deixaram de usá-la.
 */
export function needsOf(changes: ItemChange[], before: ProjectContent, after: ProjectContent): Map<string, string[]> {
  const changed = new Map(changes.map((change) => [change.key, change]))
  const [old, now] = [usesOf(before), usesOf(after)]
  const needs = new Map<string, Set<string>>(changes.map(({ key }) => [key, new Set()]))
  for (const { key } of changes) {
    for (const used of now.get(key) ?? []) if (changed.has(used)) needs.get(key)!.add(used)
    for (const used of old.get(key) ?? []) if (!now.get(key)?.has(used) && changed.has(used)) needs.get(used)!.add(key)
  }
  return new Map([...needs].map(([key, set]) => [key, [...set]]))
}

/** A frase que vira o nome da versão quando a pessoa não escreve outra. */
export function suggestMessage(changes: Pick<ItemChange, 'kind' | 'name' | 'how'>[]): string {
  if (!changes.length) return ''
  const verb: Record<How, string> = { novo: 'Cria', alterado: 'Altera', apagado: 'Apaga' }
  const article: Record<ChangeKind, string> = {
    teste: 'o teste',
    tela: 'a tela',
    fluxo: 'o fluxo',
    suite: 'a suíte',
    dado: 'os dados:',
    opcao: 'as opções:',
    arquivo: 'o arquivo',
  }
  const plural: Record<ChangeKind, [string, string]> = {
    teste: ['teste', 'testes'],
    tela: ['tela', 'telas'],
    fluxo: ['fluxo', 'fluxos'],
    suite: ['suíte', 'suítes'],
    dado: ['lista de dados', 'listas de dados'],
    opcao: ['lista de opções', 'listas de opções'],
    arquivo: ['arquivo', 'arquivos'],
  }
  const main = changes.some(({ kind }) => kind !== 'arquivo') ? changes.filter(({ kind }) => kind !== 'arquivo') : changes
  if (main.length === 1) return `${verb[main[0]!.how]} ${article[main[0]!.kind]} ${main[0]!.name}`
  const how = new Set(main.map((change) => change.how)).size === 1 ? verb[main[0]!.how] : 'Muda'
  const parts = (Object.keys(plural) as ChangeKind[]).flatMap((kind) => {
    const total = main.filter((change) => change.kind === kind).length
    return total ? [many(total, ...plural[kind])] : []
  })
  return `${how} ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0]}`
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const idOf = (value: unknown): string | null => {
  if (!isObject(value)) return null
  const id = value['id'] ?? value['nome']
  return typeof id === 'string' ? id : null
}

/**
 * Junta as mudanças dos dois lados, campo a campo e, em listas com identidade, item a item.
 * Onde os dois mudaram a mesma coisa, vale `side`, e `conflict` fica verdadeiro.
 */
export function merge(
  base: unknown,
  mine: unknown,
  theirs: unknown,
  side: 'minha' | 'outra' = 'minha',
): { value: unknown; conflict: boolean } {
  if (same(mine, theirs) || same(base, theirs)) return { value: mine, conflict: false }
  if (same(base, mine)) return { value: theirs, conflict: false }
  let conflict = false
  const join = (b: unknown, m: unknown, t: unknown) => {
    const result = merge(b, m, t, side)
    conflict ||= result.conflict
    return result.value
  }
  if (isObject(mine) && isObject(theirs)) {
    const old = isObject(base) ? base : {}
    const value: Record<string, unknown> = {}
    for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const next = join(old[key], mine[key], theirs[key])
      if (next !== undefined) value[key] = next
    }
    return { value, conflict }
  }
  const keyed = (list: unknown): list is unknown[] =>
    Array.isArray(list) && list.every((item) => idOf(item) !== null) && new Set(list.map(idOf)).size === list.length
  if (keyed(mine) && keyed(theirs) && (base === undefined || keyed(base)) && mine.length + theirs.length > 0) {
    const [olds, ours, others] = [base ?? [], mine, theirs].map((list) => new Map((list as unknown[]).map((item) => [idOf(item)!, item])))
    const value: unknown[] = []
    for (const id of new Set([...ours!.keys(), ...others!.keys()])) {
      const next = join(olds!.get(id), ours!.get(id), others!.get(id))
      if (next !== undefined) value.push(next)
    }
    return { value, conflict }
  }
  return { value: side === 'minha' ? mine : theirs, conflict: true }
}
