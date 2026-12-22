import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { DEFAULT_SETTINGS, type Bug, type BugText, type Draft, type Settings } from '../shared/types'

interface BugRow {
  id: number
  title: string
  description: string
  severity: Bug['severity']
  evidence: string
  images: string
  created_at: string
}

export class Store {
  private db: DatabaseSync

  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true })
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
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `)
  }

  close(): void {
    this.db.close()
  }

  settings(): Settings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    const saved = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value)])) as Partial<Settings>
    return { ...DEFAULT_SETTINGS, ...saved, models: { ...DEFAULT_SETTINGS.models, ...saved.models } }
  }

  saveSettings(patch: Partial<Settings>): Settings {
    const put = this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    for (const [key, value] of Object.entries(patch)) {
      if (key in DEFAULT_SETTINGS) put.run(key, JSON.stringify(value))
    }
    return this.settings()
  }

  addBug(draft: Draft, text: BugText): Bug {
    const images = draft.images.map(({ name, label }) => ({ name, label }))
    const { lastInsertRowid } = this.db
      .prepare(
        'INSERT INTO bugs (title, description, severity, evidence, images, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        text.title,
        text.description,
        text.severity,
        JSON.stringify(draft.evidence),
        JSON.stringify(images),
        new Date().toISOString(),
      )
    const id = Number(lastInsertRowid)
    try {
      mkdirSync(this.imageDir(id), { recursive: true })
      for (const image of draft.images) {
        writeFileSync(join(this.imageDir(id), image.name), Buffer.from(image.dataUrl.split(',')[1] ?? '', 'base64'))
      }
    } catch (error) {
      // Sem as evidências o bug ficaria incompleto sem aviso: desfaz e informa.
      this.deleteBug(id)
      throw error
    }
    return this.bug(id)
  }

  updateBug(id: number, text: BugText): Bug {
    this.db
      .prepare('UPDATE bugs SET title = ?, description = ?, severity = ? WHERE id = ?')
      .run(text.title, text.description, text.severity, id)
    return this.bug(id)
  }

  deleteBug(id: number): void {
    this.db.prepare('DELETE FROM bugs WHERE id = ?').run(id)
    rmSync(this.imageDir(id), { recursive: true, force: true })
  }

  bug(id: number): Bug {
    const row = this.db.prepare('SELECT * FROM bugs WHERE id = ?').get(id) as BugRow | undefined
    if (!row) throw new Error(`Bug ${id} não encontrado.`)
    return toBug(row)
  }

  bugs(): Bug[] {
    return (this.db.prepare('SELECT * FROM bugs ORDER BY id DESC').all() as unknown as BugRow[]).map(toBug)
  }

  image(id: number, name: string): Buffer {
    if (!this.bug(id).images.some((image) => image.name === name)) throw new Error('Imagem não encontrada.')
    return readFileSync(join(this.imageDir(id), name))
  }

  private imageDir(id: number): string {
    return join(this.dir, 'evidencias', String(Number(id)))
  }
}

function toBug(row: BugRow): Bug {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    severity: row.severity,
    evidence: JSON.parse(row.evidence),
    images: JSON.parse(row.images),
    createdAt: row.created_at,
  }
}
