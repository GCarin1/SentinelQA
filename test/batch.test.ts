import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, vi } from 'vitest'
import { Automation } from '../src/main/automation'
import { Store } from '../src/main/store'
import { describeBatch } from '../src/shared/schedule'
import type { Step } from '../src/shared/steps'

const steps: Step[] = [{ action: 'abrir', url: 'https://a.com/<id>' }]

it('executa só os testes pedidos e ignora os que foram excluídos', async () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'grupo-')))
  const ids = ['A', 'B', 'C'].map((name) => store.addTest({ feature: 'F', name, steps, viewport: null }).id)
  const automation = new Automation({} as never, store, () => {}, () => ({}) as never)
  const run = vi.spyOn(automation, 'runTest').mockImplementation(async (id) => ({ ...store.test(id), lastRun: { ok: id === ids[0] } as never }))
  store.deleteTest(ids[1]!)
  expect(await automation.runTests(ids.map((id) => ({ id })))).toEqual({ passed: 1, failed: ['C'], failedIds: [ids[2]] })
  expect(run.mock.calls.map(([id]) => id)).toEqual([ids[0], ids[2]])
  store.close()
})

it('roda ao mesmo tempo só o número escolhido e informa o andamento', async () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'grupo-')))
  const ids = Array.from({ length: 5 }, (_, index) => store.addTest({ feature: 'F', name: `T${index}`, steps, viewport: null }).id)
  const seen: unknown[] = []
  const automation = new Automation({} as never, store, (event, payload) => void (event === 'batch' && seen.push(payload)), () => ({}) as never)
  let now = 0
  let most = 0
  vi.spyOn(automation, 'runTest').mockImplementation(async (id) => {
    most = Math.max(most, ++now)
    await new Promise((resolve) => setTimeout(resolve, 5))
    now--
    return { ...store.test(id), lastRun: { ok: id !== ids[0] } as never }
  })
  const run = async (patch: Parameters<Store['saveSettings']>[0]) => {
    most = 0
    store.saveSettings(patch)
    await automation.runTests(ids.map((id) => ({ id })))
    return most
  }
  expect(await run({ testBrowser: 'chrome', testParallel: 2 })).toBe(2)
  expect(seen[0]).toEqual({ total: 5, done: 0, failed: 0 })
  expect(seen.slice(-2)).toEqual([{ total: 5, done: 5, failed: 1 }, null])
  expect(await run({ testParallel: 4 })).toBe(4)
  // Um perfil importado pode trazer um número fora do limite.
  expect(await run({ testParallel: 0 })).toBe(1)
  expect(await run({ testParallel: 99 })).toBe(5)
  expect(await run({ testBrowser: 'embutido', testParallel: 4 })).toBe(1)
  store.close()
})

it('guarda a tabela de exemplos, inclusive em um banco de versão anterior', () => {
  const dir = mkdtempSync(join(tmpdir(), 'exemplos-'))
  new Store(dir).close()
  const old = new DatabaseSync(join(dir, 'sentinelqa.db'))
  old.exec("ALTER TABLE tests DROP COLUMN examples; INSERT INTO tests (feature, name, steps, viewport, created_at) VALUES ('F', 'Antigo', '[]', 'null', '')")
  old.close()
  const store = new Store(dir)
  expect(store.tests()[0]).toMatchObject({ name: 'Antigo', examples: null })
  const examples = { columns: ['id'], rows: [['1'], ['2']] }
  const { id } = store.addTest({ feature: 'F', name: 'Novo', steps, examples, viewport: null })
  store.updateTest(id, { name: 'Outro' })
  expect(store.test(id)).toMatchObject({ name: 'Outro', examples })
  store.close()
})

it('um teste sem o dado preenchido não para os outros, e o resultado diz qual é', async () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'grupo-')))
  store.saveSettings({ testBrowser: 'chrome', testParallel: 1, data: [{ name: 'PALAVRA', value: '', secret: true }] })
  const add = (name: string, value: string) => store.addTest({ feature: 'F', name, steps: [{ action: 'ver-texto', value }], viewport: null }).id
  const ids = [add('Sem dado', '<PALAVRA>'), add('Passa', 'Olá')]
  const automation = new Automation({} as never, store, () => {}, () => ({}) as never)
  const real = automation.runTest.bind(automation)
  vi.spyOn(automation, 'runTest').mockImplementation(async (id) => (id === ids[0] ? real(id) : { ...store.test(id), lastRun: { ok: true } as never }))
  const result = await automation.runTests(ids.map((id) => ({ id })))
  expect(result).toMatchObject({ passed: 1, failed: [], blocked: [{ name: 'Sem dado' }] })
  expect(describeBatch(result)).toMatch(/^O teste passou\. 1 não começou: Sem dado\. Preencha o dado PALAVRA/)
  store.close()
})
