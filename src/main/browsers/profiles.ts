import { existsSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { BROWSER_LABEL, keepsProfile, type BrowserId } from '../../shared/browsers'
import type { BrowserProfiles } from '../../shared/types'
import { openProfile } from './external'

type Id = 'chrome' | 'edge'

/**
 * Perfis do SentinelQA no Chrome e no Edge instalados. Ficam na pasta de dados do aplicativo, separados do perfil do dia a dia,
 * e não entram na exportação. O próprio navegador protege os cookies gravados.
 */
export class ProfileFolders {
  private used = new Set<Id>()

  constructor(
    private folder: string,
    private emit: (state: BrowserProfiles) => void,
  ) {}

  private check(id: BrowserId): Id {
    if (!keepsProfile(id)) throw new Error('O perfil do SentinelQA só existe no Chrome e no Edge.')
    return id
  }

  dir(id: Id): string {
    return join(this.folder, id)
  }

  get state(): BrowserProfiles {
    const of = (id: Id) => ({ saved: existsSync(this.dir(id)), inUse: this.used.has(id) })
    return { chrome: of('chrome'), edge: of('edge') }
  }

  /** Duas janelas no mesmo perfil se atrapalham: a segunda nem abre. */
  hold(id: Id): () => void {
    if (this.used.has(id)) throw new Error(`O perfil do SentinelQA no ${BROWSER_LABEL[id]} já está em uso. Feche a janela dele ou espere terminar.`)
    this.used.add(id)
    this.emit(this.state)
    return () => {
      if (this.used.delete(id)) this.emit(this.state)
    }
  }

  async open(browser: BrowserId, url: string): Promise<void> {
    const id = this.check(browser)
    await openProfile(id, this.dir(id), url, this.hold(id))
  }

  async clear(browser: BrowserId): Promise<void> {
    const release = this.hold(this.check(browser))
    try {
      await rm(this.dir(browser as Id), { recursive: true, force: true, maxRetries: 5 })
    } finally {
      release()
    }
  }
}
