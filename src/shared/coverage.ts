import type { KnowledgeDoc } from './knowledge'
import { plain } from './network'
import { gherkinLines, type TestCase } from './steps'

/** Regra de um documento que um teste confere. O documento é guardado pelo título, que acompanha o perfil. */
export interface Cover {
  doc: string
  rule: string
}

export type RuleState = 'sem-teste' | 'falhou' | 'nao-executado' | 'passou'

export interface CoveredRule {
  text: string
  tests: TestCase[]
  state: RuleState
}

export interface DocCoverage {
  title: string
  rules: CoveredRule[]
  /** Ligações com um texto que o documento não tem mais. */
  lost: { rule: string; test: TestCase }[]
}

const MAX_RULES = 300
const OPERATION = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \/\S*/
const SCENARIO = /^(?:Cenário|Esquema do Cenário|Scenario|Scenario Outline)\s*:\s*(.+)$/i
const ITEM = /^(?:[-*•–]|\d+(?:\.\d+)*[.)]|[a-z]\)|(?=[A-Z]{2,5}[- ]?\d+\b))\s*(.+)$/
/** Palavras de quem escreve uma regra. */
const DUTY = /(?<!\p{L})(?:dev(?:e|em|erá|erão)|precisa(?:m)?|não pode(?:m)?|só pode(?:m)?|pode(?:m)? apenas|obrigatóri[oa]s?|proibid[oa]s?|no mínimo|no máximo|must|shall)(?!\p{L})/iu

const tidy = (text: string) => text.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()

/** Regras de um documento: operações de uma API, cenários, itens de lista e frases que obrigam ou proíbem algo. */
export function rulesOf(content: string): string[] {
  const lines = content.split(/\r?\n/).map((line) => line.trim())
  const operations = /^API /.test(content) || OPERATION.test(lines.find(Boolean) ?? '') ? lines.filter((line) => OPERATION.test(line)) : []
  // No resumo de um contrato de API, os itens de lista são os campos.
  const found = operations.length ? operations : lines.flatMap(fromLine)
  return [...new Set(found.map((text) => tidy(text).slice(0, 300)).filter((text) => text.split(' ').length > 1))].slice(0, MAX_RULES)
}

function fromLine(line: string): string[] {
  if (/^#|^\|?[-:| ]+\|?$/.test(line)) return []
  if (OPERATION.test(line)) return [line]
  const scenario = SCENARIO.exec(line)
  if (scenario) return [scenario[1]!]
  const item = ITEM.exec(line)
  if (item) return [item[1]!]
  return line.split(/(?<=[.;!?])\s+/).filter((sentence) => DUTY.test(sentence))
}

/** Sinais de comparação ficam: "menor que 10" e "maior que 10" são regras diferentes. */
const key = (text: string) => plain(tidy(text)).replace(/[^a-z0-9<>=≤≥]+/g, ' ').trim()

function stateOf(tests: TestCase[]): RuleState {
  if (!tests.length) return 'sem-teste'
  if (tests.some(({ lastRun }) => lastRun && !lastRun.ok)) return 'falhou'
  return tests.some(({ lastRun }) => !lastRun) ? 'nao-executado' : 'passou'
}

export function coverageOf(docs: KnowledgeDoc[], tests: TestCase[]): DocCoverage[] {
  return [...new Map(docs.map((doc) => [doc.title, doc])).values()].map(({ title }) => {
    // Dois documentos com o mesmo título contam como um.
    const texts = [...new Set(docs.filter((doc) => doc.title === title).flatMap(({ content }) => rulesOf(content)))]
    const linked = (rule: string) => tests.filter(({ covers }) => covers?.some((cover) => cover.doc === title && key(cover.rule) === key(rule)))
    const known = new Set(texts.map(key))
    return {
      title,
      rules: texts.map((text) => {
        const items = linked(text)
        return { text, tests: items, state: stateOf(items) }
      }),
      lost: tests.flatMap((test) => (test.covers ?? []).filter(({ doc, rule }) => doc === title && !known.has(key(rule))).map(({ rule }) => ({ rule, test }))),
    }
  })
}

const words = (text: string) => new Set(key(text).split(/[ <>=≤≥]+/).filter((word) => word.length > 3))

/** Testes com mais palavras em comum com a regra, do mais parecido para o menos. É só uma sugestão: quem liga é a pessoa. */
export function suggestTests(rule: string, tests: TestCase[], limit = 3): TestCase[] {
  const wanted = words(rule)
  return tests
    .map((test) => ({ test, score: [...words(`${test.feature} ${test.name} ${gherkinLines(test.steps).join(' ')}`)].filter((word) => wanted.has(word)).length }))
    .filter(({ score }) => score > 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ test }) => test)
}

/** Regras dos documentos que a IA citou. O que não existe em nenhum deles fica de fora. */
export function matchRules(docs: KnowledgeDoc[], cited: string[]): Cover[] {
  const all = docs.flatMap(({ title, content }) => rulesOf(content).map((rule) => ({ doc: title, rule })))
  return cited.flatMap((text) => {
    const found = key(text) && all.find(({ rule }) => key(rule) === key(text))
    return found ? [found] : []
  })
}

export const addCovers = (current: Cover[], added: Cover[]): Cover[] => [
  ...current,
  ...added.filter(({ doc, rule }, index) => ![...current, ...added.slice(0, index)].some((item) => item.doc === doc && key(item.rule) === key(rule))),
]

export const withoutCover = (current: Cover[], { doc, rule }: Cover): Cover[] => current.filter((item) => item.doc !== doc || key(item.rule) !== key(rule))
