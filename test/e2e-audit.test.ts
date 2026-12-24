import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'
const sentinel = new TestApp(`Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500); return { mensagem: 'Pronto.', acoes: [], concluido: true }`)
let ui: TestApp['ui']
let server: Server
let origin = ''
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const dialog = () => ui.locator('dialog[open]')
const size = (width: number, height: number) => sentinel.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!), [width, height])
/** O que passa da largura do lugar em que está. */
const overflowing = () =>
  ui.evaluate(() => [document.documentElement, ...document.querySelectorAll<HTMLElement>('main, main .scroll, .register-head, .logs')].filter((item) => item.scrollWidth > item.clientWidth + 1).map((item) => item.className || item.tagName))
const inside = async (locator: ReturnType<typeof button>) => {
  const box = (await locator.boundingBox())!
  const [width, height] = await ui.evaluate(() => [innerWidth, innerHeight] as const)
  return box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height
}

beforeAll(async () => {
  server = createServer((_request, response) => response.setHeader('content-type', 'text/html').end('<h1>Carrinho</h1>')).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  for (let at = 1; at <= 4; at++)
    await api('saveTest', { id: null, feature: at % 2 ? 'Autenticação e recuperação de acesso' : 'Pagamento', name: `Recusa o cupom ${at} depois do prazo e mostra a data em que ele deixou de valer`, folder: '', tags: ['regressão'], covers: [], examples: null, steps: [{ action: 'abrir', url: origin }, { action: 'ver-texto', value: 'Carrinho' }] })
}, 40_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  server.close()
}, 20_000)

it('na menor janela, nada passa da largura e a ação principal está à vista', async () => {
  await size(1024, 640)
  await button('Testes').first().click()
  await button('Executar todos').waitFor()
  await vi.waitFor(async () => expect(await ui.evaluate(() => innerWidth)).toBeLessThanOrEqual(1024))
  expect(await overflowing()).toEqual([])
  expect(await inside(button('Executar todos'))).toBe(true)
  const title = ui.locator('.test-row .title').first()
  expect((await title.boundingBox())!.width).toBeGreaterThan(220)
  expect(await title.getAttribute('title')).toContain('deixou de valer')
  await sentinel.uiShot('auditoria-testes-1024')
  await sentinel.openItem(1)
  await ui.getByRole('heading', { name: /cupom 1/ }).waitFor()
  expect((await title.boundingBox())!.width).toBeGreaterThan(150)
  await sentinel.uiShot('auditoria-teste-aberto-1024')
  await ui.keyboard.press('Escape')
  await button('Agente').click()
  await button('Iniciar agente').waitFor()
  expect(await inside(button('Iniciar agente'))).toBe(true)
  expect(await inside(button('Recolher o painel'))).toBe(true)
  await sentinel.uiShot('auditoria-agente-1024')
  await size(1280, 860)
})

it('Ctrl+F vai para a busca, e excluir um teste confirma e leva ao vizinho', async () => {
  await button('Testes').first().click()
  await button('Executar todos').waitFor()
  await ui.keyboard.press('Control+f')
  expect(await ui.evaluate(() => document.activeElement!.getAttribute('aria-label'))).toBe('Buscar testes')
  await sentinel.openItem(4)
  await sentinel.more('Excluir')
  await dialog().getByRole('button', { name: 'Excluir teste' }).click()
  await ui.getByText('Teste excluído.').waitFor()
  await vi.waitFor(async () => expect(await ui.evaluate(() => (document.activeElement as HTMLElement).dataset['row'])).toBe('3'))
})

it('a página que não abre explica o motivo no lugar do site e deixa tentar de novo', async () => {
  const wrong = 'http://127.0.0.1:9/'
  await button('Navegador').click()
  await ui.getByLabel('Endereço').first().fill(wrong)
  await ui.keyboard.press('Enter')
  await ui.getByRole('heading', { name: 'A página não abriu' }).waitFor()
  await ui.getByText('O navegador não abre páginas nesta porta.', { exact: false }).waitFor()
  await ui.getByText(/ERR_UNSAFE_PORT/).waitFor()
  await sentinel.uiShot('auditoria-erro')
  await api('navigate', origin)
  await ui.getByRole('heading', { name: 'A página não abriu' }).waitFor({ state: 'detached' })
})

it('um erro já visto não segue para outra página', async () => {
  await button('Testes').first().click()
  await button('Executar todos').waitFor()
  await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.send('event:notice', { ok: false, text: 'Um erro de antes' }))
  await ui.getByText('Um erro de antes').waitFor()
  await button('Bugs').click()
  await ui.getByText('Um erro de antes').waitFor({ state: 'hidden' })
})

it('uma especificação em edição pergunta antes de se perder, e dois cliques salvam uma vez', async () => {
  await button('Conhecimento').click()
  await button('Escrever').click()
  await ui.getByRole('textbox', { name: 'Título' }).fill('Cupons')
  await ui.getByRole('textbox', { name: 'Conteúdo' }).fill('O cupom vale até o fim do dia.')
  await button('Salvar').dblclick()
  await ui.getByText('Especificação salva.').waitFor()
  await vi.waitFor(async () => expect(await api('listKnowledge')).toHaveLength(1))
  await ui.getByRole('textbox', { name: 'Conteúdo' }).fill('O cupom vale até o meio-dia.')
  await button('Bugs').click()
  await dialog().getByText('Sair sem salvar a especificação?').waitFor()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await button('Nova').click()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  expect(await ui.getByRole('textbox', { name: 'Conteúdo' }).inputValue()).toBe('O cupom vale até o meio-dia.')
  await button('Bugs').click()
  await dialog().getByRole('button', { name: 'Sair sem salvar' }).click()
  await button('Conhecimento').click()
  expect(await ui.getByRole('textbox', { name: 'Conteúdo' }).inputValue()).toBe('O cupom vale até o fim do dia.')
})

it('dois cliques iniciam um agente só', async () => {
  await button('Agente').click()
  await ui.getByLabel('Pedido ao agente').fill(`Em ${origin} confira o título`)
  await sentinel.unfold('.agent-options.agent-browser')
  await ui.getByLabel('Navegador do agente').selectOption({ label: 'Chrome' })
  await button('Iniciar agente').dblclick()
  await vi.waitFor(async () => expect(await ui.locator('.agent-list li').count()).toBeGreaterThan(0), 10_000)
  await ui.waitForTimeout(1500)
  expect(await ui.locator('.agent-list li').count()).toBe(1)
}, 40_000)

it('em Telas, os botões do título ficam na mesma linha', async () => {
  await size(1280, 860)
  await api('saveScreen', { id: '', name: 'Login', url: origin, elements: [] })
  await button('Testes').first().click()
  await button(/^Telas/).click()
  await button('Criar tela pelo site').waitFor()
  await sentinel.uiShot('auditoria-telas-1280')
  const tops = await Promise.all(['Criar tela pelo site', 'Mais'].map(async (name) => (await button(name).first().boundingBox())!.y))
  expect(tops[0]).toBe(tops[1])
  expect(await overflowing()).toEqual([])
  await ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: /^Testes/ }).click()
})

it('fechar o aplicativo com um teste em edição pergunta antes', async () => {
  await sentinel.app.evaluate(() => void ((globalThis as any).asksToClose = true))
  await button('Testes').first().click()
  await sentinel.openItem(1)
  await button('Editar passos').click()
  await ui.getByLabel('Cenário').fill('Nome ainda não salvo')
  const close = () => sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close())
  await close()
  await dialog().getByText('Fechar sem salvar o teste?').waitFor()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  expect(await ui.getByLabel('Cenário').inputValue()).toBe('Nome ainda não salvo')
  await close()
  const closed = sentinel.app.waitForEvent('close', { timeout: 15_000 })
  await dialog().getByRole('button', { name: 'Fechar sem salvar' }).click()
  await closed
  expect(sentinel.errors).toEqual([])
}, 30_000)
