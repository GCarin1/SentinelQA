import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, vi } from 'vitest'
import { Automation } from '../src/main/automation'
import { Store } from '../src/main/store'
import type { Step } from '../src/shared/steps'

const steps: Step[] = [{ action: 'abrir', url: 'https://a.com/<id>' }]

it('executa só os testes pedidos e ignora os que foram excluídos', async () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'grupo-')))
  const ids = ['A', 'B', 'C'].map((name) => store.addTest({ feature: 'F', name, steps, viewport: null }).id)
  const automation = new Automation({} as never, store, () => {}, () => ({}) as never)
  const run = vi.spyOn(automation, 'runTest').mockImplementation(async (id) => ({ ...store.test(id), lastRun: { ok: id === ids[0] } as never }))
  store.deleteTest(ids[1]!)
  expect(await automation.runTests(ids.map((id) => ({ id })))).toEqual({ passed: 1, failed: ['C'] })
  expect(run.mock.calls.map(([id]) => id)).toEqual([ids[0], ids[2]])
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
