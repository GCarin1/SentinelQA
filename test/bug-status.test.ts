import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { bugReport, bugToMarkdown } from '../src/shared/markdown'
import { bug, evidence } from './fixtures'

const folder = () => mkdtempSync(join(tmpdir(), 'status-'))

it('um bug salvo por uma versão anterior aparece como aberto', () => {
  const dir = folder()
  const db = new DatabaseSync(join(dir, 'sentinelqa.db'))
  db.exec(`CREATE TABLE bugs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL,
    severity TEXT NOT NULL, evidence TEXT NOT NULL, images TEXT NOT NULL, links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
    INSERT INTO bugs VALUES (1, 'antigo', '', 'alta', '{}', '[]', '[]', '2026-12-22T00:00:00.000Z')`)
  db.close()
  const store = new Store(dir)
  expect(store.bug(1).status).toBe('aberto')
  store.setBugStatus(1, 'corrigido')
  store.close()
  const again = new Store(dir)
  expect(again.bug(1).status).toBe('corrigido')
  again.close()
})

it('o status acompanha o Markdown, mas não o texto do item criado em outra ferramenta', () => {
  const done = { ...bug, status: 'validado' as const }
  expect(bugToMarkdown(done, false)).toContain('- Status: Validado')
  expect(bugReport(done, false).body).not.toContain('Status: Validado')
})

it('o status acompanha o perfil, e um perfil antigo entra como aberto', () => {
  const source = new Store(folder())
  source.addBug({ evidence, images: [] }, bug)
  source.setBugStatus(1, 'validado')
  const file = exportProfile(source)
  source.close()
  const imported = (data: Uint8Array) => {
    const store = new Store(folder())
    try {
      importProfile(store, data)
      return store.bugs().map(({ status }) => status)
    } finally {
      store.close()
    }
  }
  const edited = (change: (saved: any) => void) => {
    const files = unzipSync(file)
    const data = JSON.parse(strFromU8(files['perfil.json']!))
    change(data.bugs[0])
    return zipSync({ ...files, 'perfil.json': strToU8(JSON.stringify(data)) })
  }
  expect(imported(file)).toEqual(['validado'])
  expect(imported(edited((saved) => delete saved.status))).toEqual(['aberto'])
  expect(() => imported(edited((saved) => (saved.status = 'resolvido')))).toThrow('danificado')
})
