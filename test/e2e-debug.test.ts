import { randomUUID } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import type { Step, TestCase } from '../src/shared/steps'
import { TestApp } from './app'

const SHOP = `<!doctype html><title>Loja</title><h1>Carrinho</h1>
<label>Cupom <input id="cupom"></label><label>Senha <input id="senha" type="password"></label>
<button id="aplicar" onclick="total.textContent = cupom.value === 'PROMO10' ? 'Total: R$ 90,00' : 'Total: R$ 100,00'">Aplicar</button>
<button id="fechar" onclick="aviso.textContent = 'Pedido fechado'">Fechar pedido</button>
<p id="total">Total: R$ 100,00</p><p id="aviso"></p>`

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let server: Server
let origin = ''
let visits = 0

const target = (label: string, selector: string) => ({ label, selectors: [selector] })
const steps = (): Step[] => [
  { action: 'abrir', url: `${origin}/loja` },
  { action: 'preencher', target: target('Cupom', '#cupom'), value: 'ERRADO' },
  { action: 'clicar', target: target('Aplicar', '#aplicar') },
  { action: 'ver-texto', value: 'R$ 90,00' },
]
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const saved = async () => (await api<TestCase[]>('listTests'))[0]!
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const panel = () => ui.getByRole('complementary', { name: 'Depuração' })
const status = () => panel().getByRole('status').first().innerText()
const cards = () => ui.getByRole('list', { name: 'Passos' }).locator(':scope > li:not(.leaving)')
const marks = async () => (await cards().evaluateAll((items) => items.map((item) => /debug-(\w+)/.exec(item.className)?.[1] ?? null)))
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(({ webContents }, [script, host]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(host!))!.executeJavaScript(script!), [code, origin] as const)
const advance = async (text: RegExp) => {
  await panel().getByRole('button', { name: /^(Avançar|Tentar de novo)$/ }).click()
  await expect.poll(status, { timeout: 15_000 }).toMatch(text)
}

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === '/loja') visits++
    response.setHeader('content-type', 'text/html; charset=utf-8').end(SHOP)
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await api('saveTest', { id: null, feature: 'Loja', name: 'Aplica um cupom', folder: '', tags: [], covers: [], examples: null, steps: steps() })
}, 40_000)
afterAll(async () => {
  await sentinel.app?.close()
  server.close()
}, 20_000)

it('abre parado e só avança quando a pessoa pede', async () => {
  await button('Testes').click()
  await sentinel.openItem('Aplica um cupom')
  await button('Depurar').click()
  await expect.poll(status, { timeout: 15_000 }).toBe('Parado antes do passo 1 de 4')
  await ui.waitForTimeout(500)
  expect(visits).toBe(0)
  await advance(/antes do passo 2/)
  expect(visits).toBe(1)
  expect(await marks()).toEqual(['passou', 'proximo', null, null])
  await ui.keyboard.press('F10')
  await expect.poll(status).toMatch(/antes do passo 3/)
  expect(await inSite('cupom.value')).toBe('ERRADO')
  await sentinel.uiShot('depurar-meio')
})

it('uma falha para no passo, e a correção vale sem recomeçar', async () => {
  await panel().getByRole('button', { name: 'Ir até o fim' }).click()
  await expect.poll(status, { timeout: 20_000 }).toMatch(/O passo 4 falhou/)
  expect(await cards().nth(3).innerText()).toContain('R$ 90,00')
  await sentinel.uiShot('depurar-falha')
  // Corrige um passo que já rodou e volta a ele, com a página como está.
  const step = await sentinel.openStep('ERRADO')
  await step.getByRole('textbox', { name: 'Valor' }).fill('PROMO10')
  expect(await marks()).toEqual(['passou', 'mudou', 'passou', 'falhou'])
  await sentinel.menu('Opções do passo 2', 'Continuar a partir daqui')
  await advance(/antes do passo 3/)
  await advance(/antes do passo 4/)
  await advance(/Todos os passos rodaram/)
  expect(await marks()).toEqual(['passou', 'passou', 'passou', 'passou'])
  expect(visits).toBe(1)
})

it('um elemento escolhido na página vira passo no ponto em que parou', async () => {
  if (await cards().locator('[aria-expanded="true"]').count()) await cards().locator('.say[aria-expanded="true"]').click()
  await panel().getByRole('button', { name: 'Pegar elemento' }).click()

  await expect.poll(status).toBe('Clique em um elemento da página')
  const at = await inSite<{ x: number; y: number }>(`(() => { const r = fechar.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  await sentinel.app.evaluate(({ webContents }, [host, { x, y }]) => {
    const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(host))!
    const zoom = 1
    wc.sendInputEvent({ type: 'mouseMove', x: x * zoom, y: y * zoom })
    wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, x: x * zoom, y: y * zoom })
    wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, x: x * zoom, y: y * zoom })
  }, [origin, await scaled(at)] as const)
  await expect.poll(() => cards().count()).toBe(5)
  await expect.poll(status).toMatch(/antes do passo 5 de 5/)
  await advance(/Todos os passos rodaram/)
  expect(await inSite('aviso.textContent')).toBe('Pedido fechado')
})

it('acrescenta uma conferência, tira um passo e salva sem encerrar', async () => {
  await sentinel.addStep('Conferência', 'Um texto aparece')
  await cards().nth(5).getByRole('textbox').fill('Pedido fechado')
  await advance(/Todos os passos rodaram/)
  await sentinel.menu('Opções do passo 4', 'Tirar')
  await expect.poll(() => cards().count()).toBe(5)
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo. A depuração continua de onde parou.').waitFor()
  expect((await saved()).steps.map(({ action }) => action)).toEqual(['abrir', 'preencher', 'clicar', 'clicar', 'ver-texto'])
  expect((await saved()).steps[1]).toMatchObject({ value: 'PROMO10' })
  // Depurar não conta como execução.
  expect((await saved()).lastRun).toBeNull()
  expect(await api('testHistory')).toEqual({})
  expect(await marks()).toEqual(['passou', 'passou', 'passou', 'passou', 'passou'])
  await sentinel.uiShot('depurar-fim')
})

it('pausa um passo que espera, sem marcar falha', async () => {
  await sentinel.addStep('Conferência', 'Um texto aparece')
  await cards().nth(5).getByRole('textbox').fill('Isto nunca aparece')
  await panel().getByRole('button', { name: 'Avançar' }).click()
  await expect.poll(status).toMatch(/Rodando o passo 6/)
  await panel().getByRole('button', { name: 'Pausar' }).click()
  await expect.poll(status).toMatch(/antes do passo 6/)
  await sentinel.menu('Opções do passo 6', 'Tirar')
})

it('a senha do passo não aparece na mensagem da falha', async () => {
  const hidden = randomUUID().slice(0, 12)
  const step = { action: 'ver-valor', target: target('Senha', '#senha'), value: hidden }
  const examples = { columns: ['senha'], rows: [[hidden]] }
  const result = await api<{ ok: boolean; message: string }>('debugStep', { ...step, value: '<senha>' }, examples, 0)
  expect(result.ok).toBe(false)
  expect(result.message).not.toContain(hidden)
})

it('encerrar devolve o navegador, e sair da edição também encerra', async () => {
  await panel().getByRole('button', { name: 'Encerrar' }).click()
  await panel().waitFor({ state: 'detached' })
  await ui.getByRole('complementary', { name: 'Peças do projeto' }).waitFor()
  await button('Depurar').click()
  await expect.poll(status, { timeout: 15_000 }).toMatch(/antes do passo 1/)
  await button('Voltar aos testes').click()
  await expect.poll(() => api<TestCase>('runTest', 1).then(({ lastRun }) => lastRun?.ok, String), { timeout: 30_000 }).toBe(true)
  expect(sentinel.errors).toEqual([])
}, 40_000)

/** A página pode estar reduzida para caber ao lado dos passos. */
async function scaled({ x, y }: { x: number; y: number }) {
  const width = await inSite<number>('innerWidth')
  const shown = (await panel().locator('.stage').boundingBox())!
  const height = await inSite<number>('innerHeight')
  const scale = Math.min(1, shown.width / width, shown.height / height)
  return { x: Math.round(x * scale), y: Math.round(y * scale) }
}
