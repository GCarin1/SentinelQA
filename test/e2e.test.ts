import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { TestApp } from './app'

// Execute com: npm run build && xvfb-run -a npm run test:e2e (no Windows, sem o xvfb-run)
const PAGE = `<!doctype html><title>Loja de teste</title>
<body style="margin:0"><button id="comprar" style="position:absolute;left:40px;top:60px;width:120px;height:44px">Comprar</button>
<script>
  window.cliques = 0
  comprar.onclick = () => window.cliques++
  console.error('erro de teste no console')
  fetch('/api/pagar?token=segredo-url', { method: 'POST', headers: { Authorization: 'Bearer segredo-header' }, body: '{"valor":10}' })
</script>`

const sentinel = new TestApp(`return {
  title: 'Pagamento retorna 500',
  description: '### Resumo\\n' + (prompt.includes('segredo') ? 'VAZOU' : 'Falha ao pagar.'),
  severity: 'critica',
}`)
let ui: TestApp['ui']
let server: Server
let origin: string

/** Executa um script na página testada. */
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(
    ({ webContents }, [script, base]) =>
      webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(base!))!.executeJavaScript(script!),
    [code, origin],
  )

async function clickSite(x: number, y: number) {
  await sentinel.app.evaluate(
    ({ webContents }, [px, py, base]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(base as string))!
      const at = { x: px as number, y: py as number }
      wc.sendInputEvent({ type: 'mouseMove', ...at })
      wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...at })
      wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...at })
    },
    [x, y, origin] as const,
  )
}

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url?.startsWith('/api/')) {
      response.writeHead(500, { 'Content-Type': 'application/json' })
      response.end('{"erro":"gateway fora do ar"}')
    } else {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      response.end(PAGE)
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)

beforeEach(() => sentinel.explainFailure())

afterAll(async () => {
  await sentinel.app?.close()
  server?.close()
}, 20_000)

it('abre o site no viewport escolhido', async () => {
  sentinel.shot('inicio')
  await ui.getByLabel('Endereço').fill(origin)
  await ui.getByLabel('Endereço').press('Enter')
  await ui.getByText('Loja de teste').waitFor()
  await ui.getByLabel('Viewport').selectOption({ label: 'Celular 390 x 844' })
  await expect.poll(() => inSite('[innerWidth, innerHeight].join("x")')).toBe('390x844')
  await ui.getByLabel('Viewport').selectOption({ label: 'Desktop 1920 x 1080' })
  await expect.poll(() => inSite('[innerWidth, innerHeight].join("x")')).toBe('1920x1080')
})

it('lista a requisição com falha e o erro de console', async () => {
  const row = ui.locator('tr.failed', { hasText: '/api/pagar' })
  await expect.poll(() => row.first().innerText()).toMatch(/POST\s+500/)
  await ui.getByRole('button', { name: /^Console/ }).click()
  await ui.getByText('erro de teste no console').first().waitFor()
  await ui.getByRole('button', { name: /^Rede/ }).click()
})

it('relata um elemento com seletor, dimensões e capturas, sem acionar o clique', async () => {
  await ui.getByLabel('Viewport').selectOption({ label: 'Desktop 1440 x 900' })
  await expect.poll(() => inSite('innerWidth')).toBe(1440)
  const scale = await sentinel.app.evaluate(({ webContents }, base) => {
    const { BrowserWindow } = process.mainModule!.require('electron') as typeof import('electron')
    const window = BrowserWindow.getAllWindows()[0]!
    const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(base))!
    const view = window.contentView.children.find((child) => 'webContents' in child && child.webContents === wc)!
    return view.getBounds().width / 1440
  }, origin)
  expect(scale).toBeLessThan(1)
  await ui.getByRole('button', { name: 'Relatar elemento' }).click()
  await ui.getByRole('button', { name: 'Clique no elemento' }).waitFor()
  await clickSite(Math.round(100 * scale), Math.round(80 * scale))
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  const facts = await ui.locator('.facts').innerText()
  expect(facts).toContain('#comprar')
  expect(facts).toContain('120 x 44 px')
  expect(facts).toContain('1440 x 900')
  expect(facts).toContain(origin)
  expect(await ui.locator('.shots img').count()).toBe(2)
  expect(await inSite('window.cliques')).toBe(0)
  sentinel.shot('relato-elemento')
  await ui.getByLabel('Descrição').fill('Botão fora do alinhamento')
  await ui.getByRole('button', { name: 'Salvar bug' }).click()
  await ui.getByText('Bug 1 salvo.').waitFor()
})

it('relata uma API com falha e a IA organiza o texto sem receber segredos', async () => {
  await ui.locator('tr.failed', { hasText: '/api/pagar' }).first().click()
  await ui.getByText('gateway fora do ar').first().waitFor()
  await ui.getByRole('button', { name: 'Relatar requisição' }).click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  expect(await ui.getByLabel('Título').inputValue()).toBe('POST /api/pagar retornou 500')
  const before = await ui.locator('.facts').innerText()
  expect(before).toContain('gateway fora do ar')
  expect(before).toContain('{"valor":10}')
  await ui.getByRole('button', { name: 'Organizar com IA' }).click()
  await expect.poll(() => ui.getByLabel('Título').inputValue()).toBe('Pagamento retorna 500')
  expect(await ui.getByLabel('Descrição').inputValue()).toContain('Falha ao pagar.')
  expect(await ui.locator('.facts').innerText()).toBe(before)
  sentinel.shot('relato-api')
  await ui.getByRole('button', { name: 'Criar com IA' }).click()
  await ui.getByText('Bug 2 salvo.').waitFor()
})

it('mantém os bugs depois de reiniciar e exporta em Markdown', async () => {
  await sentinel.app.close()
  await sentinel.launch()
  ui = sentinel.ui
  await ui.getByRole('button', { name: 'Bugs' }).click()
  await ui.locator('.bug-list li:not(.folder) button').first().waitFor()
  expect(await ui.locator('.bug-list li:not(.folder) button').count()).toBe(2)
  await ui.locator('.shots img').first().waitFor()
  sentinel.shot('bugs')
  await ui.getByRole('tab', { name: 'Exportar' }).click()
  await ui.getByRole('button', { name: 'Exportar Markdown' }).click()
  await ui.getByText('Exportado em').waitFor()
  const [folder] = readdirSync(sentinel.exports)
  const markdown = readFileSync(join(sentinel.exports, folder!, 'bug.md'), 'utf8')
  expect(markdown).toContain('# Pagamento retorna 500')
  expect(markdown).toContain('gateway fora do ar')
  expect(markdown).not.toContain('segredo')
  expect(existsSync(join(sentinel.exports, folder!, 'pagina.png'))).toBe(true)
})

it('mostra o estado das conexões', async () => {
  await ui.getByRole('button', { name: 'Configurações' }).click()
  await ui.getByText('Conectado').first().waitFor()
  sentinel.shot('configuracoes')
})
