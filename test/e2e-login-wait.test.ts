import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

/** Senhas da pessoa, novas a cada execução. Nenhuma pode chegar à IA. */
const [right, wrong] = [randomUUID(), randomUUID()]
/** Abre o sistema, pede ajuda na tela de login e, depois dela, faz dois cenários. */
const sentinel = new TestApp(`
  const parte = (nome) => prompt.split('\\n<' + nome + '>\\n')[1].split('</' + nome + '>')[0]
  const url = /http:\\/\\/[\\d.:]+/.exec(parte('pedido'))[0]
  const [historico, tela] = [parte('historico'), parte('pagina_atual')]
  const base = { mensagem: 'ok', acoes: [], bugs: [], concluido: false }
  if (tela.includes('Entre com a conta da empresa')) return { ...base, aguardar: 'Entre com a sua conta da empresa.' }
  if (!historico.includes('mandou continuar')) return { ...base, acoes: [{ acao: 'abrir', url }] }
  if (historico.includes('Novo cenário')) return { ...base, acoes: [{ acao: 'abrir', url }, { acao: 'ver-texto', valor: 'Relatórios' }], teste: { funcionalidade: 'Painel', cenario: 'Mostra os relatórios' }, concluido: true }
  return { ...base, acoes: [{ acao: 'abrir', url }, { acao: 'ver-texto', valor: 'Painel' }], teste: { funcionalidade: 'Painel', cenario: 'Abre o painel' } }
`)
/** A tela de login entra sozinha quando a pessoa do teste "digita": primeiro erra, depois acerta. */
const LOGIN = `<!doctype html><title>Login</title><h1>Entre com a conta da empresa</h1><script>
const timer = setInterval(async () => {
  const { senhas } = await (await fetch('/pessoa')).json()
  if (!senhas.length) return
  clearInterval(timer)
  for (const senha of senhas) await fetch('/entrar', { method: 'POST', body: JSON.stringify({ senha }) })
  location.href = '/'
}, 100)</script>`
let typed: string[] = []
let logins = 0
let sessions = new Set<string>()
let server: Server
let origin = ''
let ui: TestApp['ui']
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const go = (name: string) => ui.getByRole('button', { name, exact: true }).click()
const waiting = () => ui.getByRole('alert', { name: 'O agente espera você' })
const start = async (options: object = {}) => {
  ;[typed, logins, sessions] = [[], 0, new Set()]
  const id = await api<number>('startAgent', { goal: `Teste o painel em ${origin}`, context: '', docs: [], mode: 'teste', browser: 'embutido', viewport: null, displayId: null, showWindow: true, useLogin: false, ...options })
  await ui.getByRole('button', { name: /^Agente/ }).first().click()
  return id
}

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      const html = (text: string) => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(text)
      if (request.url === '/pessoa') return response.end(JSON.stringify({ senhas: typed }))
      if (request.url === '/entrar') {
        if (JSON.parse(body).senha !== right) return response.writeHead(401).end('recusado')
        const id = randomUUID()
        sessions.add(id)
        logins++
        return response.writeHead(200, { 'Set-Cookie': `sessao=${id}; HttpOnly; Path=/` }).end()
      }
      return html(sessions.has(/sessao=([\w-]+)/.exec(request.headers.cookie ?? '')?.[1] ?? '') ? '<!doctype html><title>Painel</title><h1>Painel</h1><p>Relatórios</p>' : LOGIN)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

for (const [index, browser] of ['embutido', 'chrome'].entries())
  it(`no ${browser}, o agente espera a pessoa entrar e segue sem ver o que ela digitou`, async () => {
    await start({ browser })
    await waiting().getByText('Entre com a sua conta da empresa.').waitFor()
    await ui.getByText('espera você', { exact: true }).waitFor()
    if (!index) await sentinel.uiShot('espera-login')
    const asked = () => readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8')
    const before = asked().length
    typed = [wrong, right]
    await vi.waitFor(() => expect(logins).toBe(1), 8000)
    // Enquanto a pessoa entra, nada é enviado à IA.
    expect(asked().length).toBe(before)
    await go('Já entrei, continuar')
    // O login deixa uma resposta sem ler ao trocar de página, e ela não pode atrasar os passos seguintes.
    await ui.locator('.entry.fim').waitFor({ timeout: 15_000 })
    // O segundo cenário começou em sessão nova no navegador externo, e o login continuou valendo.
    expect(logins).toBe(1)
    const tests = (await api<TestCase[]>('listTests')).slice(0, 2)
    if (!index) expect(tests.map(({ name }) => name)).toEqual(['Mostra os relatórios', 'Abre o painel'])
    expect(tests.every(({ steps }) => steps[0]!.action === 'abrir' && steps.length === 2)).toBe(true)
    for (const secret of ['/entrar', right, wrong]) expect(asked()).not.toContain(secret)
  }, 60_000)

it('com a janela oculta, o agente explica em vez de esperar', async () => {
  await start({ browser: 'chrome', showWindow: false })
  await ui.locator('.entry.erro').getByText(/A janela do navegador está oculta\. Marque "Abrir também a janela do navegador"/).waitFor({ timeout: 20_000 })
}, 40_000)

it('interromper e concluir terminam a espera', async () => {
  const id = await start({ browser: 'chrome' })
  await waiting().waitFor({ timeout: 15_000 })
  await api('stopAgent', id)
  await waiting().waitFor({ state: 'detached' })
  await ui.locator('.entry.erro').waitFor()

  const other = await start({ browser: 'chrome' })
  await waiting().waitFor({ timeout: 15_000 })
  await api('concludeAgent', other)
  await waiting().waitFor({ state: 'detached' })
  await ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 15_000 })
}, 60_000)
