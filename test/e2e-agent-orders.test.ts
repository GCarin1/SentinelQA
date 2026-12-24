import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { McpClient } from './mcp-client'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'
// Cada pedido traz "roteiro NOME": a rodada n espera o arquivo NOME-n.json aparecer na pasta falas.
const sentinel = new TestApp(`
  const fs = require('node:fs'), path = require('node:path')
  const dir = path.join(process.env.HOME, 'falas')
  const nome = /roteiro (\\w+)/.exec(prompt.split('<pedido>')[1])[1]
  let n = 1
  while (fs.existsSync(path.join(dir, nome + '-' + n + '.pedido'))) n++
  fs.writeFileSync(path.join(dir, nome + '-' + n + '.pedido'), prompt)
  const file = path.join(dir, nome + '-' + n + '.json')
  const limite = Date.now() + 40000
  while (!fs.existsSync(file) && Date.now() < limite) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40)
  return { mensagem: 'Rodada ' + n, acoes: [], bugs: [], concluido: false, ...JSON.parse(fs.readFileSync(file, 'utf8')) }
`)
const dir = join(sentinel.home, 'falas')
let ui: TestApp['ui']
const servers: Server[] = []
const open = async (title: string, hits: string[]) => {
  const server = createServer((request, response) => {
    hits.push(request.url!)
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html><title>${title}</title><h1>${title}</h1><p>Itens</p>`)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  servers.push(server)
  return `127.0.0.1:${(server.address() as AddressInfo).port}`
}
const shopHits: string[] = []
const otherHits: string[] = []
let shop = ''
let other = ''
const api = <T>(name: string, ...args: unknown[]): Promise<T> =>
  ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const say = (name: string, n: number, reply: object) => writeFileSync(join(dir, `${name}-${n}.json`), JSON.stringify(reply))
const asked = (name: string, n: number) => vi.waitFor(() => { if (!existsSync(join(dir, `${name}-${n}.pedido`))) throw new Error(`sem ${name}-${n}`) }, { timeout: 15_000, interval: 30 })
const promptOf = (name: string, n: number) => readFileSync(join(dir, `${name}-${n}.pedido`), 'utf8')
const agent = (id: number) => ui.evaluate((id) => new Promise<any>((resolve) => { const off = (window as any).sentinel.on('agents', (all: any[]) => { resolve(all.find((a) => a.id === id)); setTimeout(() => off?.()) }) }), id)
const start = (goal: string, more: object = {}) =>
  api<number>('startAgent', { goal, context: '', docs: [], mode: 'tarefa', browser: 'embutido', viewport: null, displayId: null, showWindow: false, useLogin: false, useProfile: false, app: null, ai: { connector: 'claude', model: 'haiku' }, duration: 'curta', ...more })
const until = (id: number, test: (state: any) => boolean, timeout = 15_000) =>
  vi.waitFor(async () => { const state = await agent(id); if (!test(state)) throw new Error(JSON.stringify(state)); return state }, { timeout, interval: 100 })
const texts = (state: any): string => state.entries.map((e: any) => `${e.text} ${e.detail ?? ''}`).join('\n')

beforeAll(async () => {
  mkdirSync(dir, { recursive: true })
  mkdirSync(join(sentinel.home, '.cursor'))
  shop = await open('Loja', shopHits)
  other = await open('Outro sistema', otherHits)
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  for (const s of servers) { s.closeAllConnections(); s.close() }
}, 20_000)

it('um endereço sem http não passa para outro servidor, e um caminho segue da página aberta', async () => {
  const id = await start(`roteiro barreira abra http://${shop}/`)
  say('barreira', 1, { acoes: [{ acao: 'abrir', url: `http://${shop}/` }] })
  say('barreira', 2, { acoes: [{ acao: 'abrir', url: `http://${other}/com` }] })
  say('barreira', 3, { acoes: [{ acao: 'abrir', url: `${other}/sem` }] })
  say('barreira', 4, { acoes: [{ acao: 'abrir', url: `//${other}/barras` }] })
  say('barreira', 5, { acoes: [{ acao: 'abrir', url: '/pedidos' }] })
  say('barreira', 6, { concluido: true })
  const state = await until(id, (s) => !s.running, 40_000)
  expect(texts(state).match(/está fora do sistema testado/g)).toHaveLength(3)
  expect(otherHits.filter((url) => url !== '/favicon.ico')).toEqual([])
  expect(shopHits).toContain('/pedidos')
}, 60_000)

it('um e-mail no pedido não troca o site em teste', async () => {
  const id = await start('roteiro email entre com ana.silva@exemplo.com e confira o carrinho')
  say('email', 1, { concluido: true })
  const state = await until(id, (s) => !s.running)
  expect(promptOf('email', 1)).toContain(shop)
  expect(state.title).not.toContain('exemplo.com')
}, 30_000)

it('a orientação enviada enquanto a IA pensa vale mais que esperar a pessoa', async () => {
  const id = await start(`roteiro espera abra http://${shop}/`)
  await asked('espera', 1)
  await api('instructAgent', id, 'Não precisa entrar, siga sem login')
  say('espera', 1, { aguardar: 'Entre no sistema.' })
  await asked('espera', 2)
  expect(promptOf('espera', 2)).toContain('Não precisa entrar')
  say('espera', 2, { concluido: true })
  await until(id, (s) => !s.running)
}, 40_000)

it('concluir ou orientar na última rodada ainda ganha uma rodada, sem erro', async () => {
  for (const [name, act] of [['fim', 'concludeAgent'], ['ultima', 'instructAgent']] as const) {
    const id = await start(`roteiro ${name} abra http://${shop}/`)
    say(name, 1, { acoes: [{ acao: 'abrir', url: `http://${shop}/` }] })
    for (let n = 2; n < 12; n++) say(name, n, { mensagem: `Passo ${n}`, acoes: [{ acao: 'abrir', url: `http://${shop}/item-${n}` }] })
    await asked(name, 12)
    await api(act, id, ...(act === 'instructAgent' ? ['Confira também o rodapé'] : []))
    say(name, 12, { acoes: [{ acao: 'abrir', url: `http://${shop}/item-12` }] })
    say(name, 13, { concluido: true })
    const state = await until(id, (s) => !s.running, 20_000)
    if (act === 'instructAgent') expect(promptOf(name, 13)).toContain('Confira também o rodapé')
    else expect(promptOf(name, 13)).toContain('O usuário pediu para concluir agora')
    expect(texts(state)).toContain('Concluído.')
    expect(state.turn).toBeLessThanOrEqual(state.turns)
  }
}, 90_000)

it('um agente que está concluindo recusa a orientação em vez de perdê-la', async () => {
  const id = await start(`roteiro concluindo abra http://${shop}/`)
  await asked('concluindo', 1)
  await api('concludeAgent', id)
  await expect(api('instructAgent', id, 'Antes de terminar confira o total')).rejects.toThrow('está concluindo')
  say('concluindo', 1, { concluido: true })
  say('concluindo', 2, { concluido: true })
  await until(id, (s) => !s.running)
}, 40_000)

it('a IDE para quando a pessoa interrompe durante a abertura, e não encerra sem ler a orientação', async () => {
  await api('connectIde', 'cursor')
  const { mcpServers } = JSON.parse(readFileSync(join(sentinel.home, '.cursor', 'mcp.json'), 'utf8'))
  const ide = new McpClient(mcpServers.sentinelqa, 'cursor-teste')
  await ide.start()
  const find = (goal: string) => ui.evaluate((goal) => new Promise<any>((resolve) => { const off = (window as any).sentinel.on('agents', (all: any[]) => { resolve(all.find((a) => a.goal === goal)); setTimeout(() => off?.()) }) }), goal)
  try {
    await ui.evaluate(() => {
      const done = new Set<number>()
      ;(window as any).sentinel.on('agents', (all: any[]) => { for (const a of all) if (a.running && a.goal === 'Parar cedo' && !done.has(a.id)) { done.add(a.id); void (window as any).sentinel.stopAgent(a.id) } })
    })
    await expect(ide.tool('navegador_iniciar', { url: `http://${shop}/`, objetivo: 'Parar cedo', navegador: 'chrome', mostrar_janela: false })).rejects.toThrow('interrompida')
    await vi.waitFor(async () => expect((await find('Parar cedo')).running).toBe(false), { timeout: 15_000 })
    await ide.tool('navegador_iniciar', { url: `http://${shop}/`, objetivo: 'Ver a loja' })
    await api('instructAgent', (await find('Ver a loja')).id, 'Confira também o rodapé')
    const answer = await ide.tool('navegador_encerrar')
    expect(answer).toContain('Confira também o rodapé')
    expect((await find('Ver a loja')).running).toBe(true)
    expect(await ide.tool('navegador_encerrar')).toBe('Navegador encerrado.')
  } finally {
    ide.stop()
  }
}, 90_000)
