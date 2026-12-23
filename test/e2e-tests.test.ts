import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { ExampleSystem } from './system'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const system = new ExampleSystem()
const sentinel = new TestApp('return {}')
const reportFile = join(sentinel.dir, 'relatorio.html')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const dots = (kind: string) => ui.locator(`.bug-list .badge.${kind}`).count()

beforeAll(async () => {
  await system.start()
  const store = new Store(join(sentinel.dir, 'dados'))
  const add = (feature: string, name: string, value: string) =>
    store.addTest({ feature, name, viewport: null, steps: [{ action: 'abrir', url: `${system.origin}/login` }, { action: 'ver-texto', value }] })
  add('Acesso', 'Mostra o login', 'E-mail')
  add('Acesso', 'Mostra o botão', 'Texto errado')
  add('Conta', 'Mostra a senha', 'Senha')
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, reportFile)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('executa só a funcionalidade escolhida e diz o que falhou', async () => {
  await button('Testes').click()
  await ui.getByLabel('Funcionalidade').selectOption('Acesso')
  await button('Executar 2 testes').click()
  await ui.getByText('1 de 2 falharam: Mostra o botão.').waitFor({ timeout: 15_000 })
  await vi.waitFor(async () => expect([await dots('ok'), await dots('erro')]).toEqual([1, 1]))
  await ui.getByLabel('Funcionalidade').selectOption('')
  expect([await dots('ok'), await dots('erro')]).toEqual([1, 1])
})

it('exporta o relatório que qualquer navegador abre', async () => {
  await button('Relatório').click()
  await ui.getByText('Relatório salvo em').waitFor()
  const html = readFileSync(reportFile, 'utf8')
  expect(html).toContain('O texto &#34;Texto errado&#34; não apareceu')
  // Aberto em uma janela à parte, para conferir a aparência.
  if (process.env['SHOTS_DIR']) {
    const { chromium } = await import('playwright-core')
    const browser = await chromium.launch({ executablePath: process.env['SENTINELQA_CHROME']! })
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } })
    await page.goto(`file://${reportFile}`)
    await page.screenshot({ path: join(process.env['SHOTS_DIR'], 'relatorio.png') })
    await browser.close()
  }
})

it('edita, acrescenta e reordena passos, e o teste corrigido passa', async () => {
  await ui.getByRole('button', { name: /Mostra o botão/ }).click()
  await button('Editar passos').click()
  await sentinel.openStep('vejo o texto')
  await ui.getByLabel('Texto que aparece').fill('')
  // O aviso abre o passo que está errado.
  await sentinel.openStep('abro')
  await button('Salvar teste').click()
  await ui.getByText('Passo 2: informe o texto.').waitFor()
  await ui.getByLabel('Texto que aparece').fill('Entrar')
  await sentinel.addStep('Mais', 'Fazer uma requisição à API')
  await ui.getByLabel('Endereço da requisição').fill('/api/saude')
  await ui.getByLabel('A resposta contém').fill('ativo')
  await sentinel.addStep('Mais', 'Verificar o endereço')
  await ui.getByLabel('O endereço contém').fill('/login')
  await sentinel.menu('Opções do passo 4', 'Subir')
  await sentinel.uiShot('editar-passos')
  await sentinel.menu('Opções do passo 4', 'Duplicar')
  await sentinel.menu('Opções do passo 5', 'Tirar')
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo.').waitFor()
  expect((await ui.locator('.steps li:not(.heading)').allInnerTexts()).slice(1)).toEqual([
    'Então vejo o texto "Entrar"',
    'E o endereço contém "/login"',
    'E a requisição GET "/api/saude" retorna 200 e contém "ativo"',
  ])
  await button('Executar').click()
  await vi.waitFor(async () => expect(await dots('ok')).toBe(2), 10_000)
})

it('no horário agendado, executa sozinho e avisa', async () => {
  await sentinel.runOptions()
  await ui.getByText('Agendamento: desligado').click()
  const soon = new Date(Date.now() + 2 * 60_000)
  await ui.getByLabel('Horário').fill(soon.toTimeString().slice(0, 5))
  for (const day of ['Sábado', 'Domingo']) await button(day).click()
  await ui.getByLabel('Testes agendados').selectOption('Conta')
  await ui.getByLabel('Executar nestes dias').click()
  await vi.waitFor(async () => expect(await ui.locator('.schedule summary').innerText()).toMatch(/\d\d:\d\d/))
  await sentinel.uiShot('agendamento')
  await button('Bugs').click()
  // Adianta o relógio do aplicativo em vez de esperar.
  await sentinel.app.evaluate(() => {
    const Real = Date
    globalThis.Date = class extends Real {
      constructor(...args: any[]) {
        super(...((args.length ? args : [Real.now() + 2 * 60_000]) as [number]))
      }
    } as DateConstructor
  })
  await ui.getByText('Execução agendada: O teste passou.').waitFor({ timeout: 25_000 })
  await button('Testes').click()
  await vi.waitFor(async () => expect(await dots('ok')).toBe(3))
  expect(sentinel.errors).toEqual([])
}, 40_000)
