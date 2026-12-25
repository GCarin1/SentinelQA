import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { createServer as createSocket, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ nativeImage: {} }))
import { ExternalBrowser } from '../src/main/browsers/external'
import { OpenBrowsers } from '../src/main/browsers/open'
import type { OpenBrowsersState } from '../src/shared/browsers'
import { chrome } from './chrome'

let dir: string
let person: ChildProcess | null = null
let server: Server
let origin = ''
const opened: OpenBrowsers[] = []
const states: OpenBrowsersState['edge-aberto'][] = []
const size = { width: 900, height: 600 }
const make = (timeout?: number) => {
  const browsers = new OpenBrowsers((state) => void states.push(state['edge-aberto']), timeout)
  opened.push(browsers)
  return browsers
}
/** As abas que a pessoa vê, lidas por fora do SentinelQA. */
const tabs = async (port: string) => ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; url: string }[]).filter(({ type }) => type === 'page').map(({ url }) => url.replace(origin, ''))

/** O navegador da pessoa, já com uma aba aberta. A porta fixa dispensa a pergunta, que só existe no navegador de verdade. */
async function open(): Promise<string> {
  person = spawn(chrome!, ['--headless=new', '--no-sandbox', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `${origin}/pessoal`], { stdio: 'ignore', detached: true })
  const port = await vi.waitFor(() => readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]!, { timeout: 15_000 })
  await vi.waitFor(async () => expect(await tabs(port)).toEqual(['/pessoal']), { timeout: 10_000 })
  // O endereço aparece antes da resposta, e o login vem com ela.
  await vi.waitFor(async () => expect(await (await fetch(`http://127.0.0.1:${port}/json/list`)).text()).toContain('"title": "Pessoal"'), { timeout: 10_000 })
  return port
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'aberto-'))
  process.env['SENTINELQA_NAVEGADOR_ABERTO'] = dir
  states.length = 0
  server = createServer((request, response) => {
    if (request.url === '/pessoal') return void response.writeHead(200, { 'Content-Type': 'text/html', 'Set-Cookie': 'login=ana; Path=/' }).end('<title>Pessoal</title>')
    if (request.url === '/lenta') return
    if (request.url === '/api') return void response.end('servidor')
    response.writeHead(200, { 'Content-Type': 'text/html' }).end(`<title>Teste</title><p>${request.headers.cookie ?? 'sem login'}</p><button onclick="window.open('/popup')">Abrir</button>`)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterEach(async () => {
  for (const browsers of opened.splice(0)) await browsers.disconnectAll()
  if (person?.exitCode === null && !person.signalCode) {
    const gone = new Promise((done) => person!.once('exit', done))
    // O grupo inteiro: um processo filho ainda gravaria na pasta enquanto ela é apagada.
    process.kill(-person.pid!, 'SIGKILL')
    await gone
  }
  person = null
  server.closeAllConnections()
  server.close()
  delete process.env['SENTINELQA_NAVEGADOR_ABERTO']
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })
})

it.runIf(chrome)('usa a sessão da pessoa em uma aba própria e nunca vê as outras', async () => {
  const port = await open()
  const browsers = make()
  await browsers.connect('edge-aberto')
  expect(states).toEqual(['aguardando', 'ligado'])
  const [first, second] = await Promise.all([browsers.work('edge-aberto'), browsers.work('edge-aberto')])
  // Nem o Playwright sabe da aba da pessoa.
  expect(first.page.context().pages()).toHaveLength(2)

  const [one, two] = await Promise.all([ExternalBrowser.inOpen(first, size), ExternalBrowser.inOpen(second, size)])
  await one.open(`${origin}/teste`)
  expect(await one.evaluate('document.querySelector("p").textContent')).toContain('login=ana')
  expect(await one.evaluate('innerWidth')).toBe(900)
  expect(one.reset).toBeUndefined()

  // A simulação vale só para o trabalho que a pediu.
  await two.open(`${origin}/teste`)
  await one.simulate([{ method: 'GET', url: '/api', effect: 'resposta', status: 200, body: 'simulado' }] as never)
  expect(await one.evaluate('fetch("/api").then((r) => r.text())')).toBe('simulado')
  expect(await two.evaluate('fetch("/api").then((r) => r.text())')).toBe('servidor')

  // A aba que o teste abre continua com ele.
  const point = await one.evaluate<{ x: number; y: number }>('(({ x, y }) => ({ x: x + 5, y: y + 5 }))(document.querySelector("button").getBoundingClientRect())')
  await one.click(point.x, point.y)
  await vi.waitFor(() => expect(one.url).toBe(`${origin}/popup`), { timeout: 5000 })
  expect(two.url).toBe(`${origin}/teste`)

  await one.close()
  await vi.waitFor(async () => expect((await tabs(port)).sort()).toEqual(['/pessoal', '/teste']))
  await browsers.disconnect('edge-aberto')
  await vi.waitFor(async () => expect(await tabs(port)).toEqual(['/pessoal']))
  expect(states.at(-1)).toBe('desligado')
  expect(person!.exitCode).toBeNull()
}, 60_000)

it.runIf(chrome)('avisa quando a pessoa fecha o navegador no meio', async () => {
  await open()
  const browsers = make()
  await browsers.connect('edge-aberto')
  const port = await ExternalBrowser.inOpen(await browsers.work('edge-aberto'), size)
  const closed = new Promise<void>((done) => (port.onClosed = done))
  person!.kill('SIGKILL')
  await closed
  await vi.waitFor(() => expect(browsers.state['edge-aberto']).toBe('desligado'))
}, 40_000)

it.runIf(chrome)('não deixa aba para trás: uma que ainda carrega e uma pedida ao desligar', async () => {
  const port = await open()
  const browsers = make()
  await browsers.connect('edge-aberto')
  const work = await ExternalBrowser.inOpen(await browsers.work('edge-aberto'), size)
  await work.open(`${origin}/teste`)
  // Uma página que nunca responde não chega a ser anunciada pelo Playwright.
  await work.evaluate(`void window.open('/lenta')`)
  await vi.waitFor(async () => expect(await tabs(port)).toHaveLength(3))
  await work.close()
  await vi.waitFor(async () => expect(await tabs(port)).toEqual(['/pessoal']))
  const late = browsers.work('edge-aberto').catch(() => null)
  await browsers.disconnect('edge-aberto')
  await late
  await vi.waitFor(async () => expect(await tabs(port)).toEqual(['/pessoal']))
}, 40_000)

it('um agendamento ou a IDE não pedem a autorização pela pessoa', async () => {
  const browsers = make()
  await expect(browsers.work('edge-aberto')).rejects.toThrow('não está ligado')
  expect(states).toEqual([])
})

it('explica como ligar o acesso, também com o arquivo de um navegador que já fechou', async () => {
  const browsers = make()
  await expect(browsers.connect('edge-aberto')).rejects.toThrow('edge://inspect/#remote-debugging')
  writeFileSync(join(dir, 'DevToolsActivePort'), '1\n/devtools/browser/x')
  await expect(browsers.connect('chrome-aberto')).rejects.toThrow('chrome://inspect/#remote-debugging')
  expect(browsers.state).toEqual({ 'edge-aberto': 'desligado', 'chrome-aberto': 'desligado' })
})

it('sem a autorização, nada é aberto: recusa, demora e desistência', async () => {
  let refuse = false
  const silent = createSocket((socket) => {
    socket.on('error', () => {})
    if (refuse) socket.once('data', () => socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'))
  })
  await new Promise<void>((done) => silent.listen(0, '127.0.0.1', done))
  writeFileSync(join(dir, 'DevToolsActivePort'), `${(silent.address() as AddressInfo).port}\n/devtools/browser/x`)
  await expect(make(300).connect('edge-aberto')).rejects.toThrow('não recebeu a autorização a tempo')
  const browsers = make()
  const waiting = browsers.connect('edge-aberto')
  expect(browsers.state['edge-aberto']).toBe('aguardando')
  await Promise.all([expect(waiting).rejects.toThrow('cancelada'), browsers.disconnect('edge-aberto')])
  refuse = true
  await expect(make().connect('edge-aberto')).rejects.toThrow('não autorizou')
  silent.close()
})
