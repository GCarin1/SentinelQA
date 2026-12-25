import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { Shop } from './shop'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const shop = new Shop()
const sentinel = new TestApp('return {}')
const har = join(sentinel.dir, 'requisicoes.har')
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: true })
const rows = () => ui.locator('.network tr')
const counter = () => ui.locator('.filters .count').innerText()
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(
    ({ webContents }, [script, base]) =>
      webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(base!))!.executeJavaScript(script!),
    [code, shop.origin],
  )
const list = () => inSite<string>('lista.textContent')
const clipboard = () => sentinel.app.evaluate(({ clipboard }) => clipboard.readText())

beforeAll(async () => {
  await shop.start()
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, har)
  await ui.getByLabel('Endereço').fill(shop.origin)
  await ui.getByLabel('Endereço').press('Enter')
  await vi.waitFor(async () => expect(await list()).toBe('Caneta'), 10_000)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  shop.stop()
}, 20_000)

it('mostra só as APIs e filtra por endereço, método, status e duração', async () => {
  await expect.poll(() => rows().count()).toBe(1)
  expect(await rows().innerText()).toContain('/api/pedidos')
  expect(await counter()).toMatch(/^1 de [4-9]$/)
  await button('Só APIs').click()
  await expect.poll(() => rows().count()).toBeGreaterThan(3)
  await ui.getByLabel('Buscar requisições').fill('LOGO')
  await expect.poll(() => rows().count()).toBe(1)
  await ui.getByLabel('Status').selectOption('5xx, erro do servidor')
  await ui.getByText('Nenhuma requisição com estes filtros.').waitFor()
  await ui.getByLabel('Status').selectOption('4xx, erro do pedido')
  await expect.poll(() => rows().count()).toBe(1)
  await sentinel.shot('rede-filtros')
  await button('Limpar filtros').click()
  await expect.poll(() => rows().count()).toBeGreaterThan(3)
  await ui.getByLabel('Duração').selectOption('3 s ou mais')
  await expect.poll(() => rows().count()).toBe(0)
  await ui.getByLabel('Duração').selectOption('Qualquer duração')
  await button('Só APIs').click()
  await expect.poll(() => rows().count()).toBe(1)
  // O filtro volta na próxima vez que o aplicativo abrir.
  expect((await ui.evaluate(() => window.sentinel.getSettings())).networkFilter).toMatchObject({ api: true, slow: 0 })
})

it('mostra a chamada inteira, copia como cURL e exporta em HAR sem segredos', async () => {
  await rows().first().click()
  const detail = ui.locator('.network .detail')
  await detail.getByText('"nome": "Caneta"').waitFor()
  await detail.getByText('X-Loja: 7').waitFor()
  await sentinel.shot('rede-detalhe')
  await button('Copiar: Resposta').click()
  await expect.poll(clipboard).toContain('"total": 1')
  await button('Copiar cURL').click()
  await expect.poll(clipboard).toContain('curl -X GET')
  expect(await clipboard()).toContain('X-Loja: 7')
  await button('Exportar requisições').click()
  await ui.getByText('Requisições salvas em').waitFor()
  const file = readFileSync(har, 'utf8')
  expect(JSON.parse(file).log.entries).toHaveLength(1)
  for (const text of [file, await clipboard()]) expect(text).not.toMatch(/segredo-url|segredo-header|ana@empresa/)
})

it('cria o teste da requisição, que confere campos e passa sem mostrar a credencial', async () => {
  await button('Criar teste').click()
  await ui.getByRole('heading', { name: 'GET /api/pedidos retorna 200' }).waitFor()
  await button('Editar passos').click()
  await sentinel.openStep('a requisição GET')
  await button('Acrescentar campo').click()
  await ui.getByLabel('Campo 1', { exact: true }).fill('itens[0].nome')
  await ui.getByLabel('Valor esperado 1').fill('Lápis')
  await sentinel.uiShot('passo-api')
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo.').waitFor()
  expect(await ui.locator('.steps').innerText()).not.toMatch(/segredo-url|segredo-header/)
  shop.calls = []
  await button('Executar').click()
  await ui.getByText('O campo itens[0].nome é "Caneta", e o esperado era "Lápis".').first().waitFor()
  expect(shop.calls.at(-1)).toEqual({ authorization: 'Bearer segredo-header', shop: '7' })
  await button('Editar passos').click()
  await sentinel.openStep('a requisição GET')
  await ui.getByLabel('Valor esperado 1').fill('Caneta')
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo.').first().waitFor()
  await button('Executar').click()
  await ui.locator('.detail-head .badge.ok').waitFor()
})

it('simula respostas na página e volta às reais', async () => {
  await button('Navegador').click()
  await expect.poll(list).toBe('Caneta')
  const simulate = async (preset: string, expected: string) => {
    await ui.locator('.network tr', { hasText: '/api/pedidos' }).first().click()
    await button('Simular').click()
    await button(preset).click()
    await ui.getByRole('group', { name: 'Simulações ligadas' }).waitFor()
    await inSite('buscar.click()')
    await expect.poll(list).toBe(expected)
  }
  await simulate('Erro 500', 'Tente de novo mais tarde')
  await sentinel.shot('simulacao')
  await expect.poll(() => rows().first().innerText()).toMatch(/500[\s\S]*Simulada/)
  await rows().first().click()
  await ui.locator('.detail').getByText('Simulada pelo SentinelQA').waitFor()
  await button('Criar teste').click()
  await ui.getByText('Esta resposta foi simulada.').waitFor()
  await rows().first().click()
  // Mesmo pedida sobre uma resposta simulada, a versão vazia sai da última resposta do sistema.
  await simulate('Vazia', 'Nenhum pedido ainda')
  // A regra nova substitui a anterior do mesmo endereço.
  expect(await ui.locator('.simulations li').count()).toBe(1)
  await button('Voltar às respostas reais').click()
  await expect.poll(() => ui.locator('.simulations').count()).toBe(0)
  await inSite('buscar.click()')
  await expect.poll(list).toBe('Caneta')
})

it('um teste com simulação roda igual no embutido e no Chrome, e não herda a da pessoa', async () => {
  await ui.evaluate((origin) => window.sentinel.setSimulations([{ method: '', url: origin, effect: 'sem-conexao' }]), shop.origin)
  await button('Testes').click()
  await button('Editar passos').click()
  await sentinel.addStep('Mais', 'Simular a resposta de uma API')
  await ui.getByLabel('O endereço da API contém').fill('/api/pedidos')
  await sentinel.menu('Opções do passo 3', 'Subir')
  await sentinel.menu('Opções do passo 2', 'Subir')
  await sentinel.openStep('a requisição GET')
  await sentinel.addStep('Conferência', 'Um texto aparece')
  await ui.getByLabel('Texto que aparece').fill('Tente de novo mais tarde')
  await sentinel.uiShot('passo-simular')
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo.').waitFor()
  for (const browser of ['embutido', 'chrome'] as const) {
    await ui.evaluate((testBrowser) => window.sentinel.setSettings({ testBrowser, testWindow: false }), browser)
    // A chamada direta do teste continua indo ao servidor.
    const result = await ui.evaluate(async () => (await window.sentinel.runTest(1)).lastRun)
    expect(result).toMatchObject({ ok: true, browser })
  }
  await button('Navegador').click()
  await ui.getByRole('group', { name: 'Simulações ligadas' }).waitFor()
  await inSite('buscar.click()')
  await expect.poll(list).toBe('Tente de novo mais tarde')
  await button('Voltar às respostas reais').click()
})

it('uma chamada simulada para outro servidor também funciona', async () => {
  await ui.evaluate(() => window.sentinel.setSimulations([{ method: 'PUT', url: 'https://outro.exemplo/x', effect: 'resposta', status: 200, body: '{"ok":true}' }]))
  const answer = await inSite(`fetch('https://outro.exemplo/x', { method: 'PUT', headers: { 'X-Teste': '1', 'Content-Type': 'application/json' }, body: '{}' }).then((r) => r.text(), (e) => 'ERRO ' + e.message)`)
  expect(answer).toBe('{"ok":true}')
  await ui.evaluate(() => window.sentinel.setSimulations([]))
})

it('filtra as mensagens do console', async () => {
  await button(/^Console/).click()
  await ui.getByLabel('Buscar no console').fill('cobranca')
  await expect.poll(() => ui.locator('.console li.error').count()).toBeGreaterThan(0)
  await ui.getByLabel('Tipo de mensagem').selectOption('Avisos')
  await ui.getByText('Nenhuma mensagem com este filtro.').waitFor()
  await sentinel.shot('console-filtro')
  expect(sentinel.errors).toEqual([])
})

it('guarda um valor da resposta e o usa no passo seguinte', async () => {
  await button(/^Rede/).click()
  await inSite('buscar.click()')
  // As outras linhas são de respostas simuladas.
  await rows().filter({ hasText: 'Fetch' }).first().click()
  await button('Criar teste').click()
  await ui.getByRole('heading', { name: 'GET /api/pedidos retorna 200' }).waitFor()
  await button('Editar passos').click()
  await sentinel.openStep('a requisição GET')
  await button('Acrescentar valor guardado').click()
  await ui.getByLabel('Nome 1', { exact: true }).fill('produto')
  await ui.getByLabel('Campo que guarda 1').fill('itens[0].nome')
  await sentinel.uiShot('passo-api-guarda')
  await sentinel.addStep('Conferência', 'Um texto aparece')
  await ui.getByLabel('Texto que aparece').fill('<produto>')
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo.').first().waitFor()
  expect(await ui.locator('.steps').innerText()).toContain('e guardo o campo itens[0].nome como "produto"')
  await button('Executar').click()
  await ui.locator('.detail-head .badge.ok').waitFor()
  await button('Editar passos').click()
  await sentinel.openStep('a requisição GET')
  await ui.getByLabel('Campo que guarda 1').fill('itens[0].codigo')
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo.').first().waitFor()
  await button('Executar').click()
  await ui.getByText('A resposta não tem o campo itens[0].codigo.').first().waitFor()
})
