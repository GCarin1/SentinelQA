import { safeUrl, type SecurityFinding, type SecurityLevel } from '../../shared/security-rules'
import { within } from './limit'

interface Flaw {
  below?: string
  atOrAbove?: string
  excludes?: string[]
  severity?: string
  cwe?: string[]
  summary?: string
  id?: string
}
interface Library {
  func?: string[]
  uri?: string[]
  filename?: string[]
  filecontent?: string[]
  filecontentreplace?: string[]
  flaws: Flaw[]
}
interface Base {
  /** Dia em que a base foi baixada. */
  date: string
  libraries: Record<string, Library>
}

/** Um script da página. Sem conteúdo, só o endereço ajuda a reconhecer a biblioteca. */
export interface PageScript {
  url: string
  content: string | null
}
/** Biblioteca reconhecida pelo que a própria página diz dela. */
export interface Declared {
  name: string
  version: string
}

const VERSION = '[0-9][0-9.a-z_\\-]+'
/** Um pacote maior que isto não é lido inteiro: o começo traz o aviso da biblioteca principal. */
const MAX_SCRIPT = 3_000_000
/** Padrões conferidos de uma vez, antes de devolver a vez à tela. */
const GROUP = 20

type Extractor = { name: string; pattern: RegExp; replacement?: string }
interface Loaded {
  base: Base
  uri: Extractor[]
  filename: Extractor[]
  content: Extractor[]
  replace: Extractor[]
}
let loaded: Promise<Loaded> | null = null

/** A base tem 200 KB e centenas de padrões, então só é lida quando alguém pede. */
const load = (): Promise<Loaded> =>
  (loaded ??= import('./libraries.json').then(({ default: base }) => {
    const all = Object.entries(base.libraries as Record<string, Library>)
    const compile = (key: 'uri' | 'filename' | 'filecontent', wrap = (text: string) => text): Extractor[] =>
      all.flatMap(([name, library]) => (library[key] ?? []).map((text) => ({ name, pattern: new RegExp(wrap(text.replaceAll('§§version§§', VERSION)), 'g') })))
    return {
      base: base as unknown as Base,
      uri: compile('uri'),
      filename: compile('filename', (text) => `^${text}$`),
      content: compile('filecontent'),
      replace: all.flatMap(([name, { filecontentreplace = [] }]) =>
        filecontentreplace.flatMap((text) => {
          const parts = /^\/(.*[^\\])\/([^/]+)\/$/s.exec(text.replaceAll('§§version§§', VERSION))
          return parts ? [{ name, pattern: new RegExp(parts[1]!, 'g'), replacement: parts[2]! }] : []
        }),
      ),
    }
  }))

/** Lê as versões que as bibliotecas publicam na página, sem carregar nem criar nada. */
export async function declaredScript(): Promise<string> {
  const { base } = await load()
  const reads = Object.entries(base.libraries).flatMap(([name, { func = [] }]) => func.map((expression) => `[${JSON.stringify(name)}, () => (${expression})]`))
  return `[${reads.join(',')}].flatMap(([name, read]) => { try { const version = read(); return typeof version === 'string' && /^\\d[\\w.+-]{0,40}$/.test(version) ? [{ name, version }] : [] } catch { return [] } })`
}

const LEVEL: Record<string, SecurityLevel> = { critical: 'critico', high: 'serio', medium: 'moderado', low: 'leve' }
const ORDER: SecurityLevel[] = ['critico', 'serio', 'moderado', 'leve']

/** Versões da mesma biblioteca em uma página. Mais que isso não é uma página de verdade. */
const MAX_VERSIONS = 5

/** Compara como a base do Retire.js: um trecho com letra é anterior à versão pronta. */
export function atOrAbove(one: string, other: string): boolean {
  const parts = (version: string) => {
    const tokens = version.split(/([.\-+])/)
    return tokens.flatMap((part, index) => (index % 2 ? [] : [/^\d+$/.test(part) ? { rank: tokens[index - 1] === '-' ? 0 : 2, value: Number(part) } : { rank: 1, value: part }]))
  }
  const [a, b] = [parts(one), parts(other)]
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const left = a[index] ?? { rank: 2, value: 0 }
    const right = b[index] ?? { rank: 2, value: 0 }
    if (left.rank !== right.rank) return left.rank > right.rank
    if (left.value !== right.value) return left.value > right.value
  }
  return true
}

const flawsOf = ({ flaws }: Library, version: string): Flaw[] =>
  flaws.filter(
    ({ below, atOrAbove: from, excludes }) => (!below || !atOrAbove(version, below)) && (!from || atOrAbove(version, from)) && !excludes?.includes(version),
  )

/** Um código no nome do arquivo, como svelte-890f984e77ad.js, não é uma versão. */
const isVersion = (version: string) => !/^[\da-f]{7,}$/.test(version)

/** Bibliotecas que a página usa e que têm falha publicada, uma por versão. */
export async function findLibraries(scripts: PageScript[], declared: Declared[]): Promise<{ date: string; findings: SecurityFinding[] }> {
  const { base, uri, filename, content, replace } = await load()
  const seen = new Map<string, { name: string; version: string; from: string }>()
  const note = (name: string, version: string, from: string) => {
    const clean = version.replace(/\+.*$/, '').replace(/([.-](min|bundle|slim|core|umd|esm|prod|production|dev|development|full|all|pack|packed))+$/i, '').replace(/[.-]+$/, '')
    const key = `${name} ${clean}`
    if (!seen.has(key) && [...seen.values()].filter((item) => item.name === name).length < MAX_VERSIONS) seen.set(key, { name, version: clean, from })
  }
  const search = async (list: Extractor[], text: string, from: string, valid = (_: string) => true) => {
    const read = (part: Extractor[]) =>
      part.flatMap(({ name, pattern, replacement }) => {
        const found: { name: string; version: string }[] = []
        for (const match of text.matchAll(pattern)) {
          const version = replacement ? match[0].replace(new RegExp(pattern.source), replacement) : match[1]
          if (version && valid(version)) found.push({ name, version })
          if (found.length > MAX_VERSIONS * 4) break
        }
        return found
      })
    let any = false
    for (let index = 0; index < list.length; index += GROUP) {
      const part = list.slice(index, index + GROUP)
      // Um padrão que se enrola em um script estranho fica de fora, e os outros do grupo seguem.
      const found = within(150, () => read(part)) ?? part.flatMap((item) => within(50, () => read([item])) ?? [])
      for (const { name, version } of found) {
        any = true
        note(name, version, from)
      }
      // Vários pacotes grandes de uma vez parariam a tela do aplicativo.
      await new Promise((resolve) => setImmediate(resolve))
    }
    return any
  }
  for (const { url, content: source } of scripts) {
    const from = url ? safeUrl(url).slice(0, 200) : 'script escrito na página'
    if (source) {
      const text = source
        .slice(0, MAX_SCRIPT)
        .replace(/\r\n?/g, '\n')
        // Milhares de espaços seguidos travam alguns padrões da base.
        .replace(/\s{40,}/g, (space) => (space.includes('\n') ? '\n' : ' '))
      if (!(await search(content, text, from))) await search(replace, text, from)
    }
    if (!url) continue
    const plain = url.replace(/[?#].*$/s, '').slice(0, 2000)
    await search(uri, plain, from, isVersion)
    await search(filename, plain.split('/').at(-1)!, from, isVersion)
  }
  for (const { name, version } of declared) note(name, version, 'informado pela própria biblioteca')

  const findings = [...seen.values()].flatMap(({ name, version, from }): SecurityFinding[] => {
    const library = base.libraries[name]
    const flaws = library ? flawsOf(library, version) : []
    if (!flaws.length) return []
    const levels = flaws.map(({ severity = '' }) => LEVEL[severity] ?? 'moderado')
    const level = ORDER.find((item) => levels.includes(item))!
    const worst = flaws.toSorted((a, b) => ORDER.indexOf(LEVEL[a.severity ?? ''] ?? 'moderado') - ORDER.indexOf(LEVEL[b.severity ?? ''] ?? 'moderado'))
    // Só a versão que corrige todas serve, e uma falha sem correção não tem versão a indicar.
    const fixed = flaws.every(({ below }) => below) ? flaws.map(({ below }) => below!).reduce((best, item) => (atOrAbove(item, best) ? item : best)) : null
    return [
      {
        rule: `biblioteca-${name}`,
        standard: [...new Set(worst.flatMap(({ cwe = [] }) => cwe))].slice(0, 3).join(', ') || 'CWE-1395',
        level,
        title: `Biblioteca com falha publicada: ${name} ${version}`,
        why: `${flaws.length === 1 ? 'Há 1 falha publicada' : `Há ${flaws.length} falhas publicadas`} para esta versão. O site só está exposto se usar a parte afetada, e quem ataca procura por ela.`,
        elements: worst.map(({ id, summary, below }) => ({
          place: `${name} ${version}, ${id ?? summary ?? 'sem identificador'}`,
          evidence: `${id ? `${id}: ` : ''}${summary ?? 'sem descrição na base'} (${from})`,
          fix: below ? `Atualizar ${name} para ${fixed ?? below} ou mais nova.` : `Ainda não há versão corrigida de ${name}. Avalie trocar a biblioteca.`,
        })),
      },
    ]
  })
  // Duas versões da mesma biblioteca na página são o mesmo problema, com as falhas das duas.
  const merged = new Map<string, SecurityFinding>()
  for (const finding of findings) {
    const known = merged.get(finding.rule)
    if (!known) merged.set(finding.rule, finding)
    else
      merged.set(finding.rule, {
        ...known,
        level: ORDER.find((level) => level === known.level || level === finding.level)!,
        title: `${known.title} e ${finding.title.split(' ').at(-1)}`,
        elements: [...known.elements, ...finding.elements],
      })
  }
  return { date: base.date, findings: [...merged.values()] }
}
