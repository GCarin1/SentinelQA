import { randomUUID } from 'node:crypto'
import { keyOf, merge, OPTIONS_ID, type ChangeKind } from '../shared/changes'
import type { ItemKind } from '../shared/project'
import { foldName } from '../shared/suites'
import type { Choice } from '../shared/versions'
import { DIRS, json, OPTIONS_FILE, outputs, ROOT_FILE, signatureOf, tableFile } from './project-files'

type Files = Map<string, string>
/** Um item inteiro: os dados, a tabela de exemplos e o código escrito à mão. */
interface Doc {
  kind: ChangeKind
  id: string
  body: unknown
  table?: unknown
  /** Por posição em `outputs`. */
  code?: (string | null)[]
}
const CODED = ['teste', 'tela', 'fluxo'] as const
const isCoded = (kind: ChangeKind): kind is ItemKind => (CODED as readonly string[]).includes(kind)
const FIXED: [string, ChangeKind, string][] = [
  ['data/dados.json', 'dado', 'dados'],
  ['data/ambientes.json', 'dado', 'ambientes'],
  [OPTIONS_FILE, 'opcao', OPTIONS_ID],
  [ROOT_FILE, 'arquivo', ROOT_FILE],
]
const fields = (body: unknown) =>
  typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
const placeOf = ({ body }: Doc): string => String(fields(body)['arquivo'] ?? '')

/** Os itens de uma versão. Um arquivo que não é JSON entra como texto. */
function docsOf(files: Files): Map<string, Doc> {
  const parse = (text: string): unknown => {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  const docs = new Map<string, Doc>()
  for (const [file, kind, id] of FIXED) if (files.has(file)) docs.set(keyOf(kind, id), { kind, id, body: parse(files.get(file)!) })
  for (const [kind, dir] of Object.entries(DIRS) as [keyof typeof DIRS, string][]) {
    for (const [file, text] of files) {
      if (!file.startsWith(`${dir}/`) || !file.endsWith('.json')) continue
      const id = file.slice(dir.length + 1, -5)
      const doc: Doc = { kind, id, body: parse(text) }
      const place = placeOf(doc)
      if (kind === 'teste' && files.has(tableFile(place))) doc.table = parse(files.get(tableFile(place))!)
      if (isCoded(kind) && place) {
        const code = outputs(kind, place).map((name) => {
          const written = files.get(name)?.replace(/\r\n?/g, '\n')
          return written !== undefined && signatureOf(written) !== 'certa' ? written : null
        })
        if (code.some((item) => item !== null)) doc.code = code
      }
      docs.set(keyOf(kind, id), doc)
    }
  }
  return docs
}

/** Todos os arquivos que pertencem aos itens de uma versão, inclusive os gerados. */
function filesOf(docs: Map<string, Doc>): Set<string> {
  const out = new Set<string>()
  for (const doc of docs.values()) {
    const fixed = FIXED.find(([, kind, id]) => kind === doc.kind && id === doc.id)
    out.add(fixed ? fixed[0] : `${DIRS[doc.kind as keyof typeof DIRS]}/${doc.id}.json`)
    const place = placeOf(doc)
    if (isCoded(doc.kind) && place) outputs(doc.kind, place).forEach((file) => out.add(file))
    if (doc.kind === 'teste' && place) out.add(tableFile(place))
  }
  return out
}

export interface MergeResult {
  /** O que os arquivos dos itens devem ter. Null apaga. */
  files: Map<string, string | null>
  /** Código gerado, a refazer a partir dos itens. */
  generated: Set<string>
}

/** Junta duas versões do projeto por item, e não por linha de arquivo. */
export class ProjectMerge {
  private sides: Record<'base' | 'mine' | 'theirs', Map<string, Doc>>
  /** Itens que os dois lados mudaram na mesma parte. */
  readonly conflicts: { key: string; kind: ChangeKind; id: string; mineGone: boolean; theirsGone: boolean; both: boolean }[] = []

  constructor(base: Files, mine: Files, theirs: Files) {
    this.sides = { base: docsOf(base), mine: docsOf(mine), theirs: docsOf(theirs) }
    // Sem o arquivo de opções, vale o padrão: voltar a ele muda um campo, e não apaga os que o outro lado escolheu.
    const options = keyOf('opcao', OPTIONS_ID)
    const all = Object.values(this.sides)
    if (all.some((docs) => docs.has(options))) for (const docs of all) if (!docs.has(options)) docs.set(options, { kind: 'opcao', id: OPTIONS_ID, body: {} })
    for (const key of new Set([...this.sides.mine.keys(), ...this.sides.theirs.keys()])) {
      if (!this.join(key, 'minha').conflict) continue
      const [own, other] = [this.sides.mine.get(key), this.sides.theirs.get(key)]
      const { kind, id } = (own ?? other)!
      this.conflicts.push({
        key,
        kind,
        id,
        mineGone: !own,
        theirsGone: !other,
        both: (kind === 'teste' || kind === 'fluxo') && !!own && !!other,
      })
    }
  }

  /** Arquivos que esta junção decide. */
  get owned(): Set<string> {
    return new Set(Object.values(this.sides).flatMap((docs) => [...filesOf(docs)]))
  }

  private join(key: string, side: 'minha' | 'outra'): { doc: Doc | undefined; conflict: boolean } {
    const [base, mine, theirs] = [this.sides.base.get(key), this.sides.mine.get(key), this.sides.theirs.get(key)]
    const plain = (doc: Doc | undefined) => doc && { body: doc.body, table: doc.table, code: doc.code }
    // Um lado apagou e o outro mudou, ou o arquivo não pôde ser lido: a escolha vale para o item inteiro.
    const whole = !mine || !theirs || [mine, theirs].some(({ body }) => typeof body === 'string')
    if (whole) {
      const [b, m, t] = [plain(base), plain(mine), plain(theirs)].map((doc) => JSON.stringify(doc))
      if (m === t || b === t) return { doc: mine, conflict: false }
      if (b === m) return { doc: theirs, conflict: false }
      return { doc: side === 'minha' ? mine : theirs, conflict: true }
    }
    // O nome do arquivo segue o nome do item, e os dois lados podem ter chegado a nomes diferentes sem discordar.
    const place =
      placeOf(theirs) !== (base ? placeOf(base) : '') && placeOf(mine) === (base ? placeOf(base) : '') ? placeOf(theirs) : placeOf(mine)
    const settled = (doc: Doc | undefined) =>
      doc && place && fields(doc.body)['arquivo'] !== undefined
        ? { ...plain(doc)!, body: { ...fields(doc.body), arquivo: place } }
        : plain(doc)
    const { value, conflict } = merge(settled(base), settled(mine), settled(theirs), side)
    return { doc: { ...mine, code: undefined, table: undefined, ...(value as Omit<Doc, 'kind' | 'id'>) } as Doc, conflict }
  }

  /** O resultado, com a escolha feita em cada conflito. */
  resolve(choices: Map<string, Choice>): MergeResult {
    const missing = this.conflicts.filter(({ key }) => !choices.has(key))
    if (missing.length) throw new Error(missing.length === 1 ? 'Falta 1 escolha.' : `Faltam ${missing.length} escolhas.`)
    const { mine, theirs } = this.sides
    const final = new Map<string, Doc>()
    for (const key of new Set([...mine.keys(), ...theirs.keys()])) {
      const choice = choices.get(key) ?? 'minha'
      const { doc } = choice === 'duas' ? { doc: theirs.get(key) } : this.join(key, choice)
      if (doc) final.set(key, structuredClone(doc))
    }
    for (const { key, both } of this.conflicts) {
      if (choices.get(key) !== 'duas') continue
      if (!both) throw new Error('Não dá para ficar com as duas versões deste item.')
      const own = structuredClone(mine.get(key)!)
      const id = randomUUID()
      own.body = {
        ...fields(own.body),
        id,
        nome: `${String(fields(own.body)['nome'])}, minha versão`,
        arquivo: `${placeOf(own)}-${id.slice(0, 4)}`,
        ...(own.kind === 'teste' ? { copiaDe: own.id } : {}),
      }
      final.set(keyOf(own.kind, id), { ...own, id })
    }
    this.heal(final)
    this.settleNames(final)

    const files = new Map<string, string | null>([...this.owned].map((file) => [file, null]))
    const generated = new Set<string>()
    for (const doc of final.values()) {
      const fixed = FIXED.find(([, kind, id]) => kind === doc.kind && id === doc.id)
      const text = (value: unknown) => (typeof value === 'string' ? value : json(value))
      files.set(fixed ? fixed[0] : `${DIRS[doc.kind as keyof typeof DIRS]}/${doc.id}.json`, text(doc.body))
      if (doc.kind === 'opcao' && !Object.keys(fields(doc.body)).length && typeof doc.body !== 'string') files.set(OPTIONS_FILE, null)
      const place = placeOf(doc)
      if (doc.table !== undefined) files.set(tableFile(place), text(doc.table))
      if (!isCoded(doc.kind) || !place) continue
      outputs(doc.kind, place).forEach((file, index) => {
        const written = doc.code?.[index]
        if (written != null) files.set(file, written)
        else {
          files.delete(file)
          generated.add(file)
        }
      })
    }
    return { files, generated }
  }

  /** Um lado apagou o que o outro passou a usar: a tela, o elemento ou o fluxo volta. */
  private heal(final: Map<string, Doc>): void {
    const elementsOf = (doc: Doc) =>
      Array.isArray(fields(doc.body)['elementos']) ? (fields(doc.body)['elementos'] as Record<string, unknown>[]) : []
    const all = [...this.sides.mine.values(), ...this.sides.theirs.values()]
    for (let again = true; again;) {
      again = false
      const known = new Set([...final.values()].flatMap((doc) => (doc.kind === 'tela' ? elementsOf(doc).map(({ id }) => id) : [])))
      for (const doc of [...final.values()]) {
        const steps = fields(doc.body)['passos']
        if (!Array.isArray(steps)) continue
        for (const step of steps as Record<string, unknown>[]) {
          const flow = step['fluxo']
          // Um lado usou o fluxo e o outro deu a ele mais um parâmetro.
          const params = typeof flow === 'string' ? fields(final.get(keyOf('fluxo', flow))?.body)['parametros'] : null
          if (Array.isArray(params)) step['values'] = { ...Object.fromEntries(params.map((name) => [name, ''])), ...fields(step['values']) }
          if (typeof flow === 'string' && !final.has(keyOf('fluxo', flow))) {
            const lost = all.find((item) => item.kind === 'fluxo' && item.id === flow)
            if (lost) {
              final.set(keyOf('fluxo', flow), structuredClone(lost))
              again = true
            }
          }
          const element = fields(step['target'])['element']
          if (typeof element !== 'string' || known.has(element)) continue
          const lost = all.find((item) => item.kind === 'tela' && elementsOf(item).some(({ id }) => id === element))
          if (!lost) continue
          known.add(element)
          const screen = final.get(keyOf('tela', lost.id))
          if (screen) elementsOf(screen).push(structuredClone(elementsOf(lost).find(({ id }) => id === element)!))
          else {
            final.set(keyOf('tela', lost.id), structuredClone(lost))
            elementsOf(lost).forEach(({ id }) => known.add(id))
          }
        }
      }
    }
  }

  /** Itens diferentes, criados dos dois lados com o mesmo nome ou o mesmo arquivo. */
  private settleNames(final: Map<string, Doc>): void {
    const taken = new Set<string>()
    const environments = final.get(keyOf('dado', 'ambientes'))?.body
    if (Array.isArray(environments)) {
      const names = new Set<string>()
      for (const item of environments.map(fields)) {
        const base = String(item['nome'] ?? '').trim()
        for (let copy = 2; names.has(String(item['nome']).trim().toLowerCase()); copy++) item['nome'] = `${base} (${copy})`
        names.add(String(item['nome']).trim().toLowerCase())
      }
    }
    // Quem já estava aqui fica com o nome.
    const order = [...final.entries()].sort(([a], [b]) => Number(this.sides.mine.has(b)) - Number(this.sides.mine.has(a)))
    for (const [, doc] of order) {
      const body = fields(doc.body)
      const place = placeOf(doc)
      if (place) {
        const key = `${doc.kind} ${place}`
        if (taken.has(key))
          body['arquivo'] = `${place}-${doc.id
            .replace(/[^0-9a-z]/gi, '')
            .toLowerCase()
            .slice(0, 4)}`
        taken.add(`${doc.kind} ${placeOf(doc)}`)
      }
      // Dois testes podem ter o mesmo nome.
      if (typeof body['nome'] !== 'string' || (doc.kind !== 'tela' && doc.kind !== 'fluxo' && doc.kind !== 'suite')) continue
      const base = body['nome']
      // A lista de suítes também não distingue acentos nem espaços repetidos.
      const same = (name: string) => (doc.kind === 'suite' ? foldName(name.replace(/\s+/g, ' ')) : name.toLocaleLowerCase('pt-BR'))
      const key = (name: string) => `${doc.kind} nome ${same(name)}`
      for (let copy = 2; taken.has(key(body['nome'] as string)); copy++) body['nome'] = `${base} (${copy})`
      taken.add(key(body['nome'] as string))
    }
  }
}
