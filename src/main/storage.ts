import { lstatSync, readdirSync, unlinkSync } from 'node:fs'
import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { oldSecretKey, secretKey, ProjectFolder } from './project-files'
import type { Store } from './store'
import type { ProjectSecrets } from './vault'
import { cleanupLimit, STORAGE_KINDS, unusedSecrets, type Amount, type Cleaned, type CleanupPreview, type KnownProject, type StorageKind, type StorageView, type UnusedSecret } from '../shared/storage'

const BUSY = 'Espere o teste ou o agente terminar para limpar.'
const LOCKED = 'O cofre deste computador não pôde ser lido. Nada foi apagado.'

/** Só os arquivos que o teste grava ao falhar, pelo número dele: a última falha e, se ele repetiu, a primeira. */
const FILES = { videos: /^(\d+)(-primeira)?\.webm$/, telas: /^(\d+)(-primeira)?\.jpg$/ }

/** Bytes de uma pasta. Um atalho para outro lugar não é seguido nem somado. */
async function sizeOf(path: string, except: string[] = []): Promise<number> {
  if (except.includes(path)) return 0
  const info = await lstat(path).catch(() => null)
  if (!info || info.isSymbolicLink()) return 0
  if (!info.isDirectory()) return info.size
  const names = await readdir(path).catch(() => [])
  return (await Promise.all(names.map((name) => sizeOf(join(path, name), except)))).reduce((sum, size) => sum + size, 0)
}

/** Mede e limpa o que o aplicativo guarda neste computador. */
export class Storage {
  private cleanedOn = ''

  constructor(
    private store: Store,
    private options: {
      /** Pasta de dados do aplicativo. */
      dir: string
      emulator: string
      secrets: ProjectSecrets
      busy: () => boolean
    },
  ) {}

  async view(): Promise<StorageView> {
    const { dir, emulator } = this.options
    const bugsDir = join(dir, 'evidencias')
    const [rest, bugs, emulatorSize] = await Promise.all([sizeOf(dir, [bugsDir, emulator]), sizeOf(bugsDir), sizeOf(emulator)])
    const own = this.preview(null)
    const cleanable = own.videos.bytes + own.telas.bytes + own.historico.bytes
    // O banco pode ainda não ter gravado tudo no arquivo.
    const others = Math.max(0, rest - cleanable)
    return { ...own, bugs, emulator: emulatorSize, others, total: cleanable + others + bugs + emulatorSize }
  }

  /** O que sairia com este limite. Sem limite, tudo. */
  private preview(before: Date | null): CleanupPreview {
    const sum = (kind: 'videos' | 'telas'): Amount => {
      const files = this.files(kind, before)
      return { count: files.length, bytes: files.reduce((bytes, { size }) => bytes + size, 0) }
    }
    return { videos: sum('videos'), telas: sum('telas'), historico: this.store.runUse(before?.toISOString()) }
  }

  previewOf(days: number): CleanupPreview {
    const before = cleanupLimit(days)
    const none = { count: 0, bytes: 0 }
    return before ? this.preview(before) : { videos: none, telas: none, historico: none }
  }

  private files(kind: 'videos' | 'telas', before: Date | null): { path: string; id: number; first: boolean; size: number }[] {
    const folder = join(this.options.dir, 'falhas')
    // A própria pasta pode ter sido trocada por um atalho para outro lugar.
    if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return []
    return readdirSync(folder).flatMap((name) => {
      const [, id, first] = FILES[kind].exec(name) ?? []
      if (id === undefined) return []
      const path = join(folder, name)
      const info = lstatSync(path, { throwIfNoEntry: false })
      if (!info?.isFile() || (before && info.mtime >= before)) return []
      return [{ path, id: Number(id), first: first !== undefined, size: info.size }]
    })
  }

  private remove(kind: StorageKind, before: Date | null): Cleaned {
    if (kind === 'historico') return { ...this.store.deleteRuns(before?.toISOString()), busy: 0 }
    const done: Cleaned = { count: 0, bytes: 0, busy: 0 }
    for (const { path, id, first, size } of this.files(kind, before)) {
      try {
        if (kind === 'telas' && !first) this.store.markCleaned(id)
        unlinkSync(path)
        done.count++
        done.bytes += size
      } catch {
        done.busy++
      }
    }
    return done
  }

  clean(kind: StorageKind): Cleaned {
    if (!STORAGE_KINDS.includes(kind)) throw new Error('Isto não pode ser limpo.')
    if (this.options.busy()) throw new Error(BUSY)
    return this.remove(kind, null)
  }

  /** Apaga o que passou do prazo escolhido em Configurações. */
  cleanOld(): Cleaned {
    const before = cleanupLimit(this.store.settings().cleanup)
    const done: Cleaned = { count: 0, bytes: 0, busy: 0 }
    if (!before) return done
    if (this.options.busy()) throw new Error(BUSY)
    for (const kind of STORAGE_KINDS) {
      const { count, bytes, busy } = this.remove(kind, before)
      done.count += count
      done.bytes += bytes
      done.busy += busy
    }
    return done
  }

  /** Chamado de tempos em tempos: limpa uma vez por dia, e com algo em execução deixa para a próxima. */
  tick(now = new Date()): void {
    const today = now.toDateString()
    if (today === this.cleanedOn || !this.store.settings().cleanup || this.options.busy()) return
    this.cleanedOn = today
    this.cleanOld()
  }

  // ---- Senhas sem uso ----

  unusedSecrets(): UnusedSecret[] {
    const keys = this.options.secrets.keys()
    if (!keys) throw new Error(LOCKED)
    if (!keys.length) return []
    const { project, projects } = this.store.settings()
    const known: KnownProject[] = []
    let blind = false
    for (const dir of new Set([project, ...projects.map((item) => item.dir)])) {
      try {
        if (!dir || !ProjectFolder.isProject(dir)) continue
        const { content, damaged } = new ProjectFolder(dir, { secrets: { get: () => '', set: () => {} }, copies: '' }).read()
        const lists = [{ name: '', data: content.data }, ...content.environments]
        const used = lists.flatMap(({ name: place, data = [] }) => data.filter(({ secret }) => secret).flatMap(({ name }) => [secretKey(place, name), oldSecretKey(place, name)]))
        // Um arquivo danificado pode ser justamente o que usa a senha.
        known.push({ id: content.id, name: content.name, used: damaged.length ? null : new Set(used) })
      } catch {
        blind = true
      }
    }
    return unusedSecrets(keys, known, blind)
  }

  /** Só sai o que a pessoa viu na lista e continua sem uso. */
  deleteUnusedSecrets(keys: string[]): number {
    const gone = this.unusedSecrets().filter(({ key }) => keys.includes(key)).map(({ key }) => key)
    if (gone.length) this.options.secrets.remove(gone)
    return gone.length
  }
}
