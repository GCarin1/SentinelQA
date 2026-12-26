import { BugCollection } from './bug-collection'
import { ManualTests } from './manual'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { allImages, itemName, joinBugs, nextGroup, ownName, takeItem } from '../shared/bug-merge'
import { missingSections, type BugSection } from '../shared/bug-template'
import { setMaskFields } from '../shared/mask-fields'
import type { SpendSource } from '../shared/spending'
import type { Cover } from '../shared/coverage'
import type { Doubt, DoubtText } from '../shared/doubts'
import type { KnowledgeDoc } from '../shared/knowledge'
import { replaceFile } from './files'
import { Lessons } from './lessons'
import type { Method } from '../shared/methods'
import type { SiteScreen } from '../shared/screens'
import type { TestSession } from '../shared/session'
import { HISTORY_SIZE, type PastRun } from '../shared/history'
import type { Step, TestCase, TestRun } from '../shared/steps'
import { FAILURE_IMAGE, FIRST_FAILURE_IMAGE } from '../shared/test-bug'
import { markedPng } from './png'
import { OpenProject } from './project'
import type { ProjectFolder } from './project-files'
import type { Amount } from '../shared/storage'
import type { BugLink, LinkState } from '../shared/trackers'
import { DEFAULT_SETTINGS, type Bug, type BugChange, type BugImage, type BugItem, BugStatus, type CollectionMode, type BugText, type Draft, type Evidence, type Run, type Settings } from '../shared/types'
import type { ScreenChange } from '../shared/visual'

interface BugRow {
  id: number
  title: string
  description: string
  severity: Bug['severity']
  evidence: string
  images: string
  links: string
  status: Bug['status']
  origin: string
  unseen: number
  missing: string
  items: string
  created_at: string
}

interface TestRow {
  id: number
  feature: string
  name: string
  steps: string
  examples: string
  tags: string
  covers: string
  folder: string
  session: string
  viewport: string
  last_run: string
  created_at: string
}

/** Tela que não bateu com a aprovada, ou que ainda não tem uma. */
export interface PendingScreen {
  key: string
  label: string
  current: Buffer
  difference: Buffer | null
}

export class Store {
  private db: DatabaseSync
  /** Avisa quando muda a quantidade de bugs ainda não vistos. */
  onUnseen: (count: number) => void = () => {}

  /** Anotações do agente, em arquivos que a pessoa pode editar. */
  readonly lessons: Lessons
  /** Roteiros, execuções manuais e sessões exploratórias, só deste computador. */
  readonly manual: ManualTests
  /** Relatos que esperam virar bugs. */
  readonly collection: BugCollection

  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true })
    this.lessons = new Lessons(join(dir, 'aprendizados'))
    this.db = new DatabaseSync(join(dir, 'sentinelqa.db'))
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS bugs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        severity TEXT NOT NULL,
        evidence TEXT NOT NULL,
        images TEXT NOT NULL,
        links TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        feature TEXT NOT NULL,
        name TEXT NOT NULL,
        steps TEXT NOT NULL,
        examples TEXT NOT NULL DEFAULT 'null',
        tags TEXT NOT NULL DEFAULT '[]',
        covers TEXT NOT NULL DEFAULT '[]',
        folder TEXT NOT NULL DEFAULT '',
        session TEXT NOT NULL DEFAULT '',
        viewport TEXT NOT NULL,
        last_run TEXT NOT NULL DEFAULT 'null',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS knowledge (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        content TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS methods (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        params TEXT NOT NULL,
        steps TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS site_screens (
        position INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        elements TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS element_checks (id TEXT PRIMARY KEY, status TEXT NOT NULL, checked_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS step_results (test INTEGER NOT NULL, steps TEXT NOT NULL, last_run TEXT NOT NULL, PRIMARY KEY (test, steps));
      CREATE TABLE IF NOT EXISTS doubts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        document TEXT NOT NULL,
        expected TEXT NOT NULL,
        actual TEXT NOT NULL,
        page_url TEXT NOT NULL,
        answer TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        started_at TEXT NOT NULL,
        data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS runs_by_test ON runs (json_extract(data, '$.testId'), id);
      CREATE INDEX IF NOT EXISTS runs_by_start ON runs (started_at);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `)
    // Cada resposta da IA entra aqui na hora: fechar o aplicativo ou virar o mês não perde o gasto.
    if (!this.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'spending'").get())
      this.db.exec(`
        CREATE TABLE spending (at TEXT NOT NULL, work TEXT NOT NULL, connector TEXT NOT NULL, cost REAL);
        INSERT INTO spending SELECT started_at, 'antes-' || id, json_extract(data, '$.connector'), json_extract(data, '$.costUsd')
          FROM runs WHERE json_extract(data, '$.connector') IS NOT NULL;
      `)
    // Banco criado antes da exportação para Jira e Businessmap.
    if (!this.db.prepare("SELECT 1 FROM pragma_table_info('bugs') WHERE name = 'links'").get()) {
      this.db.exec("ALTER TABLE bugs ADD COLUMN links TEXT NOT NULL DEFAULT '[]'")
    }
    // Banco criado antes do status do bug: o que já estava salvo continua aberto.
    if (!this.db.prepare("SELECT 1 FROM pragma_table_info('bugs') WHERE name = 'status'").get()) {
      this.db.exec("ALTER TABLE bugs ADD COLUMN status TEXT NOT NULL DEFAULT 'aberto'")
    }
    // Banco criado antes dos grupos e do aviso de bugs novos: o que já estava salvo conta como visto.
    if (!this.db.prepare("SELECT 1 FROM pragma_table_info('bugs') WHERE name = 'origin'").get()) {
      this.db.exec("ALTER TABLE bugs ADD COLUMN origin TEXT NOT NULL DEFAULT 'null'")
      this.db.exec('ALTER TABLE bugs ADD COLUMN unseen INTEGER NOT NULL DEFAULT 0')
    }
    // Banco criado antes das tabelas de exemplos.
    if (!this.db.prepare("SELECT 1 FROM pragma_table_info('tests') WHERE name = 'examples'").get()) {
      this.db.exec("ALTER TABLE tests ADD COLUMN examples TEXT NOT NULL DEFAULT 'null'")
    }
    // Banco criado antes das etiquetas e da matriz de cobertura.
    for (const column of ['tags', 'covers']) {
      if (!this.db.prepare("SELECT 1 FROM pragma_table_info('tests') WHERE name = ?").get(column)) {
        this.db.exec(`ALTER TABLE tests ADD COLUMN ${column} TEXT NOT NULL DEFAULT '[]'`)
      }
    }
    // Banco criado antes das pastas e da sessão por teste.
    const added = [['tests', 'folder', "TEXT NOT NULL DEFAULT ''"], ['tests', 'session', "TEXT NOT NULL DEFAULT ''"],
      // Banco criado antes dos projetos em pasta. Vazio é um teste só deste computador.
      ['tests', 'scope', "TEXT NOT NULL DEFAULT ''"], ['tests', 'uid', "TEXT NOT NULL DEFAULT ''"],
      // Banco criado antes do modelo do relato: um bug antigo não ganha o aviso de seção vazia.
      ['bugs', 'missing', "TEXT NOT NULL DEFAULT '[]'"],
      // Banco criado antes da junção: um bug antigo é um relato só.
      ['bugs', 'items', "TEXT NOT NULL DEFAULT '[]'"]]
    for (const [table, column, type] of added) {
      if (!this.db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name = ?').get(table!, column!)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
    }
    this.manual = new ManualTests(this.db, dir)
    this.collection = new BugCollection(this.db, dir)
    setMaskFields(this.settings().maskFields)
  }

  get isOpen(): boolean {
    return this.db.isOpen
  }

  close(): void {
    this.project?.stop()
    this.db.close()
  }

  // ---- Projeto em pasta ----

  /** Com um projeto aberto, testes, telas, fluxos, suítes, ambientes e dados vêm da pasta dele. */
  project: OpenProject | null = null

  openProject(folder: ProjectFolder): OpenProject {
    const next = new OpenProject(this.db, folder)
    this.project?.stop()
    return (this.project = next)
  }

  closeProject(): void {
    this.project?.stop()
    this.project = null
  }

  /** Usa os testes deste computador, mesmo com um projeto aberto. */
  local<T>(work: () => T): T {
    const { project } = this
    this.project = null
    try {
      return work()
    } finally {
      this.project = project
    }
  }

  private inTransaction = false

  /** Grava tudo ou nada. */
  transaction(work: () => void): void {
    if (this.inTransaction) return work()
    this.db.exec('BEGIN')
    this.inTransaction = true
    try {
      if (this.project) this.project.commit(work)
      else work()
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      // A numeração dos testes volta junto com o banco.
      this.project?.adopt(this.project.state)
      throw error
    } finally {
      this.inTransaction = false
    }
  }

  settings(): Settings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    const saved = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value)])) as Partial<Settings>
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      models: { ...DEFAULT_SETTINGS.models, ...saved.models },
      endpoints: { ...DEFAULT_SETTINGS.endpoints, ...saved.endpoints },
      jira: { ...DEFAULT_SETTINGS.jira, ...saved.jira },
      businessmap: { ...DEFAULT_SETTINGS.businessmap, ...saved.businessmap },
      ...(this.project && { ...this.project.settings(), environment: this.projectEnvironment(rows) }),
    }
  }

  /** O ambiente escolhido é deste computador, um por projeto. */
  private projectEnvironment(rows: { key: string; value: string }[]): string {
    const { id, environments } = this.project!.content
    const saved = rows.find(({ key }) => key === `ambiente:${id}`)
    const name = saved ? (JSON.parse(saved.value) as string) : ''
    return environments.some((item) => item.name === name) ? name : ''
  }

  saveSettings(patch: Partial<Settings>): Settings {
    if (this.project) {
      const { environments, suites, data, testStyle, goals, environment, ...rest } = patch
      const own = { ...(environments && { environments }), ...(suites && { suites }), ...(data && { data }), ...(testStyle && { testStyle }), ...(goals && { goals }) }
      if (Object.keys(own).length) this.transaction(() => this.project!.change((content) => ({ ...content, ...own })))
      if (environment !== undefined) this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(`ambiente:${this.project.content.id}`, JSON.stringify(environment))
      patch = rest
    }
    const put = this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    for (const [key, value] of Object.entries(patch)) {
      if (key in DEFAULT_SETTINGS) put.run(key, JSON.stringify(value))
    }
    if (patch.maskFields) setMaskFields(patch.maskFields)
    return this.settings()
  }

  /** O instante identifica o bug ao importar um perfil, e agentes em paralelo podem criar dois no mesmo milissegundo. */
  private nextInstant(after = 0): string {
    const taken = this.db.prepare(`SELECT 1 FROM bugs WHERE created_at = ?1 OR instr(items, '"createdAt":"' || ?1 || '"')`)
    let time = Math.max(Date.now(), after + 1)
    while (taken.get(new Date(time).toISOString())) time++
    return new Date(time).toISOString()
  }

  addBug(
    draft: Pick<Draft, 'evidence' | 'images'>,
    text: BugText,
    { createdAt = this.nextInstant(), origin = null, unseen = true, missing = [], items = [] }: Partial<Pick<Bug, 'createdAt' | 'origin' | 'unseen' | 'missing'>> & { items?: ItemDraft[] } = {},
  ): Bug {
    const images = draft.images.map(({ name, label }) => ({ name, label }))
    const { lastInsertRowid } = this.db
      .prepare(
        'INSERT INTO bugs (title, description, severity, evidence, images, origin, unseen, missing, items, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        text.title,
        text.description,
        text.severity,
        JSON.stringify(draft.evidence),
        JSON.stringify(images),
        JSON.stringify(origin),
        Number(unseen),
        JSON.stringify(missing),
        JSON.stringify(items.map(withoutData)),
        createdAt,
      )
    const id = Number(lastInsertRowid)
    try {
      this.writeImages(id, [...draft.images, ...items.flatMap((item) => item.images)])
    } catch (error) {
      // Sem as evidências o bug ficaria incompleto sem aviso: desfaz e informa.
      this.deleteBugs([id])
      throw error
    }
    if (unseen) this.onUnseen(this.unseenBugs())
    return this.bug(id)
  }

  private writeImages(id: number, images: Draft['images']): void {
    mkdirSync(this.imageDir(id), { recursive: true })
    for (const { name, dataUrl } of images) writeFileSync(join(this.imageDir(id), name), Buffer.from(dataUrl.split(',')[1] ?? '', 'base64'))
  }

  removeImages(id: number, names: readonly string[]): void {
    for (const name of names) rmSync(join(this.imageDir(id), name), { force: true, maxRetries: 3 })
  }

  private toItem(group: number, { evidence, images }: Pick<Draft, 'evidence' | 'images'>, text: BugText, createdAt: string): ItemDraft {
    return { ...text, status: 'aberto', origin: null, evidence, links: [], createdAt, images: images.map((image) => ({ ...image, name: itemName(group, image.name) })) }
  }

  /** Reúne um relato novo em um bug que já existe. */
  addItem(id: number, draft: Pick<Draft, 'evidence' | 'images'>, text: BugText): Bug {
    const { items } = this.bug(id)
    const item = this.toItem(nextGroup(items), draft, text, this.nextInstant())
    try {
      this.writeImages(id, item.images)
      this.db.prepare('UPDATE bugs SET items = ? WHERE id = ?').run(JSON.stringify([...items, withoutData(item)]), id)
    } catch (error) {
      this.removeImages(id, item.images.map(({ name }) => name))
      throw error
    }
    return this.bug(id)
  }

  /** Itens de um perfil que ainda não estavam neste bug. Devolve as capturas gravadas, para quem importa poder desfazer. */
  importItems(id: number, fresh: readonly ItemDraft[], links: readonly BugLink[]): string[] {
    const bug = this.bug(id)
    const first = nextGroup(bug.items)
    const items = fresh.map((item, index) => ({ ...item, images: item.images.map((image) => ({ ...image, name: itemName(first + index, image.name) })) }))
    const names = items.flatMap((item) => item.images.map(({ name }) => name))
    try {
      this.writeImages(id, items.flatMap((item) => item.images))
      this.db.prepare('UPDATE bugs SET items = ?, links = ? WHERE id = ?').run(JSON.stringify([...bug.items, ...items.map(withoutData)]), JSON.stringify([...bug.links, ...links]), id)
    } catch (error) {
      this.removeImages(id, names)
      throw error
    }
    return names
  }

  /** Transforma a lista em bugs, todos ou nenhum. */
  saveCollection(mode: CollectionMode): Bug[] {
    const drafts = this.collection.list().map(({ id }) => this.collection.draft(id))
    const [first, ...rest] = drafts
    if (!first) throw new Error('A lista está vazia.')
    const saved: number[] = []
    try {
      this.transaction(() => {
        if (mode === 'separados') for (const draft of drafts) saved.push(this.addBug(draft, draft).id)
        else {
          const createdAt = this.nextInstant()
          const items = rest.map((draft, index) => this.toItem(index + 2, draft, textOf(draft), this.nextInstant(Date.parse(createdAt) + index)))
          saved.push(this.addBug(first, first, { createdAt, items }).id)
        }
        this.db.exec('DELETE FROM bug_collection')
      })
    } catch (error) {
      // As capturas não voltam atrás com o banco.
      for (const id of saved) rmSync(this.imageDir(id), { recursive: true, force: true })
      this.onUnseen(this.unseenBugs())
      throw error
    }
    this.collection.remove(drafts.map(({ id }) => id))
    return saved.map((id) => this.bug(id))
  }

  /** Reúne os outros bugs no principal. Eles só são apagados depois que o principal tem os dados e as capturas deles. */
  mergeBugs(main: number, others: readonly number[]): Bug {
    const ids = [...new Set(others)].filter((id) => id !== main)
    if (!ids.length) throw new Error('Escolha pelo menos dois bugs para juntar.')
    // Uma captura que já não estava no computador não impede a junção.
    const present = (bug: Bug): Bug => {
      const here = ({ name }: BugImage) => this.hasImage(bug.id, name)
      return { ...bug, images: bug.images.filter(here), items: bug.items.map((item) => ({ ...item, images: item.images.filter(here) })) }
    }
    const joined = ids.map((id) => present(this.bug(id)))
    const { items, links, copies } = joinBugs(this.bug(main), joined)
    try {
      mkdirSync(this.imageDir(main), { recursive: true })
      for (const { bug, name, to } of copies) copyFileSync(join(this.imageDir(bug), name), join(this.imageDir(main), to))
      this.transaction(() => {
        this.db.prepare('UPDATE bugs SET items = ?, links = ? WHERE id = ?').run(JSON.stringify(items), JSON.stringify(links), main)
        const remove = this.db.prepare('DELETE FROM bugs WHERE id = ?')
        for (const id of ids) remove.run(id)
        this.manual.moveBugs(joined, main)
      })
    } catch (error) {
      this.removeImages(main, copies.map(({ to }) => to))
      throw error
    }
    this.onUnseen(this.unseenBugs())
    this.dropImages(ids)
    return this.bug(main)
  }

  /** Devolve um item à condição de bug, com o texto, as capturas e os endereços dele. */
  splitBug(id: number, index: number): Bug {
    const { item, items, links, own } = takeItem(this.bug(id), index)
    // Como na junção, uma captura que já não estava no computador não prende o item.
    const images = item.images.filter(({ name }) => this.hasImage(id, name)).map(({ name, label }) => ({ name: ownName(name), label, dataUrl: `data:image/png;base64,${this.image(id, name).toString('base64')}` }))
    const taken = this.db.prepare('SELECT 1 FROM bugs WHERE created_at = ?').get(item.createdAt)
    let created = 0
    try {
      this.transaction(() => {
        created = this.addBug({ evidence: item.evidence, images }, item, { origin: item.origin, unseen: false, missing: item.missing ?? [], ...(!taken && { createdAt: item.createdAt }) }).id
        this.db.prepare('UPDATE bugs SET status = ?, links = ? WHERE id = ?').run(item.status, JSON.stringify(own), created)
        this.db.prepare('UPDATE bugs SET items = ?, links = ? WHERE id = ?').run(JSON.stringify(items), JSON.stringify(links), id)
        this.manual.moveItem(id, item.createdAt, created)
      })
    } catch (error) {
      if (created) rmSync(this.imageDir(created), { recursive: true, force: true })
      throw error
    }
    this.removeImages(id, item.images.map(({ name }) => name))
    return this.bug(created)
  }

  updateBug(id: number, text: BugText): Bug {
    this.db
      .prepare('UPDATE bugs SET title = ?, description = ?, severity = ?, missing = ? WHERE id = ?')
      .run(text.title, text.description, text.severity, JSON.stringify(missingSections(text.description, this.bug(id).missing ?? [])), id)
    return this.bug(id)
  }

  setBugStatus(id: number, status: BugStatus): Bug {
    this.db.prepare('UPDATE bugs SET status = ? WHERE id = ?').run(status, id)
    return this.bug(id)
  }

  addLink(id: number, link: BugLink): Bug {
    const links = [...this.bug(id).links, link]
    this.db.prepare('UPDATE bugs SET links = ? WHERE id = ?').run(JSON.stringify(links), id)
    return this.bug(id)
  }

  /** Guarda como estão os itens criados em outras ferramentas, pelo endereço. */
  setLinkStates(states: ReadonlyMap<string, LinkState>): void {
    for (const { id, links } of this.bugs()) {
      const next = links.map((link) => {
        const state = states.get(link.url)
        if (!state) return link
        // Quem mandou deixar como está só é avisado de novo quando algo muda lá.
        const same = link.state && link.state.name === state.name && link.state.done === state.done
        return same ? link : { ...link, state }
      })
      if (next.some((link, index) => link !== links[index])) this.db.prepare('UPDATE bugs SET links = ? WHERE id = ?').run(JSON.stringify(next), id)
    }
  }

  /** A pessoa viu que o item foi concluído lá e deixou estes bugs como estão. */
  keepOpen(ids: number[]): void {
    for (const id of ids) {
      const links = this.bug(id).links.map((link) => (link.state?.done ? { ...link, state: { ...link.state, kept: true } } : link))
      this.db.prepare('UPDATE bugs SET links = ? WHERE id = ?').run(JSON.stringify(links), id)
    }
  }

  /** Apaga só os bugs indicados e as capturas deles. */
  deleteBugs(ids: number[]): void {
    const remove = this.db.prepare('DELETE FROM bugs WHERE id = ?')
    // Dentro de uma importação já existe uma transação aberta.
    if (ids.length === 1) remove.run(ids[0]!)
    else this.transaction(() => ids.forEach((id) => remove.run(id)))
    this.onUnseen(this.unseenBugs())
    this.dropImages(ids)
  }

  private dropImages(ids: readonly number[]): void {
    const left = ids.filter((id) => {
      try {
        rmSync(this.imageDir(id), { recursive: true, force: true, maxRetries: 3 })
        return false
      } catch {
        return true
      }
    })
    if (left.length) throw new Error(`As capturas destes bugs não puderam ser apagadas do computador: ${left.join(', ')}. Feche os programas que usam a pasta ${this.imageDir(left[0]!)} e apague-a.`)
  }

  unseenBugs(): number {
    return (this.db.prepare('SELECT COUNT(*) AS total FROM bugs WHERE unseen = 1').get() as { total: number }).total
  }

  /** A pessoa abriu estes bugs ou os marcou como vistos. */
  seeBugs(ids: number[]): void {
    const before = this.unseenBugs()
    const see = this.db.prepare('UPDATE bugs SET unseen = 0 WHERE id = ?')
    this.transaction(() => ids.forEach((id) => see.run(id)))
    const left = this.unseenBugs()
    if (left !== before) this.onUnseen(left)
  }

  /** Muda o status ou a severidade só dos bugs indicados. */
  changeBugs(ids: number[], { status, severity }: BugChange): void {
    const change = this.db.prepare('UPDATE bugs SET status = coalesce(?, status), severity = coalesce(?, severity) WHERE id = ?')
    this.transaction(() => ids.forEach((id) => change.run(status ?? null, severity ?? null, id)))
  }

  bug(id: number): Bug {
    const row = this.db.prepare('SELECT * FROM bugs WHERE id = ?').get(id) as BugRow | undefined
    if (!row) throw new Error(`Bug ${id} não encontrado.`)
    return toBug(row)
  }

  bugs(): Bug[] {
    return (this.db.prepare('SELECT * FROM bugs ORDER BY id DESC').all() as unknown as BugRow[]).map(toBug)
  }

  hasImage(id: number, name: string): boolean {
    return existsSync(join(this.imageDir(id), name))
  }

  /** Troca a captura sem deixar cópia da anterior. Se a gravação falhar no meio, a anterior continua inteira. */
  replaceImage(id: number, name: string, dataUrl: string): Buffer {
    const data = markedPng(dataUrl, this.image(id, name))
    replaceFile(join(this.imageDir(id), name), data)
    return data
  }

  image(id: number, name: string): Buffer {
    if (!allImages(this.bug(id)).some((image) => image.name === name)) throw new Error('Imagem não encontrada.')
    if (!this.hasImage(id, name)) throw new Error('Uma captura deste bug não está mais no computador.')
    return readFileSync(join(this.imageDir(id), name))
  }

  // ---- Testes ----

  addTest(test: Pick<TestCase, 'feature' | 'name' | 'steps' | 'viewport' | 'examples' | 'tags' | 'covers' | 'folder' | 'session'> & { copyOf?: number }, lastRun: TestRun | null = null, createdAt = new Date().toISOString()): TestCase {
    if (this.project) {
      const { project } = this
      const uid = randomUUID()
      const { feature, name, steps, viewport, examples = null, tags = [], covers = [], folder = '', session = '' } = test
      const origin = test.copyOf === undefined ? null : project.uidOf(test.copyOf)
      let id = 0
      this.transaction(() => {
        id = project.reserve(uid, '', lastRun)
        project.change((content) => ({ ...content, tests: [...content.tests, { uid, feature, name, steps, viewport, examples, tags, covers, folder, session, createdAt, ...(origin && { copyOf: origin }) }] }))
      })
      return this.test(id)
    }
    const { lastInsertRowid } = this.db
      .prepare('INSERT INTO tests (feature, name, steps, examples, tags, covers, folder, session, viewport, last_run, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(
        test.feature,
        test.name,
        JSON.stringify(test.steps),
        JSON.stringify(test.examples ?? null),
        JSON.stringify(test.tags ?? []),
        JSON.stringify(test.covers ?? []),
        test.folder ?? '',
        test.session ?? '',
        JSON.stringify(test.viewport),
        JSON.stringify(lastRun),
        createdAt,
      )
    return this.test(Number(lastInsertRowid))
  }

  test(id: number): TestCase {
    if (this.project) {
      const test = this.project.tests().find((item) => item.id === id)
      if (!test) throw new Error(`Teste ${id} não encontrado.`)
      return test
    }
    const row = this.db.prepare('SELECT * FROM tests WHERE id = ?').get(id) as TestRow | undefined
    if (!row) throw new Error(`Teste ${id} não encontrado.`)
    return toTest(row)
  }

  tests(): TestCase[] {
    if (this.project) return this.project.tests()
    return (this.db.prepare("SELECT * FROM tests WHERE scope = '' ORDER BY id DESC").all() as unknown as TestRow[]).map(toTest)
  }

  /** Um resultado novo, ou a falta dele, troca também a captura e o vídeo da falha. O vídeo chega como caminho de um arquivo. `first` é o da primeira tentativa, quando o teste repetiu. */
  updateTest(id: number, patch: { feature?: string; name?: string; steps?: Step[]; examples?: TestCase['examples']; tags?: string[]; covers?: Cover[]; folder?: string; session?: TestSession; lastRun?: TestRun | null }, failure: Uint8Array | null = null, video: string | null = null, first: { image: Uint8Array | null; video: string | null } | null = null): TestCase {
    const next = { ...this.test(id), ...patch }
    const { lastRun, ...content } = patch
    if (this.project) {
      if (Object.keys(content).length) this.transaction(() => this.project!.editTest(this.project!.uidOf(id)!, (test) => ({ ...test, ...content })))
      if (lastRun !== undefined) this.project.setRun(id, lastRun)
    } else this.db
      .prepare('UPDATE tests SET feature = ?, name = ?, steps = ?, examples = ?, tags = ?, covers = ?, folder = ?, session = ?, last_run = ? WHERE id = ?')
      .run(next.feature, next.name, JSON.stringify(next.steps), JSON.stringify(next.examples ?? null), JSON.stringify(next.tags ?? []), JSON.stringify(next.covers ?? []), next.folder ?? '', next.session ?? '', JSON.stringify(next.lastRun), id)
    if (patch.lastRun !== undefined) {
      this.clearFailure(id)
      this.keepFailure(id, failure, video)
      if (first) this.keepFailure(id, first.image, first.video, true)
    }
    // No projeto, uma senha escrita no passo volta como o nome de um dado.
    return this.project ? this.test(id) : next
  }

  /** Guarda o que se sabe da última falha. A captura e o vídeo continuam. */
  noteFailure(id: number, startedAt: string, note: Pick<TestRun, 'explained' | 'cause'>): TestCase {
    const { lastRun } = this.test(id)
    if (!lastRun || lastRun.ok || lastRun.startedAt !== startedAt) throw new Error('O teste rodou de novo. Confira o resultado novo.')
    const run = { ...lastRun, ...note }
    if (this.project) this.project.setRun(id, run)
    else this.db.prepare('UPDATE tests SET last_run = ? WHERE id = ?').run(JSON.stringify(run), id)
    return this.test(id)
  }

  /** Troca os passos por outros que fazem o mesmo. O resultado, a captura e o vídeo continuam valendo. */
  rewriteSteps({ id, steps, lastRun: last }: Pick<TestCase, 'id' | 'steps' | 'lastRun'>): void {
    // Os problemas dizem o número do passo. Com outra quantidade de passos, apontariam para o errado.
    const { problems, checked, ...plain } = last ?? {}
    const lastRun = last && checked && steps.length !== this.test(id).steps.length ? (plain as typeof last) : last
    if (this.project) {
      this.transaction(() => this.project!.editTest(this.project!.uidOf(id)!, (test) => ({ ...test, steps })))
      return this.project.setRun(id, lastRun)
    }
    this.db.prepare('UPDATE tests SET steps = ?, last_run = ? WHERE id = ?').run(JSON.stringify(steps), JSON.stringify(lastRun), id)
  }

  deleteTest(id: number): void {
    this.deleteTests([id])
  }

  /** Saem todos ou nenhum. As imagens só depois, porque não voltariam. */
  deleteTests(ids: number[]): void {
    this.transaction(() => {
      if (this.project) {
        const gone = new Set(ids.map((id) => this.project!.uidOf(id)))
        this.project.change((content) => ({ ...content, tests: content.tests.filter(({ uid }) => !gone.has(uid)) }))
      }
      const remove = this.db.prepare('DELETE FROM tests WHERE id = ?')
      for (const id of ids) remove.run(id)
    })
    for (const id of ids) {
      this.clearFailure(id)
      rmSync(this.screenDir(id), { recursive: true, force: true })
    }
  }

  private keepFailure(id: number, image: Uint8Array | null, video: string | null, first = false): void {
    if (image || video) mkdirSync(join(this.dir, 'falhas'), { recursive: true })
    if (image) writeFileSync(this.failureFile(id, first), image)
    try {
      if (video) copyFileSync(video, this.videoFile(id, first))
    } catch {
      // Sem o vídeo, o resultado continua valendo. Metade de um arquivo não serve.
      rmSync(this.videoFile(id, first), { force: true })
    }
  }

  private clearFailure(id: number): void {
    for (const file of [...[false, true].flatMap((first) => [this.failureFile(id, first), this.videoFile(id, first)]), this.cleanedFile(id)]) rmSync(file, { force: true })
    for (const { key } of this.pendingScreens(id)) this.clearScreen(id, key)
  }

  // ---- Telas aprovadas ----
  // Cada tela tem a imagem aprovada e, quando a última execução não bateu, a atual, a diferença e o nome para mostrar.

  approvedScreen(id: number, key: string): Buffer | null {
    const file = this.screenFile(id, key, 'aprovada.png')
    return existsSync(file) ? readFileSync(file) : null
  }

  saveScreen(id: number, { key, label, current, difference }: PendingScreen): void {
    mkdirSync(this.screenDir(id), { recursive: true })
    writeFileSync(this.screenFile(id, key, 'atual.png'), current)
    if (difference) writeFileSync(this.screenFile(id, key, 'diferenca.png'), difference)
    writeFileSync(this.screenFile(id, key, 'nome.txt'), label)
  }

  screenChanges(id: number): ScreenChange[] {
    const image = (key: string, kind: string) => {
      const file = this.screenFile(id, key, kind)
      return existsSync(file) ? `data:image/png;base64,${readFileSync(file).toString('base64')}` : null
    }
    return this.pendingScreens(id).map(({ key, label }) => ({ key, label, approved: image(key, 'aprovada.png'), current: image(key, 'atual.png')!, difference: image(key, 'diferenca.png') }))
  }

  approveScreen(id: number, key: string): void {
    if (!this.pendingScreens(id).some((item) => item.key === key)) throw new Error('Esta tela não está mais à espera de aprovação. Execute o teste de novo.')
    renameSync(this.screenFile(id, key, 'atual.png'), this.screenFile(id, key, 'aprovada.png'))
    this.clearScreen(id, key)
  }

  private pendingScreens(id: number): { key: string; label: string }[] {
    if (!existsSync(this.screenDir(id))) return []
    return readdirSync(this.screenDir(id))
      .filter((name) => name.endsWith('.nome.txt'))
      .map((name) => ({ key: name.replace(/\.nome\.txt$/, ''), label: readFileSync(join(this.screenDir(id), name), 'utf8') }))
      .filter(({ key }) => existsSync(this.screenFile(id, key, 'atual.png')))
  }

  private clearScreen(id: number, key: string): void {
    for (const kind of ['atual.png', 'diferenca.png', 'nome.txt']) rmSync(this.screenFile(id, key, kind), { force: true })
  }

  private screenDir(id: number): string {
    return join(this.dir, 'telas', String(Number(id)))
  }

  private screenFile(id: number, key: string, kind: string): string {
    return join(this.screenDir(id), `${key}.${kind}`)
  }

  /** Tela no momento da última falha, em JPEG. Com `first`, a da primeira tentativa de uma execução que repetiu. */
  failureImage(id: number, first = false): Buffer | null {
    const file = this.failureFile(id, first)
    return existsSync(file) ? readFileSync(file) : null
  }

  /** A captura coberta em um relato também cobre a tela guardada no teste, quando ainda é a da mesma execução. */
  coverFailure({ test, capturedAt }: Evidence, name: string, paintOver: (jpeg: Buffer) => Uint8Array): void {
    if (!test || ![FAILURE_IMAGE, FIRST_FAILURE_IMAGE].includes(name)) return
    const file = this.failureFile(test.id, name === FIRST_FAILURE_IMAGE)
    if (!existsSync(file)) return
    const run = this.db.prepare('SELECT last_run FROM tests WHERE id = ?').get(test.id) as { last_run: string | null } | undefined
    if (run?.last_run && JSON.parse(run.last_run).startedAt === capturedAt) replaceFile(file, paintOver(readFileSync(file)))
  }

  /** Vídeo da última falha, em WebM. */
  failureVideo(id: number, first = false): Buffer<ArrayBuffer> | null {
    const file = this.videoFile(id, first)
    return existsSync(file) ? readFileSync(file) : null
  }

  hasFailureVideo(id: number, first = false): boolean {
    return existsSync(this.videoFile(id, first))
  }

  /** A tela da falha existia e saiu na limpeza. */
  failureCleaned(id: number): boolean {
    return existsSync(this.cleanedFile(id)) && !existsSync(this.failureFile(id))
  }

  markCleaned(id: number): void {
    // Um atalho com este nome levaria a escrita para outro lugar.
    rmSync(this.cleanedFile(id), { force: true })
    writeFileSync(this.cleanedFile(id), '')
  }

  private cleanedFile(id: number): string {
    return join(this.dir, 'falhas', `${Number(id)}.limpa`)
  }

  private failureFile(id: number, first = false): string {
    return join(this.dir, 'falhas', `${Number(id)}${first ? '-primeira' : ''}.jpg`)
  }

  private videoFile(id: number, first = false): string {
    return join(this.dir, 'falhas', `${Number(id)}${first ? '-primeira' : ''}.webm`)
  }

  // ---- Métodos ----

  methods(): Method[] {
    if (this.project) return this.project.methods()
    const rows = this.db.prepare('SELECT name, params, steps FROM methods ORDER BY id').all() as { name: string; params: string; steps: string }[]
    return rows.map(({ name, params, steps }) => ({ name, params: JSON.parse(params), steps: JSON.parse(steps) }))
  }

  addMethod({ name, params, steps }: Method): void {
    if (this.project) return this.transaction(() => this.project!.change((content) => ({ ...content, methods: [...content.methods, { uid: randomUUID(), name, params, steps }] })))
    this.db.prepare('INSERT INTO methods (name, params, steps) VALUES (?, ?, ?)').run(name, JSON.stringify(params), JSON.stringify(steps))
  }

  updateMethod(name: string, next: Method): void {
    if (this.project) {
      return this.transaction(() =>
        this.project!.change((content) => ({
          ...content,
          methods: content.methods.map((method) => (method.name === name ? { ...method, name: next.name, params: next.params, steps: next.steps } : method)),
          login: content.login?.method === name ? { ...content.login, method: next.name } : content.login,
        })),
      )
    }
    this.db.prepare('UPDATE methods SET name = ?, params = ?, steps = ? WHERE name = ?').run(next.name, JSON.stringify(next.params), JSON.stringify(next.steps), name)
  }

  deleteMethod(name: string): void {
    if (this.project) {
      return this.transaction(() =>
        this.project!.change((content) => ({ ...content, methods: content.methods.filter((method) => method.name !== name), login: content.login?.method === name ? null : content.login })),
      )
    }
    this.db.prepare('DELETE FROM methods WHERE name = ?').run(name)
  }

  // ---- Telas do sistema testado ----

  siteScreens(): SiteScreen[] {
    if (this.project) return this.project.screens()
    const rows = this.db.prepare('SELECT id, name, url, elements FROM site_screens ORDER BY position').all() as { id: string; name: string; url: string; elements: string }[]
    return rows.map(({ id, name, url, elements }) => ({ id, name, url, elements: JSON.parse(elements) }))
  }

  saveSiteScreen({ id, name, url, elements }: SiteScreen): void {
    if (this.project) {
      const screen = { id, name, url, elements }
      return this.transaction(() => {
        this.project!.saveChecks(screen)
        const clean = { ...screen, elements: elements.map((element) => ({ ...element, status: null, checkedAt: null })) }
        this.project!.change((content) => ({
          ...content,
          screens: content.screens.some((item) => item.id === id) ? content.screens.map((item) => (item.id === id ? { ...item, ...clean } : item)) : [...content.screens, clean],
        }))
      })
    }
    this.db
      .prepare('INSERT INTO site_screens (id, name, url, elements) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, url = excluded.url, elements = excluded.elements')
      .run(id, name, url, JSON.stringify(elements))
  }

  deleteSiteScreen(id: string): void {
    if (this.project) return this.transaction(() => this.project!.change((content) => ({ ...content, screens: content.screens.filter((screen) => screen.id !== id) })))
    this.db.prepare('DELETE FROM site_screens WHERE id = ?').run(id)
  }

  // ---- Dúvidas ----

  doubts(): Doubt[] {
    return this.db
      .prepare('SELECT id, title, document, expected, actual, page_url AS pageUrl, answer, created_at AS createdAt FROM doubts ORDER BY answer IS NOT NULL, id DESC')
      .all() as unknown as Doubt[]
  }

  addDoubt({ title, document, expected, actual }: DoubtText, pageUrl: string, answer: string | null = null, createdAt = new Date().toISOString()): void {
    this.db
      .prepare('INSERT INTO doubts (title, document, expected, actual, page_url, answer, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(title, document, expected, actual, pageUrl, answer, createdAt)
  }

  answerDoubt(id: number, answer: string | null): void {
    this.db.prepare('UPDATE doubts SET answer = ? WHERE id = ?').run(answer, id)
  }

  deleteDoubt(id: number): void {
    this.db.prepare('DELETE FROM doubts WHERE id = ?').run(id)
  }

  // ---- Conhecimento ----

  knowledge(): KnowledgeDoc[] {
    return this.db.prepare('SELECT id, title, content FROM knowledge ORDER BY title').all() as unknown as KnowledgeDoc[]
  }

  saveKnowledge(doc: { id: number | null; title: string; content: string }): void {
    if (doc.id === null) this.db.prepare('INSERT INTO knowledge (title, content) VALUES (?, ?)').run(doc.title, doc.content)
    else {
      const { id, title, content } = doc
      this.transaction(() => {
        const before = this.knowledge()
        const old = before.find((item) => item.id === id)?.title
        this.db.prepare('UPDATE knowledge SET title = ?, content = ? WHERE id = ?').run(title, content, id)
        // A ligação dos testes é pelo título. Outro documento com o título antigo continua dono dela.
        if (old === undefined || old === title || before.some((item) => item.id !== id && item.title === old)) return
        this.renameCovers(old, title)
        if (this.project) this.local(() => this.renameCovers(old, title))
      })
    }
  }

  private renameCovers(from: string, to: string): void {
    const renamed = new Map(
      this.tests().flatMap(({ id, covers = [] }) => (covers.some(({ doc }) => doc === from) ? [[id, covers.map((cover) => (cover.doc === from ? { ...cover, doc: to } : cover))] as const] : [])),
    )
    if (!renamed.size) return
    const { project } = this
    if (!project) {
      for (const [id, covers] of renamed) this.updateTest(id, { covers })
      return
    }
    const byUid = new Map([...renamed].map(([id, covers]) => [project.uidOf(id), covers]))
    project.change((content) => ({ ...content, tests: content.tests.map((test) => (byUid.has(test.uid) ? { ...test, covers: byUid.get(test.uid)! } : test)) }))
  }

  deleteKnowledge(id: number): void {
    this.db.prepare('DELETE FROM knowledge WHERE id = ?').run(id)
  }

  // ---- Histórico ----

  addRun(run: Omit<Run, 'id'>): void {
    this.db.prepare('INSERT INTO runs (started_at, data) VALUES (?, ?)').run(run.startedAt, JSON.stringify(run))
  }

  /** Anota uma resposta da IA. O custo null é desconhecido. */
  addSpending(work: string, connector: string, cost: number | null): void {
    this.db.prepare('INSERT INTO spending (at, work, connector, cost) VALUES (?, ?, ?, ?)').run(new Date().toISOString(), work, connector, cost)
  }

  /** Dólares que a IA custou desde uma data, só das respostas com custo conhecido. */
  spentSince(since: string): number {
    return (this.db.prepare('SELECT TOTAL(cost) AS spent FROM spending WHERE at >= ?').get(since) as { spent: number }).spent
  }

  /** Gasto de cada conexão desde uma data. `unpriced` conta as execuções com alguma resposta sem custo conhecido. */
  spendingSince(since: string): SpendSource[] {
    return this.db
      .prepare(
        `SELECT connector AS name, COUNT(DISTINCT work) AS runs, SUM(cost) AS costUsd, COUNT(DISTINCT CASE WHEN cost IS NULL THEN work END) AS unpriced
         FROM spending WHERE at >= ? GROUP BY connector ORDER BY costUsd IS NULL, costUsd DESC`,
      )
      .all(since)
      .map((row) => ({ ...row })) as unknown as SpendSource[]
  }

  runs(since: string): Run[] {
    const rows = this.db.prepare('SELECT id, data FROM runs WHERE started_at >= ? ORDER BY started_at DESC, id DESC').all(since)
    return (rows as { id: number; data: string }[]).map((row) => ({ ...JSON.parse(row.data), id: row.id }))
  }

  /** Quanto o histórico ocupa, inteiro ou só antes de uma data. O gasto com IA fica em outra tabela e não entra. */
  runUse(before = '9999'): Amount {
    return { ...this.db.prepare('SELECT COUNT(*) AS count, COALESCE(SUM(LENGTH(CAST(data AS BLOB))), 0) AS bytes FROM runs WHERE started_at < ?').get(before) } as unknown as Amount
  }

  deleteRuns(before = '9999'): Amount {
    const use = this.runUse(before)
    if (!use.count) return use
    this.db.prepare('DELETE FROM runs WHERE started_at < ?').run(before)
    try {
      // Sem isto, o arquivo continuaria do mesmo tamanho.
      this.db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);')
    } catch {
      // Sem espaço para reescrever o arquivo: as próximas execuções reaproveitam o lugar.
    }
    return use
  }

  /** Últimas execuções de cada teste, da mais nova para a mais antiga. */
  testHistory(): Record<number, PastRun[]> {
    const rows = this.db
      .prepare(
        // Uma busca curta no índice por teste: a tabela inteira pode ter dezenas de milhares de execuções.
        `WITH RECURSIVE tested(test) AS (
          SELECT MIN(json_extract(data, '$.testId')) FROM runs WHERE json_extract(data, '$.testId') IS NOT NULL
          UNION ALL
          SELECT (SELECT MIN(json_extract(data, '$.testId')) FROM runs WHERE json_extract(data, '$.testId') > tested.test) FROM tested WHERE tested.test IS NOT NULL
        )
        SELECT tested.test AS test, runs.data AS data FROM tested JOIN runs ON runs.id IN (
          SELECT id FROM runs WHERE json_extract(data, '$.testId') = tested.test ORDER BY id DESC LIMIT ?
        ) ORDER BY runs.id DESC`,
      )
      .all(HISTORY_SIZE) as { test: number; data: string }[]
    const history: Record<number, PastRun[]> = {}
    for (const { test, data } of rows) {
      const { startedAt, durationMs, ok, message, browser, device, environment = '', network, attempts, times } = JSON.parse(data) as Run & { browser: PastRun['browser'] }
      ;(history[test] ??= []).push({ startedAt, durationMs, ok, message, browser, ...(device ? { device } : {}), environment, ...(network && { network }), ...(attempts && { attempts }), ...(times && { times }) })
    }
    return history
  }

  private imageDir(id: number): string {
    return join(this.dir, 'evidencias', String(Number(id)))
  }
}

/** Item com as capturas ainda por gravar. */
export type ItemDraft = Omit<BugItem, 'images'> & Pick<Draft, 'images'>
const withoutData = (item: ItemDraft): BugItem => ({ ...item, images: item.images.map(({ name, label }) => ({ name, label })) })
const textOf = ({ title, description, severity }: BugText): BugText => ({ title, description, severity })

function toBug(row: BugRow): Bug {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    severity: row.severity,
    evidence: JSON.parse(row.evidence),
    images: JSON.parse(row.images),
    links: JSON.parse(row.links),
    items: JSON.parse(row.items),
    status: row.status,
    origin: JSON.parse(row.origin),
    unseen: row.unseen === 1,
    missing: JSON.parse(row.missing) as BugSection[],
    createdAt: row.created_at,
  }
}

function toTest(row: TestRow): TestCase {
  return {
    id: row.id,
    feature: row.feature,
    name: row.name,
    steps: JSON.parse(row.steps),
    examples: JSON.parse(row.examples),
    tags: JSON.parse(row.tags),
    covers: JSON.parse(row.covers),
    folder: row.folder,
    session: row.session as TestSession,
    viewport: JSON.parse(row.viewport),
    lastRun: JSON.parse(row.last_run),
    createdAt: row.created_at,
  }
}
