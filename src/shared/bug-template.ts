import { foldName } from './suites'
import type { Severity } from './types'

// As preferências usam este arquivo: importar daqui o que depende delas fecharia um círculo e apagaria os padrões.
const KNOWN_SEVERITIES: Record<Severity, true> = { baixa: true, media: true, alta: true, critica: true }

/** Seções que um relato pode exigir, na ordem em que são escritas. */
export const BUG_SECTIONS = ['Resumo', 'Passos para reproduzir', 'Resultado atual', 'Resultado esperado'] as const
export type BugSection = (typeof BUG_SECTIONS)[number]

/** Modelo do relato de um bug novo. Os já salvos não mudam com ele. */
export interface BugTemplate {
  severity: Severity
  sections: BugSection[]
  /** Começo do título, com {ambiente}, {página} e {projeto}. */
  title: string
}

export const TITLE_FIELDS = ['ambiente', 'página', 'projeto'] as const
export type TitleField = (typeof TITLE_FIELDS)[number]
export const MAX_TITLE_START = 60

/** Confere e normaliza o modelo antes de salvar. */
export function checkBugTemplate({ severity, sections, title }: BugTemplate): BugTemplate {
  if (!Object.hasOwn(KNOWN_SEVERITIES, severity)) throw new Error('Severidade de um relato novo: escolha uma das opções da lista.')
  if (!Array.isArray(sections) || sections.some((item) => !BUG_SECTIONS.includes(item))) throw new Error('Seções obrigatórias: escolha uma das opções da lista.')
  const start = String(title).replace(/\s+/g, ' ').trim()
  if (start.length > MAX_TITLE_START) throw new Error(`O começo do título passa de ${MAX_TITLE_START} caracteres.`)
  const unknown = [...start.matchAll(/\{([^{}]*)\}/g)].find(([, name]) => !fieldOf(name!))
  if (unknown) throw new Error(`${unknown[0]} não existe. Use {ambiente}, {página} ou {projeto}.`)
  return { severity, sections: BUG_SECTIONS.filter((item) => sections.includes(item)), title: start }
}

const fieldOf = (name: string): TitleField | undefined => TITLE_FIELDS.find((field) => foldName(field) === foldName(name))

/** "A", "A e B" ou "A, B e C". */
export const joinNames = (names: readonly string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`)

// ---- Título ----

const MAX_VALUE = 60
const EDGE = '[-–—|:/,·]'

/** Começo do título com os valores do relato. O que não tem valor sai, junto do colchete ou do traço que sobraria. */
export function titleStart(title: string, values: Partial<Record<TitleField, string>>): string {
  let lost = false
  const filled = title.replace(/\{([^{}]*)\}/g, (_all, name: string) => {
    const value = (values[fieldOf(name)!] ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_VALUE).trim()
    if (!value) lost = true
    return value
  })
  if (!lost) return filled.trim()
  return filled
    .replace(new RegExp(`([[(])(?:\\s*${EDGE})+\\s*`, 'g'), '$1')
    .replace(new RegExp(`\\s*(?:${EDGE}\\s*)+([\\])])`, 'g'), '$1')
    .replace(/\[\s*\]|\(\s*\)/g, '')
    .replace(new RegExp(`(${EDGE})(?:\\s*${EDGE})+`, 'g'), '$1')
    .replace(/\s+/g, ' ')
    .replace(new RegExp(`^(?:\\s*${EDGE})+\\s*`), '')
    .trim()
}

/** O título já tem o começo, e não só uma palavra com as mesmas letras. */
export function beginsWith(title: string, start: string): boolean {
  const [own, first] = [foldName(title), foldName(start)]
  return own.startsWith(first) && !(/[\p{L}\p{N}]$/u.test(first) && /^[\p{L}\p{N}]/u.test(own.slice(first.length)))
}

/** Põe o começo, sem repetir o que o título já tem. */
export function withStart(start: string, title: string): string {
  const own = title.trim()
  if (!start || beginsWith(own, start)) return own
  return `${start} ${own}`
}
export const onlyStart = (start: string, title: string): boolean => !title.trim() || (start !== '' && foldName(title) === foldName(start))

// ---- Seções ----

interface Heading {
  section: BugSection | null
  level: number
  /** Onde a linha começa e onde o texto da seção começa. */
  at: number
  body: number
}

/** Títulos do texto, como "### Resumo" ou "Resumo:". Um exemplo dentro de um bloco de código não conta. */
function headingsOf(text: string): Heading[] {
  const found: Heading[] = []
  let at = 0
  let fence = ''
  const lines = text.split('\n')
  const fenceOf = (line: string) => /^\s*(```|~~~)/.exec(line)?.[1]
  // Um bloco que não fecha, como um log colado pela metade, não esconde os títulos de baixo.
  const last = new Map(lines.map((line, index) => [fenceOf(line), index]))
  for (const [index, line] of lines.entries()) {
    const mark = fenceOf(line)
    if (mark && (fence ? fence === mark : last.get(mark)! > index)) fence = fence ? '' : mark
    else if (!fence) {
      const [, marks = ''] = /^\s{0,3}(#{1,6})(?=\s|\p{L})/u.exec(line) ?? []
      const section = BUG_SECTIONS.find((name) => {
        const own = foldName(name)
        const rest = foldName(line.replace(/^[\s#*_]+/, ''))
        return rest.startsWith(own) && (marks || /^[\s*_]*:/.test(rest.slice(own.length)) || /^\s*(\*\*|__)/.test(line)) && /^[\s*_#]*(?::|$)/.test(rest.slice(own.length))
      })
      if (section) {
        const colon = line.indexOf(':')
        found.push({ section, level: marks.length || 6, at, body: at + (colon < 0 ? line.length : colon + 1) })
      } else if (marks) found.push({ section: null, level: marks.length, at, body: at + line.length })
    }
    at += line.length + 1
  }
  return found
}

/** Marcas de lista, de ênfase e de citação sozinhas não são conteúdo. */
const isBlank = (text: string): boolean => !text.replace(/^\s*(?:[-*+>]|\d+[.)])(?=\s|$)/gm, '').replace(/[-\s*_#>`~]/g, '')

interface Part extends Heading {
  end: number
  blank: boolean
}
function partsOf(text: string): Part[] {
  const headings = headingsOf(text)
  return headings.map((heading, index) => {
    // Um título menor, dentro da seção, faz parte dela.
    const next = headings.slice(index + 1).find(({ section, level }) => section || level <= heading.level)
    const end = next?.at ?? text.length
    return { ...heading, end, blank: isBlank(text.slice(heading.body, end)) }
  })
}

/** Seções exigidas que faltam ou estão vazias. "a confirmar" conta como preenchida: está à vista de quem lê. */
export function missingSections(description: string, required: readonly BugSection[]): BugSection[] {
  const filled = new Set(partsOf(description).flatMap(({ section, blank }) => (section && !blank ? [section] : [])))
  return required.filter((section) => !filled.has(section))
}

/** Acrescenta no fim os títulos que faltam, sem mexer no resto. */
export function withSections(description: string, required: readonly BugSection[]): string {
  const has = new Set(partsOf(description).map(({ section }) => section))
  const more = required.filter((section) => !has.has(section)).map((section) => `### ${section}\n`)
  if (!more.length) return description
  const before = description.trimEnd()
  return `${before && `${before}\n\n`}${more.join('\n')}`
}

/** Tira os títulos sem texto, que não dizem nada à IA. */
export function withoutBlank(description: string): string {
  const drop = partsOf(description).filter(({ section, blank }) => section && blank)
  return drop.reduceRight((text, { at, end }) => text.slice(0, at) + text.slice(end), description).trim()
}

/** O texto com todos os títulos exigidos e onde escrever a primeira seção vazia. */
export function readyToFill(description: string, required: readonly BugSection[]): { text: string; at: number } {
  let text = withSections(description, required)
  const [first] = missingSections(text, required)
  const part = partsOf(text).find(({ section, blank }) => section === first && blank)
  if (!part) return { text, at: text.length }
  if (part.body === text.length && text[part.body - 1] !== ':') text += '\n'
  return { text, at: text[part.body] === '\n' && text[part.body - 1] !== ':' ? part.body + 1 : part.body }
}

// ---- Avisos e regras para a IA ----

export const fillText = (missing: readonly BugSection[]): string => `Preencha ${joinNames(missing)}.`
export const titleText = (start: string): string => (start ? `Escreva o título depois de ${start}.` : 'Dê um título ao bug.')

/** Confere um relato da pessoa. O que vem do agente ou da IDE é salvo mesmo incompleto. */
export function checkReport({ title, description }: { title: string; description: string }, start: string, required: readonly BugSection[]): void {
  if (onlyStart(start, title)) throw new Error(titleText(start))
  const missing = missingSections(description, required)
  if (missing.length) throw new Error(fillText(missing))
}

const sectionRule = (sections: readonly BugSection[]): string => `Preencha sempre ${sections.length === 1 ? 'a seção' : 'as seções'} ${joinNames(sections.map((name) => `"### ${name}"`))}. Sem a informação, escreva "a confirmar".`

/** O que o agente e a IDE precisam saber para relatar no modelo. */
export function reportRule({ sections, title }: BugTemplate): string {
  return [
    ...(sections.length ? [`Na descrição de cada defeito: ${sectionRule(sections)}`] : []),
    ...(title ? [`O SentinelQA põe "${title}" no começo do título, com os valores no lugar dos nomes. Escreva só o resto.`] : []),
  ].join('\n')
}
export const sectionsForAi = (sections: readonly BugSection[]): string => (sections.length ? `\n- ${sectionRule(sections)}` : '')
