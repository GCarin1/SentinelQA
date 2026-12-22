import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Store } from '../src/main/store'
import { testReport } from '../src/shared/report'

const failed = { startedAt: '2026-12-22T12:00:00Z', durationMs: 10, ok: false, failedStep: 1, message: 'Não apareceu.', browser: 'chrome' as const, environment: 'Produção' }
const image = Buffer.from('jpeg')
let store: Store
let id: number

beforeEach(() => {
  store = new Store(mkdtempSync(join(tmpdir(), 'falha-')))
  id = store.addTest({ feature: 'A', name: 'B', viewport: null, steps: [{ action: 'abrir', url: 'https://a.com' }, { action: 'ver-texto', value: 'x' }] }).id
  store.updateTest(id, { lastRun: failed }, image)
})
afterEach(() => store.close())

it('guarda a captura até o resultado mudar', () => {
  expect(store.failureImage(id)).toEqual(image)
  store.updateTest(id, { name: 'Outro nome' })
  expect(store.failureImage(id)).toEqual(image)
  store.updateTest(id, { lastRun: { ...failed, ok: true, failedStep: null } })
  expect(store.failureImage(id)).toBeNull()
})

it('apaga a captura junto com o teste ou com a edição dos passos', () => {
  store.updateTest(id, { steps: [], lastRun: null })
  expect(store.failureImage(id)).toBeNull()
  store.updateTest(id, { lastRun: failed }, image)
  store.deleteTest(id)
  expect(store.failureImage(id)).toBeNull()
})

it('guarda o vídeo da falha e o apaga quando o teste passa, é editado ou é excluído', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'video-')), 'x.webm')
  writeFileSync(file, 'webm')
  const fail = () => store.updateTest(id, { lastRun: failed }, image, file)
  fail()
  store.updateTest(id, { name: 'Outro nome' })
  expect(store.failureVideo(id)?.toString()).toBe('webm')
  store.updateTest(id, { lastRun: { ...failed, ok: true, failedStep: null } })
  expect(store.failureVideo(id)).toBeNull()
  fail()
  store.updateTest(id, { steps: [], lastRun: null })
  expect(store.failureVideo(id)).toBeNull()
  fail()
  store.deleteTest(id)
  expect(store.failureVideo(id)).toBeNull()
})

it('mantém o resultado quando o vídeo não pode ser guardado', () => {
  store.updateTest(id, { lastRun: failed }, image, '/nao/existe.webm')
  expect(store.test(id).lastRun).toEqual(failed)
  expect(store.failureVideo(id)).toBeNull()
})

it('leva a captura e o ambiente no relatório, dentro do próprio arquivo', () => {
  const html = testReport(store.tests(), false, (test) => store.failureImage(test)!.toString('base64'))
  expect(html).toContain(`src="data:image/jpeg;base64,${image.toString('base64')}"`)
  expect(html).toContain('Chrome, Produção, 0,0 s')
  expect(html).not.toMatch(/src="(?!data:)/)
})
