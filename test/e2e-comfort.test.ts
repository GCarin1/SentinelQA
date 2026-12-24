import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'

const PAGE = `<!doctype html><title>Loja</title><style>body { margin: 0; height: 3000px }</style>
<button id="comprar" style="position:absolute;left:60px;top:70px;width:120px;height:40px;background:#0a0" onclick="window.cliques = (window.cliques || 0) + 1">Comprar</button>
<input id="cupom" aria-label="Cupom" style="position:absolute;left:60px;top:140px">
<script>window.teclas = []; addEventListener('keydown', (event) => teclas.push(event.key))</script>`

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let server: Server
let origin = ''
const api = <T>(name: string, ...args: unknown[]): Promise<T> =>
  ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const panel = () => ui.getByRole('dialog', { name: 'Atalhos de teclado' })
const settings = () => api<{ shortcuts: Record<string, string>; compactSidebar: boolean; textSize: string }>('getSettings')
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(({ webContents }, [script, base]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(base!))!.executeJavaScript(script!), [code, origin] as const)
/** A camada do site e o tamanho útil da janela, em pontos da tela. */
const site = () =>
  sentinel.app.evaluate(({ BrowserWindow }, base) => {
    const window = BrowserWindow.getAllWindows()[0]!
    const view = window.contentView.children.find((child: any) => child.webContents?.getURL().startsWith(base))! as import('electron').WebContentsView
    return { ...view.getBounds(), visible: view.getVisible(), zoom: view.webContents.getZoomFactor(), content: window.getContentSize() }
  }, origin)
const resize = (width: number, height: number) =>
  sentinel.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!), [width, height])
const zoom = () => sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor())
/** O espaço reservado na interface, medido nela e levado a pontos da tela. */
const stage = () => ui.evaluate(() => { const { x, y, width, height } = document.querySelector('.stage')!.getBoundingClientRect(); return { x, y, width, height } })
const covers = () =>
  vi.waitFor(async () => {
    const [view, area, factor] = [await site(), await stage(), await zoom()]
    expect(view.visible).toBe(true)
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(view[key] - area[key] * factor), `${key} em ${factor}: ${view[key]}`).toBeLessThanOrEqual(1)
    return view
  }, 5_000)
/** Clique do sistema na janela, que cai no que estiver naquele ponto da camada do site. */
const clickAt = (selector: string) =>
  inSite<{ x: number; y: number }>(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`).then((at) =>
    sentinel.app.evaluate(({ BrowserWindow }, [x, y, base]) => {
      const view = BrowserWindow.getAllWindows()[0]!.contentView.children.find((child: any) => child.webContents?.getURL().startsWith(base))! as import('electron').WebContentsView
      const point = { x: Math.round(x as number), y: Math.round(y as number) }
      view.webContents.focus()
      view.webContents.sendInputEvent({ type: 'mouseMove', ...point })
      view.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point })
      view.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point })
    }, [at.x, at.y, origin] as const),
  )
const siteKey = (keyCode: string) =>
  sentinel.app.evaluate(({ webContents }, [key, base]) => {
    const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(base!))!
    wc.focus()
    wc.sendInputEvent({ type: 'keyDown', keyCode: key! })
    wc.sendInputEvent({ type: 'keyUp', keyCode: key! })
  }, [keyCode, origin])
/** Tamanho e cor do meio de uma captura. */
const readImage = (dataUrl: string) =>
  sentinel.app.evaluate(({ nativeImage }, url) => {
    const image = nativeImage.createFromDataURL(url)
    const { width, height } = image.getSize()
    const [b, g, r] = image.toBitmap().subarray((Math.floor(height / 4) * width + Math.floor(width / 8)) * 4)
    return { width, height, r, g, b }
  }, dataUrl)

beforeAll(async () => {
  server = createServer((_request, response) => void response.setHeader('content-type', 'text/html; charset=utf-8').end(PAGE)).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await ui.evaluate(() => ((window as any).drafts = [], (window as any).sentinel.on('draft', (draft: unknown) => (window as any).drafts.push(draft))))
  await ui.getByLabel('Endereço').fill(origin)
  await ui.getByLabel('Endereço').press('Enter')
  await ui.getByText('Loja').waitFor()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  server?.close()
}, 20_000)

it('o site fica sobre o espaço dele em cada tamanho de texto, sem zoom próprio, e o clique acerta', async () => {
  await resize(1440, 900)
  const crops: { width: number; height: number }[] = []
  const pages: { width: number; height: number }[] = []
  for (const [round, [size, factor]] of ([['normal', 1], ['grande', 1.1], ['maior', 1.25]] as const).entries()) {
    await api('setSettings', { textSize: size })
    expect(await zoom()).toBeCloseTo(factor, 3)
    const view = await covers()
    // O zoom da interface não passa para o site: um pixel dele continua sendo um ponto da tela.
    expect(view.zoom).toBe(1)
    await vi.waitFor(async () => expect(await inSite('[innerWidth, innerHeight, devicePixelRatio]')).toEqual([view.width, view.height, 1]))
    await clickAt('#comprar')
    await vi.waitFor(async () => expect(await inSite('window.cliques')).toBe(round + 1))
    sentinel.shot(`site-${size}`)

    await api('setViewport', { width: 1000, height: 600 })
    await vi.waitFor(async () => expect(await inSite('[innerWidth, innerHeight]')).toEqual([1000, 600]))
    await api('setInspecting', true)
    await clickAtScaled('#comprar')
    await vi.waitFor(async () => expect(await ui.evaluate(() => (window as any).drafts.length)).toBe(round + 1), 5_000)
    const draft = await ui.evaluate(() => (window as any).drafts.at(-1))
    expect(draft.evidence.element.selector).toBe('#comprar')
    expect(draft.evidence.element.box).toEqual({ x: 60, y: 70, width: 120, height: 40 })
    expect(draft.evidence.viewport).toEqual({ width: 1000, height: 600 })
    pages.push(await readImage(draft.images[0].dataUrl))
    const crop = await readImage(draft.images[1].dataUrl)
    expect(crop).toMatchObject({ r: 0, g: 170, b: 0 })
    crops.push(crop)
    await ui.getByRole('button', { name: 'Descartar' }).click()
    await api('setViewport', null)
  }
  expect(new Set(pages.map(({ width, height }) => `${width}x${height}`)).size, JSON.stringify(pages)).toBe(1)
  expect(new Set(crops.map(({ width, height }) => `${width}x${height}`)).size, JSON.stringify(crops)).toBe(1)
}, 60_000)

/** Com um viewport maior que o espaço, a página aparece reduzida, e o ponto também. */
const clickAtScaled = async (selector: string) => {
  const view = await site()
  const scale = view.width / 1000
  await sentinel.app.evaluate(({ webContents }, [x, y, base]) => {
    const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(base as string))!
    const point = { x: Math.round(x as number), y: Math.round(y as number) }
    wc.sendInputEvent({ type: 'mouseMove', ...point })
    wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point })
    wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point })
  }, [...(selector === '#comprar' ? [120 * scale, 90 * scale] : [0, 0]), origin] as const)
}

it('ao redimensionar, o texto cresce só até caber e o site acompanha', async () => {
  for (const [width, height] of [[1024, 640], [1150, 720], [1200, 750], [1920, 1080], [1280, 700]] as const) {
    await resize(width, height)
    await vi.waitFor(async () => expect((await site()).content).toEqual([width, height]))
    const wanted = Math.min(1.25, width / 1024, height / 640)
    await vi.waitFor(async () => expect(await zoom()).toBeCloseTo(wanted, 2))
    await covers()
    await vi.waitFor(async () => {
      const [w, h] = await ui.evaluate(() => [innerWidth, innerHeight] as const)
      expect(w).toBeGreaterThanOrEqual(1024)
      expect(h).toBeGreaterThanOrEqual(640)
    })
    expect(await ui.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    sentinel.shot(`janela-${width}`)
  }
  await api('setSettings', { textSize: 'normal' })
}, 60_000)

it('F1 abre os atalhos por cima do site, também com o foco nele, e devolve o teclado', async () => {
  await covers()
  await ui.getByLabel('Endereço').focus()
  // Em um campo, "?" é texto.
  await ui.keyboard.press('Shift+?')
  expect(await panel().count()).toBe(0)
  await ui.keyboard.press('F1')
  await panel().getByText('Buscar na página').waitFor()
  await vi.waitFor(async () => expect((await site()).x).toBeLessThan(0))
  await sentinel.uiShot('painel')
  sentinel.shot('painel-tela')
  await ui.keyboard.press('F1')
  await panel().waitFor({ state: 'detached' })
  expect(await ui.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Endereço')
  await covers()

  await inSite('teclas.length = 0; cupom.focus()')
  await siteKey('F1')
  await panel().waitFor()
  await vi.waitFor(async () => expect((await site()).x).toBeLessThan(0))
  await ui.keyboard.press('Escape')
  await panel().waitFor({ state: 'detached' })
  await covers()
  expect(await inSite('teclas')).toEqual([])
  expect(await sentinel.app.evaluate(({ webContents }) => webContents.getFocusedWebContents()?.getURL())).toContain(origin)
  // Fora de um campo, "?" também abre.
  await button('Bugs').click()
  await button('Navegador').focus()
  await ui.keyboard.press('Shift+?')
  await panel().getByRole('button', { name: 'Fechar' }).click()
  await panel().waitFor({ state: 'detached' })
}, 30_000)

it('durante a gravação, F1 não vira passo', async () => {
  await button('Navegador').click()
  await covers()
  await api('startRecording')
  await siteKey('F1')
  await panel().waitFor()
  await ui.keyboard.press('Escape')
  await panel().waitFor({ state: 'detached' })
  await clickAt('#comprar')
  const steps = await vi.waitFor(async () => {
    const state = await ui.locator('.report, .record').first().innerText()
    expect(state).toContain('Comprar')
    return state
  }, 5_000)
  expect(steps).not.toContain('F1')
  const saved = await api<TestCase>('finishRecording', 'Loja', 'Compra')
  expect(saved.steps.map(({ action }) => action)).toEqual(['abrir', 'clicar'])
}, 30_000)

it('as teclas novas levam às páginas, à barra, às configurações e à execução', async () => {
  await api('setSettings', { testWatch: false })
  await ui.keyboard.press('Control+4')
  await ui.getByRole('button', { name: /^Executar todos/ }).waitFor()
  await sentinel.openItem('Compra')
  await ui.keyboard.press('Control+Enter')
  await vi.waitFor(async () => expect((await api<TestCase[]>('listTests'))[0]!.lastRun?.ok).toBe(true), 20_000)
  const first = (await api<TestCase[]>('listTests'))[0]!.lastRun!.startedAt
  await ui.keyboard.press('Escape')
  await ui.keyboard.press('Control+a')
  await ui.keyboard.press('Control+Enter')
  await ui.getByRole('status', { name: 'Resultado da execução em grupo' }).waitFor({ timeout: 20_000 })
  expect((await api<TestCase[]>('listTests'))[0]!.lastRun!.startedAt).not.toBe(first)
  expect(await button('Testes').getAttribute('title')).toBe('Testes (Ctrl+4)')
  expect(await button('Testes').getAttribute('aria-keyshortcuts')).toBe('Control+4')
  await ui.keyboard.press('Control+b')
  await vi.waitFor(async () => expect((await settings()).compactSidebar).toBe(true))
  await ui.keyboard.press('Control+b')
  await vi.waitFor(async () => expect((await settings()).compactSidebar).toBe(false))
  await ui.keyboard.press('F1')
  await panel().getByRole('heading', { level: 3 }).first().getByText('Testes e bugs').waitFor()
  await panel().getByRole('button', { name: 'Trocar teclas' }).click()
  await ui.getByRole('heading', { level: 2, name: 'Atalhos de teclado' }).waitFor()
  await ui.keyboard.press('Control+5')
  await ui.keyboard.press('Control+,')
  await ui.getByRole('heading', { level: 2, name: 'Inteligência artificial' }).waitFor()
}, 60_000)

it('trocar uma tecla recusa a reservada, avisa do conflito, vale na hora e volta ao padrão', async () => {
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Atalhos de teclado' }).click()
  const change = () => button('Trocar a tecla de Buscar na página')
  const field = () => ui.getByLabel('Teclas novas para Buscar na página')
  const answer = () => ui.locator('#atalho-resposta')
  await change().click()
  await field().press('Control+c')
  expect(await answer().innerText()).toBe('Ctrl+C já tem um uso fixo. Escolha outra.')
  await field().press('k')
  expect(await answer().innerText()).toContain('Uma letra sozinha atrapalharia a escrita.')
  await field().press('Control+Alt+k')
  expect(await answer().innerText()).toContain('Ctrl+Alt escreve símbolos')
  // F1 aqui é uma tecla a recusar, e não o painel. Ctrl+F não leva à busca.
  await field().press('F1')
  expect(await answer().innerText()).toContain('F1 já tem um uso fixo')
  expect(await panel().count()).toBe(0)
  await field().press('Control+b')
  expect(await answer().innerText()).toContain('Ctrl+B já é de Recolher ou abrir a barra lateral, que ficaria sem tecla.')
  await sentinel.uiShot('atalhos-conflito')
  await field().press('Escape')
  expect(await ui.evaluate(() => document.activeElement?.id)).toBe('atalho-buscar')
  expect((await settings()).shortcuts).toEqual({})
  await change().click()
  await field().press('Control+b')
  await field().press('Enter')
  await vi.waitFor(async () => expect((await settings()).shortcuts).toEqual({ buscar: 'Mod+B', barra: '' }))
  await vi.waitFor(async () => expect(await ui.evaluate(() => document.activeElement?.id)).toBe('atalho-buscar'))
  await ui.keyboard.press('Control+b')
  await vi.waitFor(async () => expect(await ui.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Buscar nas configurações'))
  expect((await settings()).compactSidebar).toBe(false)
  expect(await button('Recolher a barra lateral').getAttribute('title')).toBe('Recolher')
  await button('Voltar todos ao padrão').click()
  await ui.locator('dialog[open]').getByText('2 atalhos trocados serão perdidos.').waitFor()
  await ui.locator('dialog[open]').getByRole('button', { name: 'Voltar ao padrão' }).click()
  await vi.waitFor(async () => expect((await settings()).shortcuts).toEqual({}))
  // O teclado continua no botão, que agora não tem o que fazer.
  await vi.waitFor(async () => expect(await ui.evaluate(() => document.activeElement?.textContent)).toBe('Voltar todos ao padrão'))
  expect(await button('Voltar todos ao padrão').getAttribute('aria-disabled')).toBe('true')
}, 40_000)

it('uma tecla inválida guardada é ignorada, e a tela continua', async () => {
  await api('setSettings', { shortcuts: { buscar: 'banana', barra: 'Mod+C', testes: 'F8', nada: 'F9' } })
  expect((await settings()).shortcuts).toEqual({ testes: 'F8' })
  await ui.reload()
  await button('Navegador').waitFor()
  await ui.keyboard.press('F8')
  await ui.getByRole('button', { name: /^Executar todos/ }).waitFor()
  await api('setSettings', { shortcuts: {} })
}, 30_000)

it('na depuração, o site segue o texto maior, some atrás dos atalhos e a tecla trocada avança', async () => {
  await api('setSettings', { textSize: 'maior', shortcuts: { avancar: 'F8' } })
  await resize(1440, 900)
  await ui.reload()
  await button('Testes').click()
  await sentinel.openItem('Compra')
  await button('Depurar').click()
  const status = () => ui.getByRole('complementary', { name: 'Depuração' }).getByRole('status').first()
  await status().getByText('Parado antes do passo 1 de 2').waitFor({ timeout: 15_000 })
  expect(await button('Avançar').getAttribute('title')).toBe('Rodar o próximo passo (F8)')
  await ui.keyboard.press('F10')
  await ui.keyboard.press('F8')
  await status().getByText('Parado antes do passo 2 de 2').waitFor({ timeout: 15_000 })
  const area = () => ui.evaluate(() => { const { x, y } = document.querySelector('.debug .stage')!.getBoundingClientRect(); return { x: x * 1.25, y: y * 1.25 } })
  const placed = (when: string) =>
    vi.waitFor(async () => {
      const [view, { x, y }] = [await site(), await area()]
      expect(Math.abs(view.y - y), when).toBeLessThanOrEqual(1)
      expect(view.x).toBeGreaterThanOrEqual(Math.floor(x))
    }, 5_000)
  await placed('ao abrir')
  await siteKey('F1')
  await panel().waitFor()
  await vi.waitFor(async () => expect((await site()).x).toBeLessThan(0))
  await ui.keyboard.press('F8')
  await ui.keyboard.press('Escape')
  await panel().waitFor({ state: 'detached' })
  await placed('ao fechar os atalhos')
  await status().getByText('Parado antes do passo 2 de 2').waitFor()
  await ui.keyboard.press('F8')
  await status().getByText('Todos os passos rodaram').waitFor({ timeout: 15_000 })
  await button('Encerrar').click()
  await api('setSettings', { textSize: 'normal', shortcuts: {} })
}, 60_000)

it('a densidade e o tamanho mudam na hora pelas configurações', async () => {
  await resize(1280, 800)
  await ui.reload()
  await button('Testes').click()
  const height = async () => (await ui.locator('.rows .test-row').first().boundingBox())!.height
  await ui.locator('.rows .test-row').first().waitFor()
  const before = await height()
  await ui.keyboard.press('Control+,')
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Aparência' }).click()
  await button('Compacta').click()
  await vi.waitFor(async () => expect(await ui.evaluate(() => document.documentElement.dataset['density'])).toBe('compacta'))
  await button('Maior').click()
  await vi.waitFor(async () => expect(await zoom()).toBeCloseTo(1.25, 2))
  await button('Normal').click()
  await vi.waitFor(async () => expect(await zoom()).toBe(1))
  await sentinel.uiShot('aparencia')
  await ui.keyboard.press('Control+4')
  await ui.locator('.rows .test-row').first().waitFor()
  expect(before).toBeCloseTo(55, 0)
  expect(await height()).toBeCloseTo(41, 0)
  expect(sentinel.errors).toEqual([])
}, 30_000)

it('com a janela pequena, as abas do painel cabem ao lado da condição da rede, e o texto dos números não é partido', async () => {
  await resize(1280, 800)
  await button('Observabilidade').click()
  const lines = (text: string) =>
    ui.locator('.tiles dd', { hasText: text }).evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size
    })
  await ui.locator('.tiles dd', { hasText: 'Indisponível' }).waitFor()
  expect(await lines('Indisponível')).toBe(1)
  await resize(1024, 640)
  await button('Agente').click()
  const network = ui.getByLabel('Condição da rede', { exact: true })
  await network.waitFor()
  const hidden = () =>
    ui.evaluate(() => {
      const bar = document.querySelector('.logs .tabs')!
      return [...bar.querySelectorAll('button')].filter((item) => item.getBoundingClientRect().right > bar.getBoundingClientRect().right + 1).map((item) => item.textContent)
    })
  await sentinel.uiShot('abas-estreitas')
  await vi.waitFor(async () => expect(await hidden()).toEqual([]))
  await network.selectOption('3g')
  await vi.waitFor(async () => expect(await network.inputValue()).toBe('3g'))
  await sentinel.uiShot('abas-estreitas-3g')
  await network.selectOption('')
}, 30_000)

it('o diagnóstico aberto pelo teclado devolve o foco ao botão', async () => {
  await ui.keyboard.press('Control+,')
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Sobre' }).click()
  await button('Gerar diagnóstico').focus()
  await ui.keyboard.press('Enter')
  await ui.getByLabel('Texto do diagnóstico').waitFor()
  await ui.keyboard.press('Escape')
  await ui.locator('dialog[open]').waitFor({ state: 'detached' })
  await vi.waitFor(async () => expect(await ui.evaluate(() => document.activeElement?.id)).toBe('gerar-diagnostico'))
}, 20_000)
