import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

const sentinel = new TestApp(`
  const url = /http:\\/\\/[\\w.:]+/.exec(prompt.split('<pedido>')[1])[0]
  return { mensagem: 'ok', acoes: [{ acao: 'abrir', url: url + '/auto' }, { acao: 'ver-texto', valor: 'negado' }], bugs: [], concluido: true }
`)
let server: Server
let origin = ''
let ui: TestApp['ui']
/** O login abre em janela própria, grava a sessão e avisa a página que a abriu, como fazem os provedores de identidade. */
const HOME = `<!doctype html><title>Sistema</title><p id="estado">fora</p><script>
addEventListener('message', ({ data }) => (estado.textContent = data + ' ' + document.cookie))
const entrar = () => window.open('/login', 'login', 'width=420,height=480')
</script>`
const LOGIN = `<!doctype html><title>Entrar</title><button onclick="document.cookie = 'sessao=1'; opener.postMessage('dentro', '*'); close()">Entrar</button>`

const AUTO = `<!doctype html><title>Auto</title><p id="estado">esperando</p><script>navigator.geolocation.getCurrentPosition(() => (estado.textContent = 'permitido'), ({ code }) => (estado.textContent = code === 1 ? 'negado' : 'permitido'))</script>`

/** Troca o diálogo do sistema: devolve a resposta combinada e guarda o que foi perguntado. */
const answer = (response: number) =>
  sentinel.app.evaluate(({ dialog }, value) => {
    const asked: any[] = ((globalThis as any).asked = [])
    dialog.showMessageBox = (async (_window: unknown, options: unknown) => (asked.push(options), { response: value, checkboxChecked: false })) as never
  }, response)
const asked = () => sentinel.app.evaluate(() => (globalThis as any).asked as { message: string; detail: string; buttons: string[]; defaultId: number }[])
const site = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(
    ({ webContents }, [url, script]) => webContents.getAllWebContents().find((item) => item.getURL().startsWith(url!) && !item.getURL().includes('/login'))!.executeJavaScript(script!, true),
    [origin, code],
  )
const place = () => site<string>(`new Promise((resolve) => navigator.geolocation.getCurrentPosition(() => resolve('permitido'), ({ code }) => resolve(code === 1 ? 'negado' : 'permitido'), { timeout: 1500 }))`)

beforeAll(async () => {
  server = createServer((request, response) => void response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(request.url === '/login' ? LOGIN : request.url === '/auto' ? AUTO : HOME))
  await new Promise<void>((resolve) => server.listen(0, resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await ui.evaluate((url) => (window as any).sentinel.navigate(url), origin)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('a permissão é pedida uma vez por site, e a resposta vale até fechar', async () => {
  await answer(0)
  expect(await place()).toBe('negado')
  expect(await place()).toBe('negado')
  const questions = await asked()
  expect(questions).toHaveLength(1)
  expect(questions[0]).toMatchObject({ message: `${origin} quer saber a sua localização.`, buttons: ['Bloquear', 'Permitir'], defaultId: 0 })
  await answer(1)
  expect(await site(`Notification.requestPermission()`)).toBe('granted')
  expect((await asked())[0]!.message).toBe(`${origin} quer mostrar notificações.`)
}, 30_000)

it('a pessoa escolhe o certificado, e a escolha vale para o mesmo servidor', async () => {
  const choose = (host: string) =>
    sentinel.app.evaluate(
      ({ webContents }, [url, server]) =>
        new Promise<string | null>((resolve) => {
          const list = ['Ana Pessoal', 'Ana Empresa'].map((subjectName, index) => ({ subjectName, issuerName: 'AC Teste', fingerprint: `f${index}`, validExpiry: 1_900_000_000 }))
          const contents = webContents.getAllWebContents().find((item) => item.getURL().startsWith(url!))!
          contents.emit('select-client-certificate', { preventDefault() {} }, `https://${server}/`, list, (item?: { subjectName: string }) => resolve(item?.subjectName ?? null))
        }),
      [origin, host],
    )
  await answer(1)
  expect(await choose('a.test')).toBe('Ana Empresa')
  expect(await choose('a.test')).toBe('Ana Empresa')
  const questions = await asked()
  expect(questions).toHaveLength(1)
  expect(questions[0]!.detail).toContain('2. Ana Empresa, emitido por AC Teste, válido até')
  expect(questions[0]).toMatchObject({ buttons: ['1. Ana Pessoal', '2. Ana Empresa', 'Não enviar'], defaultId: 2 })
  await answer(2)
  expect(await choose('b.test')).toBeNull()
}, 30_000)

it('a janela de login abre com a sessão do site, mostra o endereço e devolve o resultado', async () => {
  await site('entrar(); 0')
  const popup = await vi.waitFor(() => {
    const page = sentinel.app.windows().find((item) => item.url().endsWith('/login'))
    if (!page) throw new Error('A janela de login não abriu.')
    return page
  }, 8000)
  await vi.waitFor(async () => {
    const titles = await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((item) => item.getTitle()))
    expect(titles).toContain(`${origin} - Entrar`)
  })
  expect(await popup.evaluate(() => typeof (window as any).sentinel)).toBe('undefined')
  await popup.getByRole('button', { name: 'Entrar' }).click()
  await vi.waitFor(async () => expect(await site('estado.textContent')).toBe('dentro sessao=1'))
  expect(await site('location.pathname')).toBe('/')
}, 30_000)

it('com o agente conduzindo, o site não pergunta nada e recebe a recusa', async () => {
  await answer(1)
  // Outro nome para o mesmo servidor: um site para o qual a pessoa ainda não respondeu.
  await ui.evaluate((goal) => (window as any).sentinel.startAgent({ goal, context: '', docs: [], mode: 'tarefa', browser: 'embutido', viewport: null, displayId: null, showWindow: true, useLogin: false }), `Abra ${origin.replace('127.0.0.1', 'localhost')}`)
  await ui.getByRole('button', { name: /^Agente/ }).first().click()
  await ui.locator('.entry.fim').waitFor({ timeout: 20_000 })
  expect(await asked()).toEqual([])
}, 40_000)
