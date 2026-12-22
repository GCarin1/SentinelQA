import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Driver } from '../src/main/driver'
import { Store } from '../src/main/store'
import { checkLeaf } from '../src/shared/editing'
import { toPlaywright } from '../src/shared/steps'
import { compareImages, percentText } from '../src/shared/visual'

const solid = (value: number, points = 100) => ({ width: 10, height: points / 10, data: new Uint8Array(points * 4).fill(value) })

it('mede quanto da tela mudou e ignora a variação da suavização', () => {
  const before = solid(100)
  expect(compareImages(before, solid(110)).ratio).toBe(0)
  const after = solid(100)
  after.data.fill(255, 0, 8)
  const { ratio, diff } = compareImages(before, after)
  expect(ratio).toBe(0.02)
  expect([...diff.slice(0, 4)]).toEqual([60, 60, 200, 255])
  expect(() => compareImages(before, solid(100, 200))).toThrow('tamanhos diferentes')
  expect([percentText(0.001), percentText(0.257)]).toEqual(['0,1%', '25,7%'])
})

it('guarda a tela à espera de aprovação, e aprovar passa a atual a referência', () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'telas-')))
  store.addTest({ feature: 'F', name: 'N', steps: [{ action: 'abrir', url: 'https://a.test' }], viewport: null })
  const image = (text: string) => Buffer.from(text)
  store.saveScreen(1, { key: 'k', label: 'Início', current: image('um'), difference: null })
  expect(store.screenChanges(1)).toMatchObject([{ key: 'k', label: 'Início', approved: null, difference: null }])
  store.approveScreen(1, 'k')
  expect(store.approvedScreen(1, 'k')).toEqual(image('um'))
  expect(store.screenChanges(1)).toEqual([])
  expect(() => store.approveScreen(1, 'k')).toThrow('não está mais à espera')
  expect(() => store.approveScreen(1, '../../fora')).toThrow('não está mais à espera')
  // Uma nova execução descarta a pendência anterior e mantém a aprovada.
  store.saveScreen(1, { key: 'k', label: 'Início', current: image('dois'), difference: image('dif') })
  store.updateTest(1, { lastRun: null })
  expect([store.screenChanges(1), store.approvedScreen(1, 'k')]).toEqual([[], image('um')])
  store.deleteTest(1)
  expect(existsSync(join(store['dir'] as string, 'telas', '1'))).toBe(false)
  store.close()
})

it('confere o passo e só compara na execução de um teste salvo', async () => {
  const step = { action: 'ver-tela' as const, name: ' Início ', tolerance: 1, ignore: ['.hora', ' '] }
  expect(checkLeaf(step, 0)).toEqual({ action: 'ver-tela', name: 'Início', tolerance: 1, ignore: ['.hora'] })
  expect(() => checkLeaf({ ...step, tolerance: 101 }, 0)).toThrow('0 a 100%')
  expect(() => checkLeaf({ ...step, name: '' }, 0)).toThrow('nome')
  await expect(new Driver({} as never).perform(step, new AbortController().signal)).rejects.toThrow('teste salvo')
  expect(toPlaywright({ feature: 'F', name: 'N', viewport: null, steps: [checkLeaf(step, 0)] })).toContain('toHaveScreenshot("Início.png", { maxDiffPixelRatio: 0.01, mask: [page.locator(".hora")] })')
})
