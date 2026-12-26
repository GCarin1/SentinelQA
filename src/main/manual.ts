import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { checkScript, checkSession, joined, NOTES, plainUrl, RESULTS, type ExploratorySession, type ManualWork, type NoteKind, type Script, type ScriptRun, type ScriptText, type StepResult } from '../shared/manual'
import type { Bug } from '../shared/types'

/** O que foi visto no navegador desde a última conferência. */
export interface Seen {
  url: string
  calls: string[]
}

/** Roteiros, execuções deles e sessões exploratórias. Um trabalho por vez fica em andamento. */
export class ManualTests {
  /** Avisa quando o trabalho em andamento muda. */
  onChange: (work: ManualWork | null) => void = () => {}

  constructor(
    private db: DatabaseSync,
    private dir: string,
  ) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS manual_scripts (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS manual_work (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
    `)
  }

  private read<T extends { id: number }>(table: 'manual_scripts' | 'manual_work'): T[] {
    const rows = this.db.prepare(`SELECT id, data FROM ${table} ORDER BY id DESC`).all() as { id: number; data: string }[]
    return rows.map(({ id, data }) => ({ ...JSON.parse(data), id }) as T)
  }

  private add(table: 'manual_scripts' | 'manual_work', data: object): number {
    return Number(this.db.prepare(`INSERT INTO ${table} (data) VALUES (?)`).run(JSON.stringify(data)).lastInsertRowid)
  }

  // ---- Roteiros ----

  scripts(): Script[] {
    return this.read<Script>('manual_scripts')
  }

  script(id: number): Script {
    const found = this.scripts().find((item) => item.id === id)
    if (!found) throw new Error('Este roteiro não existe mais.')
    return found
  }

  addScript(text: ScriptText, createdAt = new Date().toISOString()): Script {
    const script = { ...checkScript(text), createdAt }
    return { ...script, id: this.add('manual_scripts', script) }
  }

  updateScript(id: number, text: ScriptText): Script {
    const next = { ...checkScript(text), createdAt: this.script(id).createdAt }
    this.db.prepare('UPDATE manual_scripts SET data = ? WHERE id = ?').run(JSON.stringify(next), id)
    return { ...next, id }
  }

  /** O que já foi executado continua guardado. */
  deleteScript(id: number): void {
    const { active } = this
    if (active?.kind === 'roteiro' && active.script === id) throw new Error('Este roteiro está em andamento. Conclua ou descarte a execução antes.')
    this.db.prepare('DELETE FROM manual_scripts WHERE id = ?').run(id)
  }

  // ---- Trabalho ----

  works(): ManualWork[] {
    return this.read<ManualWork>('manual_work')
  }

  work(id: number): ManualWork {
    const found = this.works().find((item) => item.id === id)
    if (!found) throw new Error('Este trabalho não existe mais.')
    return found
  }

  /** Lido do banco: fechar o aplicativo não perde o que estava em andamento. */
  get active(): ManualWork | null {
    return this.works().find(({ finishedAt }) => finishedAt === null) ?? null
  }

  private start(work: Omit<ScriptRun, 'id'> | Omit<ExploratorySession, 'id'>): ManualWork {
    const { active } = this
    if (active) throw new Error(`"${active.title}" está em andamento. Conclua ou descarte antes de começar outro.`)
    this.add('manual_work', work)
    return this.changed()!
  }

  private changed(): ManualWork | null {
    const { active } = this
    this.onChange(active)
    return active
  }

  startScript(id: number, environment: string): ManualWork {
    const { title, feature, before, steps } = this.script(id)
    return this.start({ kind: 'roteiro', script: id, title, feature, before, steps: steps.map((step) => ({ ...step, result: null, note: '' })), startedAt: new Date().toISOString(), finishedAt: null, environment, bugs: [] })
  }

  startSession(goal: string, minutes: number, environment: string): ManualWork {
    return this.start({ kind: 'sessao', ...checkSession(goal, minutes), startedAt: new Date().toISOString(), finishedAt: null, environment, bugs: [], notes: [], pages: [], calls: [], summary: '' })
  }

  private change(id: number, edit: (work: ManualWork) => ManualWork): ManualWork {
    const work = this.work(id)
    if (work.finishedAt !== null) throw new Error('Este trabalho já foi concluído.')
    const { id: _id, ...next } = edit(work)
    this.db.prepare('UPDATE manual_work SET data = ? WHERE id = ?').run(JSON.stringify(next), id)
    this.changed()
    return this.work(id)
  }

  setResult(id: number, index: number, result: StepResult | null, note: string): ManualWork {
    if (result !== null && !RESULTS.includes(result)) throw new Error('Este resultado não existe.')
    return this.change(id, (work) => {
      if (work.kind !== 'roteiro' || !work.steps[index]) throw new Error('Este passo não existe.')
      return { ...work, steps: work.steps.with(index, { ...work.steps[index], result, note: String(note).slice(0, 2_000) }) }
    })
  }

  /** `image` é a captura da página, em PNG. */
  addNote(id: number, kind: NoteKind, text: string, seen: Seen, image?: Buffer): ManualWork {
    const clean = String(text).trim().slice(0, 2_000)
    if (!NOTES.includes(kind)) throw new Error('Este tipo de nota não existe.')
    if (!clean && !image) throw new Error('Escreva a nota.')
    const name = image && `tela-${randomUUID().slice(0, 8)}.png`
    const next = this.change(id, (work) => {
      if (work.kind !== 'sessao') throw new Error('Só uma sessão exploratória tem notas.')
      return this.withSeen({ ...work, notes: [...work.notes, { at: new Date().toISOString(), kind, text: clean, url: plainUrl(seen.url), ...(name && { image: name }) }] }, seen)
    })
    if (image && name) {
      mkdirSync(this.folder(id), { recursive: true })
      writeFileSync(join(this.folder(id), name), image)
    }
    return next
  }

  removeNote(id: number, at: string): ManualWork {
    const gone = this.work(id)
    const image = gone.kind === 'sessao' ? gone.notes.find((note) => note.at === at)?.image : undefined
    const next = this.change(id, (work) => (work.kind === 'sessao' ? { ...work, notes: work.notes.filter((note) => note.at !== at) } : work))
    if (image) rmSync(join(this.folder(id), image), { force: true })
    return next
  }

  private withSeen = (work: ExploratorySession, { url, calls }: Seen): ExploratorySession => ({ ...work, pages: joined(work.pages, [plainUrl(url)]), calls: joined(work.calls, calls) })

  /** Junta a página e as chamadas com falha à sessão em andamento. Um roteiro não as guarda. */
  see(seen: Seen): void {
    const { active } = this
    if (active?.kind !== 'sessao') return
    const next = this.withSeen(active, seen)
    if (next.pages.length !== active.pages.length || next.calls.length !== active.calls.length) this.change(active.id, () => next)
  }

  /** Um bug salvo durante o trabalho faz parte dele. */
  linkBug(bug: number, { step, item, work: id = this.active?.id }: { step?: number; item?: string; work?: number } = {}): void {
    const work = this.works().find((other) => other.id === id)
    if (!work || work.bugs.some((other) => other.id === bug && other.step === step && other.item === item)) return
    this.saveBugs(work, [...work.bugs, { id: bug, ...(step !== undefined && work.kind === 'roteiro' && { step }), ...(item && { item }) }])
    this.changed()
  }

  /** Bugs reunidos em outro. O instante do relato diz qual item é de qual trabalho, para a separação devolver a ligação. */
  moveBugs(from: readonly Pick<Bug, 'id' | 'createdAt'>[], to: number): void {
    for (const work of this.works()) {
      const moved = work.bugs.map((bug) => {
        const source = from.find(({ id }) => id === bug.id)
        return source ? { ...bug, id: to, item: bug.item ?? source.createdAt } : bug
      })
      if (moved.some((bug, index) => bug !== work.bugs[index])) this.saveBugs(work, moved)
    }
    this.changed()
  }

  /** O item saiu do bug `from` e virou o bug `to`. */
  moveItem(from: number, item: string, to: number): void {
    for (const work of this.works()) {
      if (work.bugs.some((bug) => bug.id === from && bug.item === item)) this.saveBugs(work, work.bugs.map(({ item: at, ...bug }) => (bug.id === from && at === item ? { ...bug, id: to } : { ...bug, ...(at && { item: at }) })))
    }
    this.changed()
  }

  private saveBugs({ id, ...work }: ManualWork, bugs: ManualWork['bugs']): void {
    this.db.prepare('UPDATE manual_work SET data = ? WHERE id = ?').run(JSON.stringify({ ...work, bugs }), id)
  }

  finish(id: number, summary = ''): ManualWork {
    return this.change(id, (work) => ({ ...work, ...(work.kind === 'sessao' && { summary: String(summary).trim().slice(0, 4_000) }), finishedAt: new Date().toISOString() }))
  }

  deleteWork(id: number): void {
    this.db.prepare('DELETE FROM manual_work WHERE id = ?').run(id)
    rmSync(this.folder(id), { recursive: true, force: true, maxRetries: 3 })
    this.changed()
  }

  /** Um trabalho de outro computador entra concluído, sem as telas nem os bugs, que têm outros números. */
  importWork(work: ManualWork): void {
    const { id: _id, ...rest } = work
    this.add('manual_work', { ...rest, bugs: [], finishedAt: work.finishedAt ?? work.startedAt, ...(rest.kind === 'sessao' && { notes: rest.notes.map(({ image: _image, ...note }) => note) }) })
  }

  private folder = (id: number) => join(this.dir, 'sessoes', String(Number(id)))

  image(id: number, name: string): Buffer | null {
    const file = join(this.folder(id), name)
    return /^tela-[\da-f]{8}\.png$/.test(name) && existsSync(file) ? readFileSync(file) : null
  }
}
