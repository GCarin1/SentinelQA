import type { Method } from './methods'
import type { TestCase } from './steps'

const repeated = (digits: string) => /^(\d)\1+$/.test(digits)

export function isCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || repeated(digits)) return false
  const check = (size: number) => (([...digits.slice(0, size)].reduce((sum, digit, index) => sum + Number(digit) * (size + 1 - index), 0) * 10) % 11) % 10
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10])
}

/** Vale também para o CNPJ com letras: cada caractere conta pelo código dele menos 48. */
export function isCnpj(text: string): boolean {
  if (!/^[\dA-Z]{12}\d{2}$/.test(text) || repeated(text)) return false
  const check = (size: number) => {
    const rest = [...text.slice(0, size)].reduce((sum, char, index) => sum + (char.charCodeAt(0) - 48) * (((size - 1 - index) % 8) + 2), 0) % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return check(12) === Number(text[12]) && check(13) === Number(text[13])
}

const FORMATTED = /(?<![\w.])(?:\d{3}\.\d{3}\.\d{3}-\d{2}|[\dA-Z]{2}\.[\dA-Z]{3}\.[\dA-Z]{3}\/[\dA-Z]{4}-\d{2})(?!\w)/g
const PLAIN = /(?<!\d)(?:\d{14}|\d{11})(?!\d)/g

const kindOf = (value: string): 'CPF' | 'CNPJ' => (value.replace(/[^\dA-Za-z]/g, '').length > 11 ? 'CNPJ' : 'CPF')

/** CPF e CNPJ escritos em um texto. Sem pontuação, só contam os que têm os dígitos verificadores certos. */
export const documentsIn = (text: string): string[] => [...(text.match(FORMATTED) ?? []), ...(text.match(PLAIN) ?? []).filter((digits) => isCpf(digits) || isCnpj(digits))]

const DOCUMENT_FIELD = /(?<![a-z])(cpf|cnpj)(?![a-z])/i
/** O nome de um dado, como <cpf>, não é um documento. */
const typed = (value: string | undefined): value is string => value !== undefined && value.replace(/\D/g, '').length >= 8 && !/<[^<>]+>/.test(value)

type Protected = Pick<TestCase, 'steps' | 'examples'> & Partial<Pick<TestCase, 'name' | 'feature'>>

/** CPF e CNPJ de um teste ou de passos soltos. */
export function documentsOf({ name, feature, steps, examples }: Protected): string[] {
  // Num campo de CPF ou CNPJ, o valor é um documento mesmo que os dígitos não confiram.
  const inFields = steps.flatMap((step) => {
    if (step.action === 'preencher') return DOCUMENT_FIELD.test([step.target.label, ...step.target.selectors].join(' ')) ? [step.value] : []
    if (step.action === 'usar') return Object.entries(step.values).flatMap(([param, value]) => (DOCUMENT_FIELD.test(param) ? [value] : []))
    return []
  })
  const inTable = (examples?.columns ?? []).flatMap((column, index) => (DOCUMENT_FIELD.test(column) ? examples!.rows.map((row) => row[index] ?? '') : []))
  const texts: string[] = []
  const walk = (value: unknown): void => {
    if (typeof value === 'string') texts.push(value)
    else if (value && typeof value === 'object') Object.values(value).forEach(walk)
  }
  walk([name, feature, steps, examples])
  return [...[...inFields, ...inTable].filter(typed), ...texts.flatMap(documentsIn)]
}

/**
 * Troca CPF e CNPJ por um nome, como <CNPJ_DE_TESTE>, para o teste sair do computador ou aparecer na tela.
 * O teste salvo guarda o valor real. `names` são os nomes criados, que o código lê de variáveis de ambiente.
 */
export function withoutDocuments<T extends Protected>(test: T, methods: Method[] = []): { test: T; methods: Method[]; names: string[] } {
  // Os métodos vêm antes: o arquivo comum usa os mesmos nomes em todos os testes.
  const found = new Set([...methods.flatMap(({ steps }) => documentsOf({ steps })), ...documentsOf(test)])
  if (!found.size) return { test, methods, names: [] }
  const names = new Map<string, string>()
  for (const value of found) {
    const base = `${kindOf(value)}_DE_TESTE`
    const taken = [...names.values()]
    let name = base
    for (let n = 2; taken.includes(name); n++) name = `${base}_${n}`
    names.set(value, name)
  }
  const pattern = new RegExp([...names.keys()].sort((a, b) => b.length - a.length).map((value) => `(?<!\\d)${value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?!\\d)`).join('|'), 'g')
  const swap = <V>(value: V): V => {
    if (typeof value === 'string') return value.replace(pattern, (text) => `<${names.get(text)!}>`) as V
    if (Array.isArray(value)) return value.map(swap) as V
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, swap(item)])) as V
    return value
  }
  const { steps, examples, name, feature } = test
  const hidden = swap({ steps, ...(examples ? { examples } : {}), ...(name === undefined ? {} : { name }), ...(feature === undefined ? {} : { feature }) })
  return { test: { ...test, ...hidden }, methods: swap(methods), names: [...names.values()] }
}
