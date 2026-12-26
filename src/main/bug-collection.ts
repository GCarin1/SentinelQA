import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { BugImage, BugText, Draft, Evidence } from '../shared/types'

interface Kept extends BugText {
  evidence: Evidence
  images: BugImage[]
  thumb: string | null
  /** Trabalho manual, e o passo dele, em que o relato foi feito. */
  work?: { work: number; step?: number }
}

/** Relatos guardados até a pessoa decidir se viram vários bugs ou um só. Fechar o aplicativo não os perde. */
export class BugCollection {
  onChange: () => void = () => {}

  constructor(
    private db: DatabaseSync,
    private dir: string,
  ) {
    db.exec('CREATE TABLE IF NOT EXISTS bug_collection (position INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, data TEXT NOT NULL)')
  }

  list(): (Kept & { id: string })[] {
    const rows = this.db.prepare('SELECT id, data FROM bug_collection ORDER BY position').all() as { id: string; data: string }[]
    return rows.map(({ id, data }) => ({ ...(JSON.parse(data) as Kept), id }))
  }

  /** O relato com as capturas, como estava ao ser guardado. */
  draft(id: string): Draft & BugText {
    const found = this.list().find((item) => item.id === id)
    if (!found) throw new Error('Este item não está mais na lista.')
    const { title, description, severity, evidence, images } = found
    return {
      id, title, description, severity, evidence, collected: true,
      images: images.map((image) => {
        const file = join(this.folder(id), image.name)
        if (!existsSync(file)) throw new Error(`Uma captura de "${title}" não está mais no computador. Tire o item da lista e capture de novo.`)
        return { ...image, dataUrl: `data:image/png;base64,${readFileSync(file).toString('base64')}` }
      }),
    }
  }

  /** Um relato que já estava na lista fica no mesmo lugar dela. */
  put({ id, evidence, images }: Draft, text: BugText, thumb: string | null, work?: Kept['work']): void {
    const known = this.list().find((item) => item.id === id)
    const from = known ? known.work : work
    const data: Kept = { ...text, evidence, images: images.map(({ name, label }) => ({ name, label })), thumb, ...(from && { work: from }) }
    try {
      mkdirSync(this.folder(id), { recursive: true })
      for (const { name, dataUrl } of images) writeFileSync(join(this.folder(id), name), Buffer.from(dataUrl.split(',')[1] ?? '', 'base64'))
      this.db.prepare('INSERT INTO bug_collection (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data').run(id, JSON.stringify(data))
    } catch (error) {
      if (!known) rmSync(this.folder(id), { recursive: true, force: true })
      throw error
    }
    this.onChange()
  }

  remove(ids: readonly string[]): void {
    const remove = this.db.prepare('DELETE FROM bug_collection WHERE id = ?')
    for (const id of ids) remove.run(id)
    for (const id of ids) rmSync(this.folder(id), { recursive: true, force: true, maxRetries: 3 })
    this.onChange()
  }

  private folder(id: string): string {
    if (!/^[\w-]+$/.test(id)) throw new Error('Este item não está mais na lista.')
    return join(this.dir, 'lista', id)
  }
}
