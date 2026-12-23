import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { exportTest } from '../src/main/exporter'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { checkSteps } from '../src/shared/editing'
import { describeLocator } from '../src/shared/locators'
import { isAppTest } from '../src/shared/methods'
import { addRecorded, type Recorded } from '../src/shared/recording'
import { proposeScreens } from '../src/shared/screens'
import { describeBatch } from '../src/shared/schedule'
import { testReport } from '../src/shared/report'
import { gherkinLines, type Step } from '../src/shared/steps'

const cart = { label: 'Ver carrinho', selectors: ['app-id=exemplo.loja:id/carrinho'] }
const field = { label: 'Senha', selectors: ['app-id=exemplo.loja:id/senha'] }
const steps: Step[] = [
  { action: 'abrir-app', app: 'exemplo.loja' },
  { action: 'tocar', target: cart },
  { action: 'preencher', target: field, value: 'segredo-9', secret: true },
  { action: 'segurar', target: { label: 'Item 3', selectors: ['app-texto=android.widget.TextView|Item 3'] } },
  { action: 'voltar-tela' },
  { action: 'ver-texto', value: 'Produtos' },
]
const saved = (store: Store, own = steps) => store.addTest({ feature: 'Compra', name: 'Abre o carrinho', steps: own, viewport: { width: 360, height: 720 } })

describe('passos de aplicativo', () => {
  it('aparecem em português no Gherkin, sem a senha', () => {
    expect(gherkinLines(steps)).toEqual([
      'Dado que abro o aplicativo "exemplo.loja"',
      'Quando toco em "Ver carrinho"',
      'E preencho "Senha" com a senha de teste',
      'E seguro "Item 3"',
      'E volto para a tela anterior',
      'Então vejo o texto "Produtos"',
    ])
  })

  it('não se misturam com os de site', () => {
    expect(checkSteps(steps)).toEqual(steps)
    const wrong = (extra: Step) => () => checkSteps([...steps, extra])
    expect(wrong({ action: 'abrir', url: 'https://exemplo.com' })).toThrow('Passo 7: não funciona em um teste de aplicativo.')
    expect(wrong({ action: 'preencher', target: { label: 'Nome', selectors: ['#nome'] }, value: 'a' })).toThrow('Passo 7')
    expect(() => checkSteps([{ action: 'abrir', url: 'https://exemplo.com' }, { action: 'ver-texto', value: 'a' }, { action: 'tocar', target: cart }])).toThrow('O primeiro passo precisa abrir o aplicativo.')
    expect(() => checkSteps([{ action: 'abrir', url: 'https://exemplo.com' }, { action: 'preencher', target: field, value: 'a' }])).toThrow('O primeiro passo precisa abrir o aplicativo.')
    expect(() => checkSteps([{ action: 'abrir-app', app: 'loja; reboot' }, { action: 'ver-texto', value: 'a' }])).toThrow('Passo 1')
  })

  it('são exportados só em Gherkin e voltam com o perfil, sem a senha', () => {
    const store = new Store(mkdtempSync(join(tmpdir(), 'sentinel-app-')))
    const { id } = saved(store)
    const folder = mkdtempSync(join(tmpdir(), 'sentinel-export-'))
    exportTest(store, id, folder)
    const files = readdirSync(folder)
    expect(files).toHaveLength(1)
    expect(files[0]).toMatch(/\.feature$/)
    expect(readFileSync(join(folder, files[0]!), 'utf8')).not.toContain('segredo-9')

    const profile = exportProfile(store)
    const names = Object.keys(unzipSync(profile))
    expect(names.filter((name) => name.startsWith('testes/'))).toEqual([expect.stringMatching(/\.feature$/)])
    const other = new Store(mkdtempSync(join(tmpdir(), 'sentinel-app-')))
    expect(importProfile(other, profile).summary.tests).toBe(1)
    const [back] = other.tests()
    expect(back!.steps).toEqual(steps.map((step) => (step.action === 'preencher' ? { ...step, value: '' } : step)))
    expect(isAppTest(back!, [])).toBe(true)
    store.close()
    other.close()
  })

  it('não viram telas de site nem pedem navegador no relatório', () => {
    const store = new Store(mkdtempSync(join(tmpdir(), 'sentinel-app-')))
    const { id } = saved(store)
    expect(proposeScreens(store.tests(), [], [])).toEqual([])
    const lastRun = { startedAt: new Date().toISOString(), durationMs: 1000, ok: true, failedStep: null, message: null, browser: null, device: 'Nimbo X2, Android 15' }
    store.updateTest(id, { lastRun })
    expect(testReport(store.tests(), false, () => null)).toContain('Nimbo X2, Android 15')
    store.close()
  })
})

describe('gravação no aplicativo', () => {
  const record = (...events: Exclude<Recorded, { type: 'aviso' }>[]) => events.reduce(addRecorded, [] as Step[])

  it('junta o toque no campo com o que foi digitado e põe a rolagem antes do elemento', () => {
    expect(record({ type: 'tocar', target: field, scrolled: true }, { type: 'preencher', target: field, value: 'a', secret: false }, { type: 'preencher', target: field, value: 'ab', secret: false })).toEqual([
      { action: 'rolar-ate', target: field },
      { action: 'preencher', target: field, value: 'ab' },
    ])
  })

  it('diz como o elemento é achado, e avisa quando só a posição serve', () => {
    expect(describeLocator(cart.selectors[0]!)).toMatchObject({ how: 'Identificador', detail: 'exemplo.loja:id/carrinho', fragile: false })
    expect(describeLocator('app-texto=android.widget.TextView|Item | 3')).toMatchObject({ how: 'Texto', detail: '"Item | 3"', fragile: false })
    expect(describeLocator('app-ponto=500|250').fragile).toBe(true)
  })
})

it('sem celular, o resumo do grupo separa o que não rodou do que falhou', () => {
  const skipped = { count: 3, reason: 'Nenhum aparelho conectado.' }
  expect(describeBatch({ passed: 0, failed: [], skipped })).toBe('Nenhum aparelho conectado. 3 testes de aplicativo não foram executados.')
  expect(describeBatch({ passed: 2, failed: [], skipped: { ...skipped, count: 1 } })).toBe('Os 2 testes passaram. Nenhum aparelho conectado. 1 teste de aplicativo não foi executado.')
})
