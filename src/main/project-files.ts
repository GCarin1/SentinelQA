import { createHash, randomUUID } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { checkExamples, type Datum } from '../shared/data'
import { checkEnvironments, knownColor, knownPageWait, knownWait, type Environment } from '../shared/environments'
import { isAppTest } from '../shared/methods'
import {
  linkToScreens,
  protect,
  withOptions,
  type DamagedFile,
  type EditedFile,
  type ItemKind,
  type ProjectContent,
  type ProjectMethod,
  type ProjectScreen,
  type ProjectTest,
} from '../shared/project'
import { SECURITY_CORE, securityCore, TAGS_CORE, tagsCore, ACCESSIBILITY_CORE, accessibilityCore, COMMON, withAccessibility, envExample, flowCode, loginCode, rootFiles, screenCode, testCode, type Files } from '../shared/project-code'
import { isAppStep, toGherkin, type Keywords, type Step, type TestCase } from '../shared/steps'
import { checkSuites, SUITE_GOALS } from '../shared/suites'
import { DEFAULT_PREFERENCES, PREFERENCE_CHECKS, type Goals, type TestStyle } from '../shared/preferences'
import {
  array,
  boolean,
  Damaged,
  map,
  method,
  nullable,
  number,
  object,
  oneOf,
  optional,
  record,
  siteScreen,
  string,
  testCase,
} from './checks'
import { slug } from './exporter'

/** Versão do formato em `.sentinelqa`. */
const FORMAT = 1
const HOME = '.sentinelqa'
/** O que a gravação em andamento ainda vai trocar ou apagar. Só fica na pasta quando o aplicativo é interrompido no meio. */
const PENDING_FILE = `${HOME}/gravacao.novo`
const STAGED = /\.[0-9a-f]{8}\.novo$/
export const ROOT_FILE = `${HOME}/projeto.json`
/** Escrita dos testes e metas. Só existe quando alguém escolhe algo, e uma versão anterior do aplicativo o ignora. */
export const OPTIONS_FILE = `${HOME}/preferencias.json`
const LOGIN_FILE = 'tests/entrar.setup.ts'
const ENV_FILE = '.env.example'
const MAX_FILE = 5 * 1024 * 1024
export const DIRS = { teste: `${HOME}/testes`, tela: `${HOME}/telas`, fluxo: `${HOME}/fluxos`, suite: `${HOME}/suites` } as const
type Kind = keyof typeof DIRS

/** Onde ficam os valores secretos, fora da pasta. A chave junta o ambiente, ou vazio, e o nome do dado. */
export interface SecretValues {
  get(key: string): string
  set(key: string, value: string): void
}
export const secretKey = (environment: string, name: string): string => `${environment.replaceAll('%', '%25').replaceAll('/', '%2F')}/${name}`
/** Como a chave era antes, quando uma barra no ambiente podia coincidir com a de outro dado. */
export const oldSecretKey = (environment: string, name: string): string => `${environment}/${name}`
const secretOf = (secrets: SecretValues, environment: string, name: string): string =>
  secrets.get(secretKey(environment, name)) || secrets.get(oldSecretKey(environment, name))

export interface ProjectState {
  content: ProjectContent
  damaged: DamagedFile[]
  edited: EditedFile[]
}

/** O código foi alterado à mão, e gravar por cima perderia a alteração. */
export class EditedByHand extends Error {
  constructor(readonly files: EditedFile[]) {
    super(
      `O código de ${files.map(({ name }) => name).join(', ')} foi alterado fora do SentinelQA. Escolha entre manter o código e gerar de novo.`,
    )
  }
}

// ---- Texto dos arquivos ----

export const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`
const clean = (text: string) => text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
const SIGNATURE = /^(?:\/\/|#) Gerado pelo SentinelQA\. .*Assinatura: ([0-9a-f]{16})$/m
const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)

/** Põe no arquivo uma marca que deixa de valer quando alguém muda o conteúdo. */
function sign(file: string, text: string): string {
  const line = (mark: string) =>
    `${mark} Gerado pelo SentinelQA. Mude no aplicativo, ou ele perguntará antes de gerar de novo. Assinatura: ${hash(text)}`
  // O idioma do Gherkin precisa vir na primeira linha.
  if (file.endsWith('.feature')) return text.replace('\n', `\n${line('#')}\n`)
  return `${line(file.endsWith('.ts') ? '//' : '#')}\n${text}`
}

export function signatureOf(text: string): 'nenhuma' | 'certa' | 'alterada' {
  const match = SIGNATURE.exec(text)
  if (!match) return 'nenhuma'
  return hash(text.slice(0, match.index) + text.slice(match.index + match[0].length + 1)) === match[1] ? 'certa' : 'alterada'
}

// O Windows não aceita estes nomes de arquivo.
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/
function fileName(text: string, fallback: string): string {
  const name = slug(text, fallback)
  return RESERVED.test(name) || /^\d/.test(name) ? `${fallback}-${name}` : name
}

export const PLACE: Record<ItemKind, RegExp> = { teste: /^[a-z0-9-]+\/[a-z0-9-]+$/, tela: /^[a-z0-9-]+$/, fluxo: /^[a-z0-9-]+$/ }
const ID = /^[\w-]{1,64}$/

/** Arquivos gerados de cada item. */
export function outputs(kind: ItemKind, place: string): string[] {
  if (kind === 'tela') return [`pages/${place}.ts`]
  if (kind === 'fluxo') return [`flows/${place}.ts`]
  return [`tests/${place}.spec.ts`, `features/${place}.feature`]
}
export const tableFile = (place: string) => `data/${place}.json`

export interface Parsed {
  state: ProjectState
  /** Onde está o código de cada item, pela identidade. */
  places: Map<string, string>
  /** Itens que não puderam ser lidos: o arquivo deles não muda. */
  broken: Set<string>
}

const byName = <T extends { name: string }>(items: T[]) =>
  items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || (a.name < b.name ? -1 : 1))

// Os campos ficam no mesmo nível, para a junção de versões decidir um a um.
function readOptions(source: Record<string, unknown>): { testStyle: TestStyle; goals: Goals } {
  const { testStyle, goals } = DEFAULT_PREFERENCES
  /** Um valor de uma versão mais nova do aplicativo vale como o padrão. */
  const known = <T>(work: () => T, fallback: T): T => {
    try {
      return work()
    } catch {
      return fallback
    }
  }
  const style = <K extends keyof TestStyle>(key: K, value: unknown): TestStyle[K] =>
    value === undefined ? testStyle[key] : known(() => PREFERENCE_CHECKS.testStyle({ ...testStyle, [key]: value })[key], testStyle[key])
  const goal = (key: keyof Goals, value: unknown): number | null =>
    value === undefined ? null : known(() => PREFERENCE_CHECKS.goals({ ...goals, [key]: value })[key], null)
  return {
    testStyle: { keywords: style('keywords', source['palavrasChave']), tags: style('tags', source['etiquetas']), nameRule: style('nameRule', source['regraDoNome']) },
    goals: { pass: goal('pass', source['metaDeAprovacao']), unstable: goal('unstable', source['metaDeInstaveis']) },
  }
}

function optionsJson({ testStyle, goals }: ProjectContent): Record<string, unknown> | null {
  const chosen = {
    ...(testStyle && testStyle.keywords !== 'pt' && { palavrasChave: testStyle.keywords }),
    ...(testStyle?.tags.length && { etiquetas: testStyle.tags }),
    ...(testStyle?.nameRule && { regraDoNome: testStyle.nameRule }),
    ...(goals && goals.pass !== null && { metaDeAprovacao: goals.pass }),
    ...(goals && goals.unstable !== null && { metaDeInstaveis: goals.unstable }),
  }
  return Object.keys(chosen).length ? chosen : null
}

/** Um projeto em uma pasta: lê e grava os testes, as telas, os fluxos, as suítes e os dados. */
export class ProjectFolder {
  constructor(
    readonly dir: string,
    private options: {
      secrets: SecretValues
      /** Onde fica a cópia de um código alterado à mão que foi gerado de novo. */
      copies: string
      /** Lê destes arquivos, como os de uma versão antiga, e não da pasta. */
      files?: Map<string, string>
    },
  ) {}

  /** Cria a pasta. Ela precisa estar vazia, a não ser pelo repositório Git. */
  static create(
    dir: string,
    content: ProjectContent,
    options: ConstructorParameters<typeof ProjectFolder>[1] & { workflow?: boolean },
  ): ProjectFolder {
    const existed = existsSync(dir)
    if (existed && !statSync(dir).isDirectory()) throw new Error('Escolha uma pasta, e não um arquivo.')
    if (existed && readdirSync(dir).some((name) => name !== '.git'))
      throw new Error('A pasta já tem arquivos. Escolha uma pasta vazia ou um nome novo.')
    mkdirSync(dir, { recursive: true })
    const folder = new ProjectFolder(dir, options)
    try {
      folder.write(new Map(Object.entries(rootFiles(content.name, fileName(content.name, 'projeto'), options.workflow === true))))
      folder.save(content, {
        state: { content: { ...content, tests: [], screens: [], methods: [], suites: [] }, damaged: [], edited: [] },
        places: new Map(),
        broken: new Set(),
      })
    } catch (error) {
      for (const name of readdirSync(dir)) if (name !== '.git') rmSync(join(dir, name), { recursive: true, force: true })
      if (!existed) rmdirSync(dir)
      throw error
    }
    return folder
  }

  static isProject(dir: string): boolean {
    return existsSync(join(dir, ...ROOT_FILE.split('/')))
  }

  read(): ProjectState {
    return this.parse().state
  }

  /** Termina a gravação que foi interrompida, ou descarta a que nem chegou a começar a troca. */
  recover(): void {
    const leftovers = (dir: string): string[] =>
      readdirSync(dir ? this.path(dir) : this.dir, { withFileTypes: true }).flatMap((item) => {
        const file = dir ? `${dir}/${item.name}` : item.name
        if (item.isDirectory()) return /^(\.git|node_modules)$/.test(item.name) ? [] : leftovers(file)
        return item.isFile() && STAGED.test(item.name) ? [file] : []
      })
    const pending = this.path(PENDING_FILE)
    if (existsSync(pending)) {
      const { marca, trocar, apagar } = object({ marca: string, trocar: array(string), apagar: array(string) })(JSON.parse(readFileSync(pending, 'utf8')), 'gravação')
      if (!STAGED.test(marca)) throw new Error(`O arquivo ${PENDING_FILE} está danificado.`)
      for (const file of trocar) if (existsSync(this.path(file + marca))) renameSync(this.path(file + marca), this.path(file))
      for (const file of apagar) rmSync(this.path(file), { force: true })
      rmSync(pending)
    }
    for (const file of leftovers('')) rmSync(this.path(file), { force: true })
  }

  /** Aplica uma mudança ao que está na pasta agora e grava só os arquivos que ficam diferentes. */
  update(change: (content: ProjectContent) => ProjectContent, before = this.parse()): ProjectState {
    return this.once(() => {
      this.save(change(structuredClone(before.state.content)), before)
      return this.read()
    })
  }

  /** O que está na pasta, com o caminho do código de cada item e os itens que não puderam ser lidos. */
  inspect(): Parsed {
    return this.parse()
  }

  /** Gera de novo o código que não combina com os passos. O que foi escrito à mão só é trocado quando está em `force`. */
  rebuild(force: Set<string>): ProjectState {
    const before = this.parse()
    // Sem nenhum arquivo a forçar, um código alterado à mão interromperia a gravação.
    this.save(before.state.content, before, new Set([...force, ROOT_FILE]))
    return this.read()
  }

  /** O código de um item como está na pasta. */
  code(kind: ItemKind, id: string): { file: string; text: string }[] {
    const place = this.parse().places.get(id)
    if (!place) throw new Error('Este item não está mais no projeto.')
    return outputs(kind, place).flatMap((file) => {
      const text = this.text(file)
      return text === null ? [] : [{ file, text }]
    })
  }

  /** Caminho completo de um arquivo do projeto. */
  locate(file: string): string {
    return this.path(file)
  }

  /** O código passa a ser mantido pela pessoa, fora da edição visual. */
  keepCode(kind: ItemKind, id: string): ProjectState {
    return this.setManual(kind, id, true)
  }

  /** Volta a gerar o código a partir dos passos. O que havia fica em uma cópia, fora da pasta do projeto. */
  regenerate(kind: ItemKind, id: string): { state: ProjectState; copy: string } {
    const { places } = this.parse()
    const place = places.get(id)
    if (!place) throw new Error('Este item não está mais no projeto.')
    const copy = this.keepCopy(outputs(kind, place))
    return { state: this.setManual(kind, id, false, new Set(outputs(kind, place))), copy }
  }

  private keepCopy(files: string[]): string {
    const copy = join(this.options.copies, `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 4)}`)
    for (const file of files) {
      const text = this.text(file)
      if (text === null || signatureOf(text) === 'certa') continue
      const target = join(copy, ...file.split('/'))
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, text)
    }
    return copy
  }

  private setManual(kind: ItemKind, id: string, manual: boolean, force = new Set<string>()): ProjectState {
    const before = this.parse()
    const mark = <T extends { manual?: boolean }>(item: T, own: string): T => {
      if (own !== id) return item
      const { manual: _manual, ...rest } = item
      return (manual ? { ...rest, manual } : rest) as T
    }
    const { content } = before.state
    this.save(
      {
        ...content,
        ...(kind === 'teste' && { tests: content.tests.map((item) => mark(item, item.uid)) }),
        ...(kind === 'tela' && { screens: content.screens.map((item) => mark(item, item.id)) }),
        ...(kind === 'fluxo' && { methods: content.methods.map((item) => mark(item, item.uid)) }),
      },
      before,
      force,
    )
    return this.read()
  }

  // ---- Leitura ----

  /** Caminho de um arquivo do projeto, que não pode sair da pasta nem por um atalho. */
  private path(file: string): string {
    const parts = file.split('/')
    if (parts.some((part) => !part || part === '.' || part === '..' || /[\\:]/.test(part)))
      throw new Error(`O caminho ${file} sai da pasta do projeto.`)
    let at = this.dir
    for (const [index, part] of parts.entries()) {
      at = join(at, part)
      if (this.realDirs?.has(at)) continue
      const stat = lstatSync(at, { throwIfNoEntry: false })
      if (stat?.isSymbolicLink()) throw new Error(`O arquivo ${file} é um atalho para fora do projeto.`)
      if (index < parts.length - 1 && stat?.isDirectory()) this.realDirs?.add(at)
    }
    return at
  }

  /** Pastas já conferidas e textos já lidos nesta passada. */
  private realDirs: Set<string> | null = null
  private texts: Map<string, string | null> | null = null

  /** Lê cada arquivo do disco uma vez só durante `work`, que é síncrono: ler, mudar e gravar passam várias vezes por todos. */
  once<T>(work: () => T): T {
    if (this.texts) return work()
    this.realDirs = new Set()
    this.texts = new Map()
    try {
      return work()
    } finally {
      this.realDirs = null
      this.texts = null
    }
  }

  private text(file: string): string | null {
    const { files } = this.options
    if (files) return files.has(file) ? clean(files.get(file)!) : null
    const known = this.texts?.get(file)
    if (known !== undefined) return known
    const path = this.path(file)
    const stat = statSync(path, { throwIfNoEntry: false })
    if (stat && (!stat.isFile() || stat.size > MAX_FILE)) throw new Error('O arquivo é grande demais ou não é um arquivo comum.')
    const text = stat ? clean(readFileSync(path, 'utf8')) : null
    this.texts?.set(file, text)
    return text
  }

  private json(file: string): Record<string, unknown> {
    const text = this.text(file)
    if (text === null) throw new Error('O arquivo não existe.')
    if (/^(<{7}|={7}|>{7})/m.test(text)) throw new Error('Há um conflito de versões a resolver neste arquivo.')
    try {
      return record(JSON.parse(text), 'conteúdo')
    } catch (error) {
      throw error instanceof SyntaxError ? new Error('O conteúdo não está no formato JSON.') : error
    }
  }

  private names(dir: string): string[] {
    const { files } = this.options
    if (files) return [...files.keys()].flatMap((file) => (file.startsWith(`${dir}/`) ? [file.slice(dir.length + 1)] : []))
    const path = this.path(dir)
    return existsSync(path) ? readdirSync(path) : []
  }

  private list(kind: Kind): { file: string; id: string }[] {
    return this.names(DIRS[kind])
      .filter((name) => /^[^./][^/]*\.json$/.test(name))
      .map((name) => ({ file: `${DIRS[kind]}/${name}`, id: name.slice(0, -5) }))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
  }

  private parse(): Parsed {
    return this.once(() => this.parseAll())
  }

  private parseAll(): Parsed {
    const damaged: DamagedFile[] = []
    const broken = new Set<string>()
    const places = new Map<string, string>()
    if (this.text(ROOT_FILE) === null) throw new Error(`O arquivo ${ROOT_FILE} não existe. A pasta do projeto pode ter sido movida ou apagada.`)
    const root = (() => {
      try {
        const source = this.json(ROOT_FILE)
        number(source['formato'], 'formato')
        return source
      } catch (error) {
        throw new Error(`${ROOT_FILE}: ${error instanceof Damaged ? `conteúdo inesperado em ${error.where}.` : (error as Error).message}`)
      }
    })()
    if (number(root['formato'], 'formato') > FORMAT)
      throw new Error('Este projeto foi gravado por uma versão mais nova. Atualize o SentinelQA para abrir.')

    const attempt = <T>(file: string, work: () => T): T | null => {
      try {
        return work()
      } catch (error) {
        damaged.push({
          file,
          message:
            error instanceof Damaged ? `Conteúdo inesperado em ${error.where}.` : error instanceof Error ? error.message : String(error),
        })
        return null
      }
    }
    const items = <T>(kind: Kind, read: (source: Record<string, unknown>, id: string) => T): T[] =>
      this.list(kind).flatMap(({ file, id }) => {
        const item = attempt(file, () => {
          const source = this.json(file)
          if (!ID.test(id) || source['id'] !== id) throw new Error('A identificação não combina com o nome do arquivo.')
          if (kind !== 'suite') {
            const place = string(source['arquivo'], 'arquivo')
            if (!PLACE[kind].test(place)) throw new Error('O caminho do código sai da pasta do projeto.')
            const read_ = read(source, id)
            places.set(id, place)
            return read_
          }
          return read(source, id)
        })
        if (item === null) broken.add(id)
        return item === null ? [] : [item]
      })
    const manual = (source: Record<string, unknown>) => (source['codigo'] === 'manual' ? { manual: true } : {})

    const names: string[] = []
    const unique = (name: string, what: string) => {
      const key = `${what} ${name.toLocaleLowerCase('pt-BR')}`
      if (names.includes(key)) throw new Error(`Já existe ${what} com o nome ${name}.`)
      names.push(key)
    }
    const screens = byName(
      items<ProjectScreen>('tela', (source, id) => {
        const elements = array(object({ id: string, nome: string, tipo: string, achar: array(string) }))(source['elementos'], 'elementos')
        const screen = siteScreen(
          {
            id,
            name: source['nome'],
            url: source['endereco'],
            elements: elements.map((item) => ({
              id: item.id,
              name: item.nome,
              kind: item.tipo,
              selectors: item.achar,
              status: null,
              checkedAt: null,
            })),
          },
          'tela',
        )
        unique(screen.name, 'uma tela')
        return { ...screen, ...manual(source) }
      }),
    )
    const elements = new Map(screens.flatMap((screen) => screen.elements.map((element) => [element.id, element] as const)))
    const targets = (steps: unknown): unknown[] =>
      array(record)(steps, 'passos').map((step) => {
        if (!step['target']) return step
        const target = record(step['target'], 'alvo')
        if (target['element'] === undefined) return step
        const element = elements.get(string(target['element'], 'elemento'))
        if (!element) throw new Error('Um passo usa um elemento que não está em nenhuma tela do projeto.')
        return { ...step, target: { label: element.name, selectors: element.selectors, element: element.id } }
      })
    const methods = byName(
      items<ProjectMethod>('fluxo', (source, id) => {
        const read = method({ name: source['nome'], params: source['parametros'], steps: targets(source['passos']) }, 'fluxo')
        unique(read.name, 'um fluxo')
        return { ...read, uid: id, ...manual(source) }
      }),
    )
    const flows = new Map(methods.map(({ uid, name }) => [uid, name]))
    const calls = (steps: unknown[]) =>
      steps.map((step) => {
        const source = record(step, 'passo')
        if (source['action'] !== 'usar') return source
        const name = flows.get(string(source['fluxo'], 'fluxo'))
        if (name === undefined) throw new Error('Um passo usa um fluxo que não está no projeto.')
        return { action: 'usar', method: name, values: source['values'] }
      })
    const tests = items<ProjectTest>('teste', (source, id) => {
      const columns = source['colunas'] === undefined ? null : array(string)(source['colunas'], 'colunas')
      const table = columns && this.table(tableFile(string(source['arquivo'], 'arquivo')), columns)
      const read = testCase(methods)(
        {
          feature: source['funcionalidade'],
          name: source['nome'],
          folder: source['pasta'],
          tags: source['etiquetas'],
          covers: source['regras'],
          session: source['sessao'],
          viewport: source['janela'],
          createdAt: source['criadoEm'],
          steps: calls(targets(source['passos'])),
          examples: null,
        },
        'teste',
      )
      const copyOf = optional(string)(source['copiaDe'], 'copiaDe')
      return { ...read, ...(copyOf ? { copyOf } : {}), examples: table && checkExamples(table, read.steps), uid: id, ...manual(source) }
    }).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.uid < b.uid ? -1 : 1))
    const suites = attempt(DIRS.suite, () =>
      checkSuites(
        byName(
          items('suite', (source, id) => ({
            id,
            name: string(source['nome'], 'nome'),
            goal: oneOf(SUITE_GOALS)(source['objetivo'], 'objetivo'),
            tags: array(string)(source['etiquetas'], 'etiquetas'),
          })),
        ),
      ),
    )
    const data = attempt('data/dados.json', () => this.data(this.listOf('data/dados.json'), ''))
    const environments = attempt('data/ambientes.json', () =>
      checkEnvironments(
        array(object({ nome: string, site: string, api: string, dados: array(record), cor: knownColor, esperaPasso: knownWait, esperaPagina: knownPageWait }))(
          this.listOf('data/ambientes.json'),
          'ambientes',
        ).map((item) => ({ name: item.nome, site: item.site, api: item.api, data: this.data(item.dados, item.nome), color: item.cor, stepWait: item.esperaPasso, pageWait: item.esperaPagina })),
      ),
    )
    const options = attempt(OPTIONS_FILE, () => (this.text(OPTIONS_FILE) === null ? {} : readOptions(this.json(OPTIONS_FILE))))
    if (options === null) broken.add(OPTIONS_FILE)
    if (suites === null) broken.add(DIRS.suite)
    if (data === null) broken.add('data/dados.json')
    if (environments === null) broken.add('data/ambientes.json')

    const login = attempt(ROOT_FILE, () =>
      nullable((value) => {
        const read = object({ fluxo: string, valores: map })(value, 'entrada')
        const name = flows.get(read.fluxo)
        if (name === undefined) throw new Error('O fluxo de entrada não está no projeto.')
        return { method: name, values: read.valores }
      })(root['entrada'] ?? null, 'entrada'),
    )
    const content: ProjectContent = withOptions({
      id: string(root['id'], 'id'),
      name: string(root['nome'], 'nome'),
      tests,
      screens,
      methods,
      suites: suites ?? [],
      environments: environments ?? [],
      data: data ?? [],
      login,
    }, options ?? {})

    const edited: EditedFile[] = []
    const inspect = (kind: ItemKind, id: string, name: string) => {
      for (const file of outputs(kind, places.get(id)!)) {
        const text = attempt(file, () => this.text(file))
        if (text && signatureOf(text) !== 'certa') edited.push({ kind, id, name, file })
      }
    }
    for (const { id, name, manual } of screens) if (!manual) inspect('tela', id, name)
    for (const { uid, name, manual } of methods) if (!manual) inspect('fluxo', uid, name)
    for (const { uid, name, manual } of tests) if (!manual) inspect('teste', uid, name)
    return { state: { content, damaged, edited }, places, broken }
  }

  private listOf(file: string): unknown[] {
    const text = this.text(file)
    if (text === null) return []
    let list: unknown
    try {
      list = JSON.parse(text)
    } catch {
      throw new Error('O arquivo não é um JSON válido.')
    }
    if (!Array.isArray(list)) throw new Error('O conteúdo deveria ser uma lista.')
    return list
  }

  private table(file: string, columns: string[]): { columns: string[]; rows: string[][] } {
    return { columns, rows: array(map)(this.listOf(file), file).map((row) => columns.map((column) => row[column] ?? '')) }
  }

  private data(list: unknown[], environment: string): Datum[] {
    const seen = new Set<string>()
    return array(object({ nome: string, valor: optional(string), segredo: optional(boolean) }))(list, 'dados').map(
      ({ nome, valor, segredo }) => {
        if (seen.has(nome)) throw new Error(`O dado ${nome} aparece duas vezes.`)
        seen.add(nome)
        return {
          name: nome,
          value: segredo ? secretOf(this.options.secrets, environment, nome) : (valor ?? ''),
          secret: segredo === true,
        }
      },
    )
  }

  // ---- Gravação ----

  private save(next: ProjectContent, { state, places, broken }: Parsed, force = new Set<string>()): void {
    const content = protect(linkToScreens(withOptions(next, {}), randomUUID))
    const files = this.assign(content, places, broken)
    const wanted = new Map<string, string>()
    /** Arquivos que têm um dono e a assinatura dele. */
    const generated: { kind: ItemKind; id: string; name: string; file: string; text: string; changed: boolean }[] = []
    const old = this.structured(state.content, { tests: places, screens: places, methods: places })
    const structured = this.structured(content, files)
    for (const [file, text] of structured) {
      if (broken.has(file) || (broken.has(DIRS.suite) && file.startsWith(DIRS.suite))) {
        if (old.get(file) === text) continue
        // Continuar perderia a mudança sem aviso.
        const reason = state.damaged.find((item) => item.file === file || item.file.startsWith(DIRS.suite))?.message
        throw new Error(`Nada foi salvo: ${broken.has(file) ? file : DIRS.suite} está danificado. Corrija o arquivo e tente de novo.${reason ? ` Motivo: ${reason}` : ''}`)
      }
      if (old.get(file) !== text || this.text(file) === null) wanted.set(file, text)
    }

    const add = (kind: ItemKind, id: string, name: string, changed: boolean, texts: Record<string, string>) => {
      for (const [file, text] of Object.entries(texts)) generated.push({ kind, id, name, file, text: sign(file, text), changed })
    }
    const changed = (kind: ItemKind, id: string) => old.get(`${DIRS[kind]}/${id}.json`) !== structured.get(`${DIRS[kind]}/${id}.json`)
    for (const screen of content.screens) {
      const place = files.screens.get(screen.id)!
      if (!screen.manual)
        add('tela', screen.id, screen.name, changed('tela', screen.id), { [`pages/${place}.ts`]: screenCode(screen, place) })
    }
    for (const item of content.methods) {
      if (!item.manual && !item.steps.some(isAppStep))
        add('fluxo', item.uid, item.name, changed('fluxo', item.uid), {
          [`flows/${files.methods.get(item.uid)!}.ts`]: flowCode(item, content, files),
        })
    }
    // Sem conseguir ler as opções, cada arquivo continua no idioma em que está.
    const language = (file: string): Keywords =>
      broken.has(OPTIONS_FILE) ? (/^# language: en$/m.test(this.text(file) ?? '') ? 'en' : 'pt') : (content.testStyle?.keywords ?? 'pt')
    for (const test of content.tests) {
      if (test.manual) continue
      const place = files.tests.get(test.uid)!
      add('teste', test.uid, test.name, changed('teste', test.uid) || old.get(tableFile(place)) !== structured.get(tableFile(place)), {
        [`features/${place}.feature`]: toGherkin(test, language(`features/${place}.feature`)),
        ...(isAppTest(test, content.methods) ? {} : { [`tests/${place}.spec.ts`]: testCode(test, content, files, place) }),
      })
    }
    const blocked: EditedFile[] = []
    for (const { kind, id, name, file, text, changed } of generated) {
      const current = this.text(file)
      if (current === text) continue
      const free = current === null || signatureOf(current) === 'certa' || force.has(file)
      if (free) wanted.set(file, text)
      else if (changed) blocked.push({ kind, id, name, file })
    }
    // Renomear ou excluir também tiraria do lugar o arquivo que a pessoa mudou.
    const manual = new Set([
      ...content.tests.filter((item) => item.manual).map(({ uid }) => uid),
      ...content.screens.filter((item) => item.manual).map(({ id }) => id),
      ...content.methods.filter((item) => item.manual).map(({ uid }) => uid),
    ])
    for (const item of state.edited)
      if (!manual.has(item.id) && changed(item.kind, item.id) && !blocked.some(({ file }) => file === item.file)) blocked.push(item)
    if (blocked.length && !force.size) throw new EditedByHand(blocked)

    // Os arquivos comuns só mudam quando ninguém mexeu neles.
    const login = loginCode(content, files)
    const audits = accessibilityCore(content)
    const packages = Object.keys(audits).length ? this.text('package.json') : null
    const added = packages && withAccessibility(packages)
    if (added) wanted.set('package.json', added)
    const common = {
      ...Object.fromEntries(Object.entries({ ...COMMON, ...audits, ...securityCore(content), ...tagsCore(content) }).map(([file, text]) => [file, sign(file, text)])),
      [ENV_FILE]: sign(ENV_FILE, envExample(content)),
      ...(login ? { [LOGIN_FILE]: sign(LOGIN_FILE, login) } : {}),
    }
    for (const [file, text] of Object.entries(common)) {
      const current = this.text(file)
      if (current !== text && (current === null || signatureOf(current) === 'certa')) wanted.set(file, text)
    }

    const kept = new Set([...structured.keys(), ...generated.map(({ file }) => file), ...this.manualFiles(content, files)])
    const gone = new Set<string>()
    for (const file of [...old.keys(), ...this.filesOf(state.content, places)]) if (!kept.has(file) && file !== ROOT_FILE) gone.add(file)
    // Só sai o que ninguém mudou.
    for (const file of [LOGIN_FILE, ACCESSIBILITY_CORE, SECURITY_CORE, TAGS_CORE]) if (!(file in common) && signatureOf(this.text(file) ?? '') === 'certa') gone.add(file)
    const edited = [...gone].filter(
      (file) => /\.(ts|feature)$/.test(file) && signatureOf(this.text(file) ?? '') !== 'certa' && this.text(file) !== null,
    )
    if (edited.length) this.keepCopy(edited)

    // O cofre vem antes: se ele falhar, o projeto não perde a senha que estava no passo.
    this.saveSecrets(content.environments, content.data)
    this.write(new Map<string, string | null>([...wanted, ...[...gone].map((file) => [file, null] as const)]))
  }

  private saveSecrets(environments: Environment[], data: Datum[]): void {
    const { secrets } = this.options
    const put = (environment: string, list: Datum[]) => {
      for (const { name, value, secret } of list)
        if (secret && secrets.get(secretKey(environment, name)) !== value) secrets.set(secretKey(environment, name), value)
    }
    const lists = [{ name: '', data }, ...environments]
    for (const { name, data: own = [] } of lists) put(name, own)
    // A chave de antes sai depois de copiada, para uma senha apagada não voltar. Fica se hoje for de outro dado.
    const names = lists.flatMap(({ name: place, data: own = [] }) => own.filter(({ secret }) => secret).map(({ name }) => [place, name] as const))
    const current = new Set(names.map(([place, name]) => secretKey(place, name)))
    for (const [place, name] of names) {
      const old = oldSecretKey(place, name)
      if (!current.has(old) && secrets.get(old)) secrets.set(old, '')
    }
  }

  private filesOf(content: ProjectContent, places: Map<string, string>): string[] {
    return [
      ...content.screens.flatMap(({ id }) => outputs('tela', places.get(id)!)),
      ...content.methods.flatMap(({ uid }) => outputs('fluxo', places.get(uid)!)),
      ...content.tests.flatMap(({ uid }) => outputs('teste', places.get(uid)!)),
    ]
  }

  private manualFiles(content: ProjectContent, files: Files & { tests: Map<string, string> }): string[] {
    return [
      ...content.screens.flatMap(({ id, manual }) => (manual ? outputs('tela', files.screens.get(id)!) : [])),
      ...content.methods.flatMap(({ uid, manual }) => (manual ? outputs('fluxo', files.methods.get(uid)!) : [])),
      ...content.tests.flatMap(({ uid, manual }) => (manual ? outputs('teste', files.tests.get(uid)!) : [])),
    ]
  }

  /** Dá a cada item um nome de arquivo legível. O que já tem um só muda quando o nome dele muda. */
  private assign(content: ProjectContent, places: Map<string, string>, broken: Set<string>): Files & { tests: Map<string, string> } {
    const give = (kind: ItemKind, items: { id: string; wish: string; manual?: boolean }[], reserved: string[]) => {
      const taken = new Set(reserved)
      const out = new Map<string, string>()
      const keeps = (current: string | undefined, { wish, manual }: { wish: string; manual?: boolean }) =>
        current !== undefined && !taken.has(current) && (manual || current === wish || new RegExp(`^${wish}-[0-9a-z]{4}$`).test(current))
      const waiting = items.filter((item) => {
        const current = places.get(item.id)
        if (!keeps(current, item)) return true
        taken.add(current!)
        out.set(item.id, current!)
        return false
      })
      for (const { id, wish } of waiting) {
        const free = (place: string) =>
          !taken.has(place) &&
          outputs(kind, place).every((file) => signatureOf(this.text(file) ?? '') !== 'nenhuma' || this.text(file) === null)
        const code = id.replace(/[^0-9a-z]/gi, '').toLowerCase()
        const place = [
          wish,
          ...Array.from({ length: Math.max(1, code.length - 3) }, (_, at) => `${wish}-${code.slice(at, at + 4).padEnd(4, '0')}`),
        ].find(free)
        if (!place) throw new Error(`Não há um nome de arquivo livre para ${wish}.`)
        taken.add(place)
        out.set(id, place)
      }
      return out
    }
    // Um item que não pôde ser lido continua dono do nome dele.
    const lost = (kind: ItemKind) =>
      this.list(kind).flatMap(({ file, id }) => {
        if (!broken.has(id)) return []
        try {
          const place = this.json(file)['arquivo']
          return typeof place === 'string' ? [place] : []
        } catch {
          return []
        }
      })
    return {
      screens: give(
        'tela',
        content.screens.map(({ id, name, manual }) => ({ id, wish: fileName(name, 'tela'), ...(manual ? { manual } : {}) })),
        ['navegador', ...lost('tela')],
      ),
      methods: give(
        'fluxo',
        content.methods.map(({ uid, name, manual }) => ({ id: uid, wish: fileName(name, 'fluxo'), ...(manual ? { manual } : {}) })),
        lost('fluxo'),
      ),
      tests: give(
        'teste',
        content.tests.map(({ uid, name, feature, manual }) => ({
          id: uid,
          wish: `${fileName(feature, 'funcionalidade')}/${fileName(name, 'teste')}`,
          ...(manual ? { manual } : {}),
        })),
        lost('teste'),
      ),
    }
  }

  /** O conteúdo de onde o aplicativo lê, sempre com os campos na mesma ordem. */
  private structured(
    content: ProjectContent,
    files: { screens: Map<string, string>; methods: Map<string, string>; tests: Map<string, string> },
  ): Map<string, string> {
    const out = new Map<string, string>()
    const flows = new Map(content.methods.map(({ name, uid }) => [name, uid]))
    const known = new Set(content.screens.flatMap(({ elements }) => elements.map(({ id }) => id)))
    const steps = (list: Step[]) =>
      list.map((step) => {
        if (step.action === 'usar') {
          const uid = flows.get(step.method)
          if (!uid) throw new Error(`O fluxo ${step.method} não existe mais.`)
          return { action: step.action, fluxo: uid, values: step.values }
        }
        const ordered = Object.fromEntries(Object.entries(step).filter(([, value]) => value !== undefined))
        if (!('target' in step)) return ordered
        const { label, selectors, element } = step.target
        return { ...ordered, target: element !== undefined && known.has(element) ? { element } : { label, selectors } }
      })
    const code = ({ manual }: { manual?: boolean }) => (manual ? { codigo: 'manual' } : {})
    const login =
      content.login && flows.has(content.login.method) ? { fluxo: flows.get(content.login.method)!, valores: content.login.values } : null
    out.set(ROOT_FILE, json({ formato: FORMAT, id: content.id, nome: content.name, entrada: login }))
    const options = optionsJson(content)
    if (options) out.set(OPTIONS_FILE, json(options))
    for (const screen of content.screens) {
      out.set(
        `${DIRS.tela}/${screen.id}.json`,
        json({
          id: screen.id,
          arquivo: files.screens.get(screen.id),
          nome: screen.name,
          endereco: screen.url,
          ...code(screen),
          elementos: screen.elements.map(({ id, name, kind, selectors }) => ({ id, nome: name, tipo: kind, achar: selectors })),
        }),
      )
    }
    for (const item of content.methods) {
      out.set(
        `${DIRS.fluxo}/${item.uid}.json`,
        json({
          id: item.uid,
          arquivo: files.methods.get(item.uid),
          nome: item.name,
          ...code(item),
          parametros: item.params,
          passos: steps(item.steps),
        }),
      )
    }
    for (const test of content.tests) {
      const place = files.tests.get(test.uid)!
      out.set(`${DIRS.teste}/${test.uid}.json`, json(this.testJson(test, place, steps(test.steps), code(test))))
      if (test.examples)
        out.set(
          tableFile(place),
          json(
            test.examples.rows.map((row) => Object.fromEntries(test.examples!.columns.map((column, index) => [column, row[index] ?? '']))),
          ),
        )
    }
    for (const { id, name, goal, tags } of content.suites)
      out.set(`${DIRS.suite}/${id}.json`, json({ id, nome: name, objetivo: goal, etiquetas: tags }))
    const data = (list: Datum[]) =>
      list.map(({ name, value, secret }) => (secret ? { nome: name, segredo: true } : { nome: name, valor: value }))
    out.set('data/dados.json', json(data(content.data)))
    out.set(
      'data/ambientes.json',
      json(content.environments.map(({ name, site, api, data: own = [], color, stepWait, pageWait }) => ({
          nome: name,
          site,
          api,
          // Só o que foi escolhido, para o arquivo de quem não usa estas opções continuar igual.
          ...(color && { cor: color }),
          ...(stepWait && { esperaPasso: stepWait }),
          ...(pageWait && { esperaPagina: pageWait }),
          dados: data(own),
        }))),
    )
    return out
  }

  private testJson(test: ProjectTest, place: string, steps: unknown[], code: object): Record<string, unknown> {
    const {
      feature,
      name,
      folder,
      tags,
      covers,
      session,
      viewport: size,
      createdAt,
      examples,
    }: Omit<TestCase, 'id' | 'lastRun' | 'steps'> = test
    return {
      id: test.uid,
      arquivo: place,
      funcionalidade: feature,
      nome: name,
      pasta: folder ?? '',
      etiquetas: tags ?? [],
      regras: (covers ?? []).map(({ doc, rule }) => ({ doc, rule })),
      sessao: session ?? '',
      janela: size && { width: size.width, height: size.height },
      criadoEm: createdAt,
      ...(test.copyOf ? { copiaDe: test.copyOf } : {}),
      ...code,
      ...(examples ? { colunas: examples.columns } : {}),
      passos: steps,
    }
  }

  /** Grava tudo ou nada: os textos novos ficam prontos ao lado antes de qualquer troca. */
  private write(changes: Map<string, string | null>): void {
    const ready: { file: string; path: string; next: string | null; before: Buffer | null }[] = []
    const temporary = `.${randomUUID().slice(0, 8)}.novo`
    const undo: (() => void)[] = []
    const pending = this.path(PENDING_FILE)
    // O que mudar agora é lido de novo, e uma pasta nova passa pela conferência.
    for (const file of changes.keys()) this.texts?.delete(file)
    this.realDirs?.clear()
    try {
      for (const [file, text] of changes) {
        const path = this.path(file)
        const before = existsSync(path) ? readFileSync(path) : null
        if (text !== null) {
          mkdirSync(dirname(path), { recursive: true })
          writeFileSync(path + temporary, text)
        }
        ready.push({ file, path, next: text === null ? null : path + temporary, before })
      }
      // A partir daqui, uma interrupção é completada na próxima vez que o projeto abrir.
      mkdirSync(dirname(pending), { recursive: true })
      const names = (gone: boolean) => ready.filter(({ next }) => (next === null) === gone).map(({ file }) => file)
      writeFileSync(pending + temporary, json({ marca: temporary, trocar: names(false), apagar: names(true) }))
      renameSync(pending + temporary, pending)
      for (const { path, next, before } of ready) {
        undo.push(() => (before === null ? rmSync(path, { force: true }) : writeFileSync(path, before)))
        if (next === null) rmSync(path, { force: true })
        else renameSync(next, path)
      }
      rmSync(pending, { force: true })
    } catch (error) {
      for (const back of undo.reverse()) {
        try {
          back()
        } catch {
          // Segue desfazendo o resto.
        }
      }
      for (const { next } of ready) if (next) rmSync(next, { force: true })
      for (const file of [pending, pending + temporary]) rmSync(file, { force: true })
      for (const file of changes.keys()) rmSync(this.path(file) + temporary, { force: true })
      throw new Error(`O projeto não pôde ser gravado, e nada mudou na pasta. ${error instanceof Error ? error.message : ''}`.trim())
    }
    for (const { file, next } of ready) if (next === null) this.dropEmpty(dirname(file))
  }

  /** Uma funcionalidade sem testes não deixa a pasta vazia para trás. */
  private dropEmpty(dir: string): void {
    if (!dir.includes('/') || dir.startsWith(HOME)) return
    const path = this.path(dir)
    if (existsSync(path) && readdirSync(path).length === 0) rmdirSync(path)
  }
}
