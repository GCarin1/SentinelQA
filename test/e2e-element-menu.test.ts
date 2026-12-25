import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { TestApp } from './app'

const PAGE = `<!doctype html><title>Loja</title><body style="margin:0;height:3000px">
<button id="comprar" style="position:absolute;left:40px;top:60px;width:120px;height:44px"><span id="rotulo">Comprar</span></button>
<div id="largo" style="position:absolute;left:300px;top:40px;width:2000px;height:50px;background:#336699"></div>
<script>
  window.cliques = 0
  setTimeout(() => fetch('/api/antes'), 0)
  comprar.onpointerdown = () => fetch('/api/reserva')
  comprar.onclick = () => {
    window.cliques++
    fetch('/api/pagar?token=segredo-url', { method: 'POST', body: '{"valor":10}' })
    setTimeout(() => fetch('/api/recibo'), 800)
    setTimeout(() => fetch('/api/tarde'), 4000)
  }
</script>`

const FRAME = '<body style="margin:0"><button id="dentro" style="position:absolute;left:10px;top:10px;width:100px;height:40px;border:0;background:#cc0000">Dentro</button>'

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let server: Server
let other: Server
let origin = ''
let scale = 1
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const panel = () => ui.getByLabel('APIs do elemento', { exact: true })

const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(({ webContents }, [script, base]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(base!))!.executeJavaScript(script!), [code, origin])

async function mouse(x: number, y: number, which: 'left' | 'right') {
  await sentinel.app.evaluate(
    ({ webContents }, [px, py, base, pressed]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(base))!
      const at = { x: px, y: py, button: pressed, clickCount: 1 }
      wc.sendInputEvent({ type: 'mouseMove', x: px, y: py })
      wc.sendInputEvent({ type: 'mouseDown', ...at })
      wc.sendInputEvent({ type: 'mouseUp', ...at })
    },
    [Math.round(x * scale), Math.round(y * scale), origin, which] as const,
  )
}

/** Abre o menu no ponto da página e devolve os itens dele, sem os separadores. */
async function openMenu(x: number, y: number): Promise<{ label: string; enabled: boolean }[]> {
  await sentinel.app.evaluate(() => void ((globalThis as any).menu = null))
  await mouse(x, y, 'right')
  const read = () => sentinel.app.evaluate(() => (globalThis as any).menu?.items.filter((item: any) => item.type !== 'separator').map(({ label, enabled }: any) => ({ label, enabled })) ?? null)
  await expect.poll(read).not.toBeNull()
  return read()
}
const choose = (label: string) => sentinel.app.evaluate((_electron, wanted) => (globalThis as any).menu.items.find((item: any) => item.label === wanted).click(), label)

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url?.startsWith('/api/')) response.writeHead(request.url.includes('pagar') ? 500 : 200, { 'Content-Type': 'application/json' }).end('{"resposta":"ok"}')
    else response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE)
  })
  // Outra porta é outra origem: a página não consegue medir este quadro.
  other = createServer((_request, response) => response.writeHead(200, { 'Content-Type': 'text/html' }).end(FRAME))
  await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  // O menu é do sistema operacional: o teste guarda o que seria mostrado e escolhe o item por ele.
  await sentinel.app.evaluate(({ Menu }) => void (Menu.prototype.popup = function (this: any) { (globalThis as any).menu = this }))
  await ui.getByLabel('Endereço').fill(origin)
  await ui.getByLabel('Endereço').press('Enter')
  await ui.getByText('Loja').waitFor()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.close()
  other?.close()
}, 20_000)

it('abre o menu do elemento e copia o seletor, também com a página reduzida', async () => {
  expect(await openMenu(100, 82)).toEqual([
    { label: 'button: Comprar', enabled: false },
    { label: 'Relatar bug deste elemento', enabled: true },
    { label: 'Ver medidas e estilos', enabled: true },
    { label: 'Verificar acessibilidade', enabled: true },
    { label: 'Capturar APIs que ele aciona', enabled: true },
    { label: 'Mudar este valor pela API', enabled: true },
    { label: 'Simular falha na API que ele aciona', enabled: true },
    { label: 'Criar teste a partir dele', enabled: true },
    { label: 'Testar com o agente', enabled: true },
    { label: 'Copiar seletor', enabled: true },
    { label: 'Copiar imagem do elemento', enabled: true },
  ])
  await ui.getByLabel('Viewport').selectOption({ label: 'Desktop 1920 x 1080' })
  await expect.poll(() => inSite('innerWidth')).toBe(1920)
  scale = await sentinel.app.evaluate(({ BrowserWindow }, base) => {
    const view = BrowserWindow.getAllWindows()[0]!.contentView.children.find((child: any) => child.webContents?.getURL().startsWith(base))!
    return view.getBounds().width / 1920
  }, origin)
  expect(scale).toBeLessThan(1)
  await inSite('scrollTo(0, 20)')
  expect((await openMenu(100, 62))[0]).toEqual({ label: 'button: Comprar', enabled: false })
  await choose('Copiar seletor')
  await ui.getByText('Seletor copiado.').waitFor()
  expect(await sentinel.app.evaluate(({ clipboard }) => clipboard.readText())).toBe('#comprar')
  await choose('Copiar imagem do elemento')
  await ui.getByText('Imagem do elemento copiada.').waitFor()
  expect(await sentinel.app.evaluate(({ clipboard }) => clipboard.has('image/png'))).toBe(true)
  expect(await inSite('window.cliques')).toBe(0)
})

it('sem o clique da pessoa, a captura não aciona o elemento', async () => {
  await ui.getByLabel('Viewport').selectOption({ label: 'Ajustar à janela' })
  scale = 1
  await inSite('scrollTo(0, 0)')
  await openMenu(100, 82)
  await choose('Capturar APIs que ele aciona')
  await panel().getByText('Clique nele no site ao lado.', { exact: false }).waitFor()
  // Um clique criado por código da página não é da pessoa, e um clique fora do elemento não conta.
  await inSite('largo.click()')
  await mouse(500, 400, 'left')
  await ui.waitForTimeout(3500)
  expect(await inSite('window.cliques')).toBe(0)
  await inSite('comprar.click()')
  await ui.waitForTimeout(300)
  expect(await panel().getByText('Clique nele no site ao lado.', { exact: false }).count()).toBe(1)
  expect(await panel().locator('li').count()).toBe(0)
  await panel().getByRole('button', { name: 'Cancelar' }).click()
  await panel().waitFor({ state: 'hidden' })
}, 20_000)

it('lista as APIs iniciadas até 3 segundos depois do clique e relata só o elemento', async () => {
  // As chamadas do clique por código do teste anterior terminam antes.
  await ui.waitForTimeout(4200)
  await openMenu(100, 82)
  await choose('Capturar APIs que ele aciona')
  await panel().getByRole('button', { name: 'Cancelar' }).waitFor()
  await mouse(100, 82, 'left')
  await panel().getByText('Ouvindo as chamadas', { exact: false }).waitFor()
  await panel().getByRole('button', { name: 'Relatar bug' }).waitFor()
  const urls = () => panel().locator('li .url').allInnerTexts()
  expect(await urls()).toEqual(['GET /api/reserva', 'POST /api/pagar', 'GET /api/recibo'])
  await ui.waitForTimeout(1500)
  expect(await urls()).toHaveLength(3)
  sentinel.shot('apis-do-elemento')
  await panel().getByRole('button', { name: 'Tirar GET /api/recibo' }).click()
  await expect.poll(urls).toHaveLength(2)
  await panel().getByRole('button', { name: 'Relatar bug' }).click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  expect(await ui.getByLabel('Título').inputValue()).toBe('Problema em Comprar')
  const facts = await ui.locator('.facts').innerText()
  for (const text of ['#comprar', '120 x 44 px', 'x 40, y 60', '/api/reserva', '/api/pagar', '500', '{"valor":10}']) expect(facts).toContain(text)
  expect(facts).not.toContain('recibo')
  expect(facts).not.toContain('Fonte')
  const size = await ui.locator('.shots img').evaluateAll((images) => images.map((image) => [(image as HTMLImageElement).naturalWidth, (image as HTMLImageElement).naturalHeight]))
  expect(size).toEqual([[120, 44]])
  sentinel.shot('relato-do-elemento')
  // Com um relato aberto, o menu não o troca por outro.
  const items = await openMenu(100, 82)
  expect(items.filter(({ enabled }) => !enabled).map(({ label }) => label)).toEqual(['button: Comprar', 'Relatar bug deste elemento', 'Ver medidas e estilos', 'Capturar APIs que ele aciona', 'Mudar este valor pela API', 'Simular falha na API que ele aciona', 'Criar teste a partir dele'])
  await button('Salvar bug').click()
  await ui.getByText('Bug 1 salvo.').waitFor()
  const [bug] = await ui.evaluate(() => (window as any).sentinel.listBugs())
  expect(bug.images).toHaveLength(1)
  expect(bug.evidence.apis.map(({ url }: any) => new URL(url).pathname)).toEqual(['/api/reserva', '/api/pagar'])
}, 40_000)

it('a imagem tem o tamanho do elemento mesmo quando ele passa da tela', async () => {
  await openMenu(400, 60)
  await choose('Relatar bug deste elemento')
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  const size = await ui.locator('.shots img').evaluateAll((images) => images.map((image) => [(image as HTMLImageElement).naturalWidth, (image as HTMLImageElement).naturalHeight]))
  expect(size).toEqual([[2000, 50]])
  expect(await ui.locator('.facts').innerText()).not.toContain('API acionada')
  await button('Descartar relato').click()
})

it('leva o elemento para o pedido do agente e não abre o menu durante a gravação', async () => {
  await openMenu(100, 82)
  await choose('Testar com o agente')
  const goal = ui.locator('.agent textarea').first()
  await expect.poll(() => goal.inputValue()).toContain('teste o elemento "Comprar" (seletor #comprar)')
  await ui.locator('.sidebar .nav', { hasText: 'Navegador' }).click()
  await button('Gravar teste').click()
  await ui.getByLabel('Gravação', { exact: true }).waitFor()
  await sentinel.app.evaluate(() => void ((globalThis as any).menu = null))
  await mouse(100, 82, 'right')
  await ui.waitForTimeout(700)
  expect(await sentinel.app.evaluate(() => (globalThis as any).menu)).toBeNull()
})

it('em um quadro de outra origem, usa a posição na página e não oferece a captura de APIs', async () => {
  if (await button('Descartar').count()) await button('Descartar').click()
  await inSite(`new Promise((done) => {
    const frame = document.createElement('iframe')
    frame.style = 'position:absolute;left:200px;top:200px;width:200px;height:100px;border:0'
    frame.src = 'http://127.0.0.1:${(other.address() as AddressInfo).port}'
    frame.onload = () => done(true)
    document.body.append(frame)
  })`)
  const reportFrame = async () => {
    const items = await openMenu(260, 230)
    expect(items[0]!.label).toBe('button: Dentro')
    expect(items.find(({ label }) => label.startsWith('Capturar APIs'))!.enabled).toBe(false)
    expect(items.find(({ label }) => label.startsWith('Simular falha'))!.enabled).toBe(false)
    await choose('Relatar bug deste elemento')
    await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
    const facts = await ui.locator('.facts').innerText()
    for (const text of ['100 x 40 px', 'x 210, y 210']) expect(facts).toContain(text)
    const color = await ui.locator('.shots img').first().evaluate((image: any) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight })
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      return [canvas.width, canvas.height, ...context.getImageData(3, 3, 1, 1).data.slice(0, 3)]
    })
    expect(color.slice(0, 2)).toEqual([100, 40])
    expect(color[2]).toBeGreaterThan(180)
    expect(color[3]).toBeLessThan(40)
    await button('Descartar relato').click()
  }
  await reportFrame()
  await ui.getByLabel('Viewport').selectOption({ label: 'Desktop 1920 x 1080' })
  await expect.poll(() => inSite('innerWidth')).toBe(1920)
  scale = await sentinel.app.evaluate(({ BrowserWindow }, base) => {
    const view = BrowserWindow.getAllWindows()[0]!.contentView.children.find((child: any) => child.webContents?.getURL().startsWith(base))!
    return view.getBounds().width / 1920
  }, origin)
  await reportFrame()
}, 30_000)
