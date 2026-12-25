import { createHash } from 'node:crypto'
import { existsSync, watch, type FSWatcher } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Method } from '../shared/methods'
import { DEFAULT_PREFERENCES } from '../shared/preferences'
import type { ItemKind, ProjectContent, ProjectTest } from '../shared/project'
import type { SiteScreen } from '../shared/screens'
import type { TestCase, TestRun } from '../shared/steps'
import type { Settings } from '../shared/types'
import { ProjectFolder, type ProjectState } from './project-files'

const WATCHED = ['.sentinelqa', 'data', 'tests', 'features', 'pages', 'flows']

const digest = (text: string) => createHash('sha256').update(text).digest('hex')
const contentOf = ({ steps, examples }: Pick<TestCase, 'steps' | 'examples'>) => JSON.stringify([steps, examples ?? null])

/**
 * O projeto aberto. O conteúdo vem da pasta; o banco guarda só o que é deste computador:
 * o número do teste, o último resultado e a última conferência de cada elemento.
 */
export class OpenProject {
  state: ProjectState
  /** Conteúdo com as mudanças que ainda não foram para a pasta. */
  private draft: ProjectContent | null = null
  private watchers: FSWatcher[] = []
  private timer: NodeJS.Timeout | null = null
  /** Por que a pasta não pode ser gravada agora, ou null. */
  hold: string | null = null
  private numbers = new Map<string, { id: number; lastRun: TestRun | null }>()

  constructor(
    private db: DatabaseSync,
    readonly folder: ProjectFolder,
  ) {
    this.state = folder.read()
    this.sync()
  }

  get content(): ProjectContent {
    return this.draft ?? this.state.content
  }

  /** Lê a pasta de novo. Devolve false quando nada mudou. */
  refresh(): boolean {
    return !this.hold && this.take(this.folder.read())
  }

  private take(next: ProjectState): boolean {
    if (JSON.stringify(next) === JSON.stringify(this.state)) return false
    this.state = next
    this.sync()
    return true
  }

  adopt(state: ProjectState): void {
    this.state = state
    this.sync()
  }

  /** As mudanças de `work` vão para a pasta de uma vez, ou nenhuma vai. */
  commit(work: () => void): void {
    if (this.draft) return work()
    if (this.hold) throw new Error(this.hold)
    this.folder.once(() => {
      // Parte do que está na pasta agora, e não do que foi lido antes.
      const before = this.folder.inspect()
      this.take(before.state)
      this.draft = structuredClone(this.state.content)
      try {
        work()
        const draft = this.draft
        const kept = new Map([...this.numbers].map(([uid, { lastRun }]) => [uid, lastRun]))
        this.state = this.folder.update(() => draft, before)
        this.draft = null
        this.sync(kept)
      } finally {
        this.draft = null
      }
    })
  }

  change(edit: (content: ProjectContent) => ProjectContent): void {
    this.commit(() => (this.draft = edit(this.draft!)))
  }

  /** Dá um número a cada teste novo. Um teste que saiu da pasta guarda o dele, e o histórico volta junto com o teste. */
  private sync(kept?: Map<string, TestRun | null>): void {
    const { id: scope, tests } = this.state.content
    const rows = this.db.prepare('SELECT id, uid, steps, last_run FROM tests WHERE scope = ?').all(scope) as {
      id: number
      uid: string
      steps: string
      last_run: string
    }[]
    const known = new Map(rows.map((row) => [row.uid, row]))
    this.numbers = new Map()
    for (const test of tests) {
      const row = known.get(test.uid)
      const steps = contentOf(test)
      if (!row) {
        this.numbers.set(test.uid, { id: this.reserve(test.uid, steps), lastRun: null })
        continue
      }
      let lastRun = JSON.parse(row.last_run) as TestRun | null
      if (row.steps !== steps) {
        // Mudou fora do aplicativo: o último resultado era dos passos anteriores.
        if (!kept) {
          // Na volta a uma branch, os passos voltam a ser os de antes, e o resultado deles também.
          this.db.prepare('INSERT OR REPLACE INTO step_results (test, steps, last_run) VALUES (?, ?, ?)').run(row.id, digest(row.steps), row.last_run)
          const old = this.db.prepare('SELECT last_run FROM step_results WHERE test = ? AND steps = ?').get(row.id, digest(steps)) as { last_run: string } | undefined
          lastRun = old ? (JSON.parse(old.last_run) as TestRun | null) : null
        }
        this.db.prepare('UPDATE tests SET steps = ?, last_run = ? WHERE id = ?').run(steps, JSON.stringify(lastRun), row.id)
      }
      this.numbers.set(test.uid, { id: row.id, lastRun })
    }
  }

  reserve(uid: string, steps = '', lastRun: TestRun | null = null): number {
    const { lastInsertRowid } = this.db
      .prepare(
        "INSERT INTO tests (feature, name, steps, viewport, last_run, created_at, scope, uid) VALUES ('', '', ?, 'null', ?, '', ?, ?)",
      )
      .run(steps, JSON.stringify(lastRun), this.state.content.id, uid)
    const id = Number(lastInsertRowid)
    this.numbers.set(uid, { id, lastRun })
    return id
  }

  /** O resultado é deste computador e não muda a pasta. */
  setRun(id: number, lastRun: TestRun | null): void {
    this.db.prepare('UPDATE tests SET last_run = ? WHERE id = ?').run(JSON.stringify(lastRun), id)
    for (const [uid, item] of this.numbers) if (item.id === id) this.numbers.set(uid, { id, lastRun })
  }

  uidOf(id: number): string | null {
    for (const [uid, item] of this.numbers) if (item.id === id) return uid
    return null
  }

  tests(): TestCase[] {
    return this.content.tests
      .map(({ uid, manual: _manual, ...test }) => ({ ...test, ...this.numbers.get(uid)! }))
      .sort((a, b) => b.id - a.id)
  }

  methods(): Method[] {
    return this.content.methods.map(({ name, params, steps }) => ({ name, params, steps }))
  }

  screens(): SiteScreen[] {
    const rows = this.db.prepare('SELECT id, status, checked_at FROM element_checks').all() as {
      id: string
      status: SiteScreen['elements'][number]['status']
      checked_at: string
    }[]
    const checks = new Map(rows.map((row) => [row.id, row]))
    return this.content.screens.map(({ manual: _manual, ...screen }) => ({
      ...screen,
      elements: screen.elements.map((element) => {
        const check = checks.get(element.id)
        return check ? { ...element, status: check.status, checkedAt: check.checked_at } : element
      }),
    }))
  }

  saveChecks({ elements }: SiteScreen): void {
    const put = this.db.prepare('INSERT OR REPLACE INTO element_checks (id, status, checked_at) VALUES (?, ?, ?)')
    for (const { id, status, checkedAt } of elements) if (status && checkedAt) put.run(id, status, checkedAt)
  }

  editTest(uid: string, edit: (test: ProjectTest) => ProjectTest): void {
    this.change((content) => ({ ...content, tests: content.tests.map((test) => (test.uid === uid ? edit(test) : test)) }))
  }

  settings(): Pick<Settings, 'environments' | 'suites' | 'data' | 'testStyle' | 'goals'> {
    const { environments, suites, data, testStyle = DEFAULT_PREFERENCES.testStyle, goals = DEFAULT_PREFERENCES.goals } = this.content
    return { environments, suites, data, testStyle, goals }
  }

  keepCode(kind: ItemKind, id: string): void {
    if (this.hold) throw new Error(this.hold)
    this.adopt(this.folder.keepCode(kind, id))
  }

  regenerate(kind: ItemKind, id: string): string {
    if (this.hold) throw new Error(this.hold)
    const { state, copy } = this.folder.regenerate(kind, id)
    this.adopt(state)
    return copy
  }

  /** Acompanha as partes da pasta que o aplicativo mostra. As dependências instaladas ficam de fora. */
  watch(onChange: () => void): void {
    this.stop()
    const changed = () => {
      if (this.timer) clearTimeout(this.timer)
      this.timer = setTimeout(onChange, 300)
    }
    for (const name of WATCHED) {
      const path = join(this.folder.dir, name)
      if (!existsSync(path)) continue
      const watcher = watch(path, { recursive: true }, changed)
      watcher.on('error', () => watcher.close())
      this.watchers.push(watcher)
    }
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.watchers.forEach((watcher) => watcher.close())
    this.watchers = []
  }
}
