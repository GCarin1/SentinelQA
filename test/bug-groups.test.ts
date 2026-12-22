import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { buildPrompt } from '../src/main/agents/organize'
import { groupBugs } from '../src/shared/bug-groups'
import { bugToMarkdown } from '../src/shared/markdown'
import type { Bug, Evidence } from '../src/shared/types'
import { bug, evidence, SECRETS } from './fixtures'

const folder = () => mkdtempSync(join(tmpdir(), 'grupos-'))
const image = { name: 'pagina.png', label: 'Página', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }
const origin = { run: 'execucao-1', name: 'Explore o login de ana@empresa.com' }
const withApis: Evidence = { ...evidence, request: null, consoleErrors: ['erro do console'], apis: [evidence.request!] }
let store: Store
let dir: string

beforeEach(() => (store = new Store((dir = folder()))))
afterEach(() => store.close())

it('um bug de uma versão anterior aparece como visto, sem origem', () => {
  const old = folder()
  const db = new DatabaseSync(join(old, 'sentinelqa.db'))
  db.exec(`CREATE TABLE bugs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL,
    severity TEXT NOT NULL, evidence TEXT NOT NULL, images TEXT NOT NULL, links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
    INSERT INTO bugs VALUES (1, 'antigo', '', 'alta', '{}', '[]', '[]', '2026-12-22T00:00:00.000Z')`)
  db.close()
  const updated = new Store(old)
  expect(updated.unseenBugs()).toBe(0)
  expect(updated.bug(1)).toMatchObject({ origin: null, unseen: false })
  updated.close()
})

it('a visita devolve os novos marcados e zera a contagem', () => {
  const counts: number[] = []
  store.onUnseen = (count) => counts.push(count)
  store.addBug({ evidence, images: [] }, bug)
  store.addBug({ evidence, images: [] }, bug)
  store.addBug({ evidence, images: [] }, bug)
  store.deleteBugs([2])
  expect(store.visitBugs().map(({ unseen }) => unseen)).toEqual([true, true])
  expect(store.visitBugs().map(({ unseen }) => unseen)).toEqual([false, false])
  expect(counts).toEqual([1, 2, 3, 2, 0])
})

it('exclui só os bugs indicados, com as imagens deles', () => {
  for (let index = 0; index < 4; index++) store.addBug({ evidence, images: [image] }, bug)
  store.deleteBugs([1, 3])
  expect(store.bugs().map(({ id }) => id)).toEqual([4, 2])
  expect([1, 2, 3, 4].map((id) => existsSync(join(dir, 'evidencias', String(id), 'pagina.png')))).toEqual([false, true, false, true])
})

it('agrupa por execução, página, severidade e data', () => {
  const test = { id: 5, name: 'Paga', feature: 'Pagamento', steps: [], message: '', environment: '', example: null }
  const at = (day: number) => new Date(2026, 11, day, 12).toISOString()
  const list: Bug[] = [
    { ...bug, id: 6, createdAt: at(22), origin: { run: 'b', name: 'Mesmo pedido' }, severity: 'baixa' },
    { ...bug, id: 5, createdAt: at(22), severity: 'critica' },
    { ...bug, id: 4, createdAt: at(21), evidence: { ...evidence, test } },
    { ...bug, id: 3, createdAt: at(21), origin: { run: 'a', name: 'Mesmo pedido' } },
    { ...bug, id: 2, createdAt: at(20), evidence: { ...evidence, test, pageUrl: '' } },
    { ...bug, id: 1, createdAt: at(20), origin: { run: 'b', name: 'Mesmo pedido' } },
  ]
  const groups = (by: Parameters<typeof groupBugs>[1]) => groupBugs(list, by).map(({ title, bugs }) => [title, ...bugs.map(({ id }) => id)])
  expect(groups('execucao')).toEqual([['Agente: Mesmo pedido', 6, 1], ['Relatos de 22/12/2026', 5], ['Teste: Paga', 4, 2], ['Agente: Mesmo pedido', 3]])
  // O endereço agrupa sem os parâmetros, que podem ter dados sigilosos.
  expect(groups('pagina')).toEqual([['app.test/pagar', 6, 5, 4, 3, 1], ['Sem página', 2]])
  expect(groups('severidade')).toEqual([['Crítica', 5], ['Alta', 4, 3, 2, 1], ['Baixa', 6]])
  expect(groups('data')).toEqual([['22/12/2026', 6, 5], ['21/12/2026', 4, 3], ['20/12/2026', 2, 1]])
  expect(groupBugs([], 'execucao')).toEqual([])
})

it('a origem e as APIs acompanham o perfil, e o importado conta como visto', () => {
  store.addBug({ evidence: withApis, images: [] }, bug, { origin })
  const file = exportProfile(store)
  for (const secret of SECRETS) expect(strFromU8(unzipSync(file)['perfil.json']!)).not.toContain(secret)
  const other = new Store(folder())
  importProfile(other, file)
  expect(other.unseenBugs()).toBe(0)
  expect(other.bug(1).origin?.run).toBe('execucao-1')
  expect(other.bug(1).evidence.apis).toMatchObject([{ method: 'POST', status: 500 }])
  other.close()

  const files = unzipSync(file)
  const data = JSON.parse(strFromU8(files['perfil.json']!))
  delete data.bugs[0].origin
  delete data.bugs[0].evidence.apis
  const older = new Store(folder())
  importProfile(older, zipSync({ ...files, 'perfil.json': strToU8(JSON.stringify(data)) }))
  expect(older.bug(1).origin).toBeNull()
  older.close()
})

it('as APIs do elemento saem mascaradas no Markdown e no pedido à IA, sem tirar o resto da evidência', () => {
  const text = bugToMarkdown({ ...bug, evidence: withApis }, true)
  expect(text).toContain('## APIs acionadas pelo elemento')
  expect(text).toContain('- Status: 500 Internal Server Error')
  const big = { ...evidence.request!, responseBody: 'x'.repeat(60_000) }
  const huge = { ...withApis, apis: [big, big, { ...big, url: 'https://app.test/api/ultima' }] }
  const prompt = buildPrompt('nota', huge, true)
  expect(prompt).toContain('erro do console')
  expect(prompt).toContain('https://app.test/api/ultima')
  for (const secret of SECRETS) {
    expect(text).not.toContain(secret)
    expect(prompt).not.toContain(secret)
  }
})
