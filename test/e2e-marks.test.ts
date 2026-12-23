import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import type { Bug } from '../src/shared/types'
import { TestApp } from './app'

// O dado sensível é um bloco de cor única: qualquer ponto dele na imagem é um vazamento.
const PAGE = `<!doctype html><title>Conta</title><body style="margin:0;background:#fff">
<div style="position:absolute;left:100px;top:100px;width:200px;height:60px;background:rgb(1,2,253)"></div>`
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let server: Server
const go = (name: string) => ui.getByRole('button', { name, exact: true }).click()
const editor = () => ui.getByRole('dialog', { name: /^Marcar captura/ })
const api = <T>(name: string, ...args: unknown[]) => ui.evaluate(([key, list]) => (window as any).sentinel[key as string](...(list as unknown[])), [name, args] as const) as Promise<T>

/** Quantos pontos da imagem têm a cor do dado, a da cobertura e a da linha. */
const count = (dataUrl: string) =>
  ui.evaluate(async (src) => {
    const image = new Image()
    image.src = src
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    const total = { secret: 0, cover: 0, line: 0, width: image.width }
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
      if (b! > 200 && r! < 60 && g! < 60) total.secret++
      if (r === 38 && g === 42 && b === 46) total.cover++
      if (r === 200 && g === 64 && b === 56) total.line++
    }
    return total
  }, dataUrl)

/** Arrasta sobre a imagem, em pontos da página testada. */
async function drag(from: [number, number], to: [number, number]) {
  const canvas = editor().locator('canvas')
  // Antes de a imagem carregar, o editor não aceita o arrasto.
  await vi.waitFor(async () => expect(await canvas.evaluate((element) => (element as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data[3])).toBe(255), { timeout: 8_000 })
  await canvas.hover({ trial: true })
  const box = (await canvas.boundingBox())!
  const width = await canvas.evaluate((element) => (element as HTMLCanvasElement).width)
  const place = ([x, y]: [number, number]) => [box.x + (x * box.width) / width, box.y + (y * box.width) / width] as const
  await ui.mouse.move(...place(from))
  await ui.mouse.down()
  await ui.mouse.move(...place(to), { steps: 4 })
  await ui.mouse.up()
}
const files = () =>
  readdirSync(sentinel.dir, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map(({ parentPath, name }) => join(parentPath, name))

beforeAll(async () => {
  server = createServer((_request, response) => void response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const store = new Store(join(sentinel.dir, 'dados'))
  store.addTest(
    { feature: 'Conta', name: 'Mostra o saldo', viewport: null, steps: [{ action: 'abrir', url: 'https://a.test' }] },
    { startedAt: '2026-12-22T12:00:00.000Z', durationMs: 10, ok: false, failedStep: 0, message: 'Não abriu.', browser: 'chrome', environment: '' },
  )
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await go('Navegador')
  await ui.getByLabel('Site para testar').fill(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`)
  await go('Abrir site')
  await vi.waitFor(async () => expect(await ui.locator('.statusbar').innerText()).toContain('Conta'))
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

let original = ''

it('cobre e marca a captura antes de salvar, com desfazer', async () => {
  await sentinel.app.evaluate(({ webContents }) => {
    const wc = webContents.getAllWebContents().find((item) => item.getTitle() === 'Conta')!
    void wc.executeJavaScript('0')
  })
  await go('Relatar elemento')
  await sentinel.app.evaluate(({ webContents }) => {
    const wc = webContents.getAllWebContents().find((item) => item.getTitle() === 'Conta')!
    const at = { x: 200, y: 130 }
    wc.sendInputEvent({ type: 'mouseMove', ...at })
    wc.sendInputEvent({ type: 'mouseDown', ...at, button: 'left', clickCount: 1 })
    wc.sendInputEvent({ type: 'mouseUp', ...at, button: 'left', clickCount: 1 })
  })
  const page = ui.locator('.report .shots img').first()
  await page.waitFor()
  original = (await page.getAttribute('src'))!
  expect((await count(original)).secret).toBeGreaterThan(10_000)

  await ui.getByRole('button', { name: /^Marcar ou cobrir: Página/ }).click()
  await editor().waitFor()
  // O site é uma camada nativa e cobriria o editor.
  await vi.waitFor(async () =>
    expect(await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.contentView.children.every((view) => (view as any).webContents?.getTitle() !== 'Conta' || !view.getVisible() || view.getBounds().x < 0))).toBe(true),
  )
  await editor().getByText('O mesmo dado pode estar em outra captura deste relato: Elemento.').waitFor()
  const apply = editor().getByRole('button', { name: 'Aplicar na imagem' })
  expect(await apply.isDisabled()).toBe(true)
  await drag([90, 90], [310, 170])
  await editor().getByRole('button', { name: 'Seta' }).click()
  await drag([500, 300], [320, 180])
  await editor().getByRole('button', { name: 'Desfazer' }).click()
  await editor().getByRole('button', { name: 'Desfazer' }).click()
  expect(await apply.isDisabled()).toBe(true)

  await editor().getByRole('button', { name: 'Cobrir' }).click()
  await drag([90, 90], [310, 170])
  await editor().getByRole('button', { name: 'Seta' }).click()
  await drag([500, 300], [320, 180])
  sentinel.shot('marcar-captura')
  await apply.click()
  await editor().waitFor({ state: 'detached' })
  await vi.waitFor(async () => expect(await count((await page.getAttribute('src'))!)).toMatchObject({ secret: 0 }))

  // A captura do elemento é o próprio dado: também é coberta.
  await ui.getByRole('button', { name: 'Marcar ou cobrir: Elemento' }).click()
  await editor().getByRole('button', { name: 'Cobrir' }).click()
  await drag([-4, -4], [900, 900])
  await apply.click()
  await editor().waitFor({ state: 'detached' })
  await ui.getByLabel('Título').fill('Saldo aparece errado')
  await go('Salvar bug')
  await ui.getByText('Bug 1 salvo.').waitFor()
})

it('o arquivo salvo e a exportação saem com os pixels opacos, e nenhum arquivo tem a imagem original', async () => {
  const [bug] = await api<Bug[]>('listBugs')
  for (const { name } of bug!.images) {
    const pixels = await count(await api<string>('bugImage', 1, name))
    expect(pixels.secret, name).toBe(0)
    expect(pixels.cover, name).toBeGreaterThan(5000)
  }
  expect((await count(await api<string>('bugImage', 1, 'pagina.png'))).line).toBeGreaterThan(200)

  await sentinel.app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }) as never
  }, sentinel.exports)
  await api('exportMarkdown', 1)
  const exported = files().filter((file) => file.startsWith(sentinel.exports) && file.endsWith('.png'))
  expect(exported).toHaveLength(2)
  for (const file of exported) expect((await count(`data:image/png;base64,${readFileSync(file).toString('base64')}`)).secret).toBe(0)

  const text = original.split(',')[1]!
  const bytes = Buffer.from(text, 'base64')
  for (const file of files()) {
    const data = readFileSync(file)
    expect(data.includes(bytes) || data.includes(text), file).toBe(false)
  }
})

it('no bug salvo, só troca a captura depois da confirmação', async () => {
  await go('Bugs')
  await sentinel.openItem('Saldo aparece errado')
  const before = await api<string>('bugImage', 1, 'pagina.png')
  await ui.getByRole('button', { name: /^Marcar ou cobrir: Página/ }).click()
  await editor().getByRole('button', { name: 'Caixa' }).click()
  await drag([400, 200], [600, 300])
  await editor().getByRole('button', { name: 'Aplicar na imagem' }).click()
  const question = ui.getByRole('dialog', { name: 'Trocar a captura deste bug?' })
  await question.getByRole('button', { name: 'Cancelar' }).click()
  expect(await api<string>('bugImage', 1, 'pagina.png')).toBe(before)
  // Desistir não perde o desenho.
  await editor().getByRole('button', { name: 'Aplicar na imagem' }).click()
  await question.getByRole('button', { name: 'Trocar captura' }).click()
  await ui.getByText('Captura trocada.').waitFor()
  await editor().waitFor({ state: 'detached' })
  const [old, next] = [await count(before), await count(await api<string>('bugImage', 1, 'pagina.png'))]
  expect(next.line).toBeGreaterThan(old.line + 500)
  expect(next.width).toBe(old.width)
  await sentinel.uiShot('bug-marcado')
})

it('Esc repetido pergunta sempre, e o editor abre de novo', async () => {
  const open = ui.getByRole('button', { name: /^Marcar ou cobrir: Página/ })
  const question = ui.getByRole('dialog', { name: 'Sair sem aplicar?' })
  await open.click()
  await editor().getByRole('button', { name: 'Caixa' }).click()
  await drag([400, 200], [600, 300])
  for (let n = 0; n < 3; n++) {
    await ui.keyboard.press('Escape')
    await question.waitFor()
    await ui.keyboard.press('Escape')
    await question.waitFor({ state: 'hidden' })
    expect(await editor().isVisible()).toBe(true)
  }
  await editor().getByRole('button', { name: 'Cancelar' }).click()
  await question.getByRole('button', { name: 'Sair sem aplicar' }).click()
  await editor().waitFor({ state: 'detached' })
  await open.click()
  await editor().waitFor()
  await ui.keyboard.press('Escape')
  await editor().waitFor({ state: 'detached' })
})

it('a tela da falha no teste recebe só a cobertura, e a página mostra a versão coberta', async () => {
  const file = join(sentinel.dir, 'dados', 'falhas', '1.jpg')
  const jpeg = await sentinel.app.evaluate(({ nativeImage }, url) => nativeImage.createFromDataURL(url).toJPEG(90).toString('base64'), original)
  mkdirSync(join(sentinel.dir, 'dados', 'falhas'), { recursive: true })
  writeFileSync(file, Buffer.from(jpeg, 'base64'))
  await go('Testes')
  await sentinel.openItem(1)
  const shown = ui.locator('.failure img').first()
  await shown.waitFor()
  await go('Relatar bug')
  const mark = ui.getByRole('button', { name: 'Marcar ou cobrir: Tela no momento da falha' })

  // Caixa e seta ficam só no relato, que ainda pode ser descartado.
  await mark.click()
  await editor().getByRole('button', { name: 'Caixa' }).click()
  await drag([400, 200], [600, 300])
  await editor().getByRole('button', { name: 'Aplicar na imagem' }).click()
  await editor().waitFor({ state: 'detached' })
  expect(readFileSync(file).toString('base64')).toBe(jpeg)

  await mark.click()
  await editor().getByRole('button', { name: 'Cobrir' }).click()
  await drag([90, 90], [310, 170])
  await editor().getByRole('button', { name: 'Aplicar na imagem' }).click()
  await editor().waitFor({ state: 'detached' })
  const stored = await count(`data:image/jpeg;base64,${readFileSync(file).toString('base64')}`)
  expect(stored).toMatchObject({ secret: 0, line: 0 })
  await vi.waitFor(async () => expect((await count((await shown.getAttribute('src'))!)).secret).toBe(0))
  expect((await count((await ui.locator('.report .shots img').first().getAttribute('src'))!)).line).toBeGreaterThan(500)
  expect(sentinel.errors).toEqual([])
})

it('se a tela do teste não puder ser coberta, a captura do relato também não muda', async () => {
  const file = join(sentinel.dir, 'dados', 'falhas', '1.jpg')
  // Uma pasta no lugar do arquivo temporário impede a gravação.
  mkdirSync(`${file}.nova`)
  const picture = ui.locator('.report .shots img').first()
  const before = await picture.getAttribute('src')
  await ui.getByRole('button', { name: 'Marcar ou cobrir: Tela no momento da falha' }).click()
  await editor().getByRole('button', { name: 'Cobrir' }).click()
  await drag([400, 200], [600, 300])
  await editor().getByRole('button', { name: 'Aplicar na imagem' }).click()
  await editor().getByRole('alert').waitFor()
  await editor().getByRole('button', { name: 'Cancelar' }).click()
  await ui.getByRole('dialog', { name: 'Sair sem aplicar?' }).getByRole('button', { name: 'Sair sem aplicar' }).click()
  expect(await picture.getAttribute('src')).toBe(before)
  await go('Salvar bug')
  await ui.getByText('Bug 2 salvo.').waitFor()
  expect(await api<string>('bugImage', 2, 'falha.png')).toBe(before)
})
