import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { chrome } from './chrome'

process.env['SENTINELQA_CHROME'] ??= chrome ?? ''

const sentinel = new TestApp(`
  const url = /http:\\/\\/[\\d.:]+/.exec(prompt)[0]
  return { mensagem: 'ok', bugs: [], acoes: [{ acao: 'abrir', url: url + '/painel' }, { acao: 'ver-texto', valor: 'Olá, Ana' }], teste: { funcionalidade: 'Painel', cenario: 'Agente no navegador aberto' }, concluido: true }
`)
const dir = join(sentinel.dir, 'navegador-da-pessoa')
let person: ChildProcess
let server: Server
let origin = ''
let port = ''
let ui: TestApp['ui']
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const go = (name: string) => ui.getByRole('button', { name, exact: true }).click()
const tabs = async () => ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; url: string }[]).filter(({ type }) => type === 'page').map(({ url }) => url.replace(origin, ''))
const bar = () => ui.getByRole('status', { name: 'Chrome aberto' })
let id = 0

/** Sem a opção ligada, o navegador não publica porta nenhuma. A porta fixa equivale à pessoa já ter autorizado. */
async function open() {
  person = spawn(chrome!, ['--no-sandbox', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `${origin}/entrar`], { stdio: 'ignore' })
  port = await vi.waitFor(() => readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]!, { timeout: 20_000 })
  await vi.waitFor(async () => expect(await tabs()).toEqual(['/entrar']), { timeout: 10_000 })
}

beforeAll(async () => {
  mkdirSync(dir)
  process.env['SENTINELQA_NAVEGADOR_ABERTO'] = dir
  server = createServer((request, response) => {
    const html = { 'Content-Type': 'text/html; charset=utf-8' }
    if (request.url === '/entrar') return void response.writeHead(200, { ...html, 'Set-Cookie': 'login=ana; Path=/' }).end('<title>Entrou</title>')
    const inside = request.headers.cookie?.includes('login=ana')
    response.writeHead(200, html).end(`<!doctype html><title>Painel</title><h1>${inside ? 'Olá, Ana' : 'Entre'}</h1><button onclick="this.nextSibling.textContent='Salvo'">Salvar</button><p></p>`)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  const steps = [
    { action: 'abrir', url: `${origin}/painel` },
    { action: 'ver-texto', value: 'Olá, Ana' },
  ]
  id = (await api<{ id: number }>('saveTest', { id: null, feature: 'Painel', name: 'Abre', folder: '', tags: [], covers: [], steps, examples: null })).id
  await ui.reload()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  person?.kill('SIGKILL')
  server?.closeAllConnections()
  server?.close()
  delete process.env['SENTINELQA_NAVEGADOR_ABERTO']
}, 20_000)

it('avisa do login real, ensina a ligar e explica quando o acesso está desligado', async () => {
  await ui.getByRole('button', { name: /^Testes/ }).first().click()
  await sentinel.runOptions()
  await ui.locator('.run-options').getByLabel('Navegador').first().selectOption('chrome-aberto')
  await ui.getByText(/vão agir com o seu login real/).waitFor()
  await ui.getByText('chrome://inspect/#remote-debugging').waitFor()
  await sentinel.uiShot('navegador-aberto-desligado')
  await go('Copiar o endereço')
  expect(await sentinel.app.evaluate(({ clipboard }) => clipboard.readText())).toBe('chrome://inspect/#remote-debugging')
  await go('Ligar ao Chrome')
  await ui.getByText(/não está aberto com o acesso ligado/).waitFor()
  // Executar sem a ligação explica o motivo, e não abre outro navegador no lugar.
  const outcome = await api<{ lastRun: unknown }>('runTest', id).then(({ lastRun }) => JSON.stringify(lastRun), (error: Error) => error.message)
  expect(outcome).toContain('não está ligado')
})

it('o teste roda com o login da pessoa, em uma janela nova, e as abas dela não mudam', async () => {
  await open()
  await go('Ligar ao Chrome')
  await bar().waitFor()
  await sentinel.uiShot('navegador-aberto-ligado')
  expect((await api<{ lastRun: { ok: boolean } }>('runTest', id)).lastRun).toMatchObject({ ok: true, browser: 'chrome-aberto' })
  expect(await tabs()).toEqual(['/entrar'])
}, 40_000)

it('um teste de sessão limpa não usa o login da pessoa', async () => {
  await api('setSession', id, 'limpa')
  expect((await api<{ lastRun: { ok: boolean } }>('runTest', id)).lastRun.ok).toBe(false)
  expect(await tabs()).toEqual(['/entrar'])
}, 40_000)

it('o agente trabalha no navegador aberto e salva o teste', async () => {
  await api('startAgent', { goal: `Confira ${origin}`, context: '', docs: [], mode: 'teste', browser: 'chrome-aberto', viewport: null, displayId: null, showWindow: true, useLogin: false })
  await vi.waitFor(async () => expect((await api<{ name: string }[]>('listTests')).map(({ name }) => name)).toContain('Agente no navegador aberto'), { timeout: 20_000 })
  await vi.waitFor(async () => expect(await tabs()).toEqual(['/entrar']), { timeout: 10_000 })
}, 40_000)

it('grava um teste na janela aberta no navegador da pessoa', async () => {
  await go('Navegador')
  await ui.getByLabel('Site para testar').fill(`${origin}/painel`)
  await go('Abrir site')
  await vi.waitFor(async () => expect(await ui.locator('.statusbar').innerText()).toContain('Painel'))
  await go('Gravar teste')
  await ui.getByText('Gravar no meu navegador').click()
  await go('Chrome aberto')
  await sentinel.uiShot('navegador-aberto-gravar')
  await go('Gravar nele')
  await ui.getByText(/Use a janela que abriu no Chrome/).waitFor()
  // A pessoa usa a página: uma segunda ligação, só do teste, faz o papel dela.
  const hands = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
  const page = await vi.waitFor(() => {
    const found = hands.contexts()[0]!.pages().find((item) => item.url().endsWith('/painel'))
    if (!found) throw new Error('A janela da gravação não abriu.')
    return found
  }, 10_000)
  await page.getByRole('button', { name: 'Salvar' }).click()
  const lines = ui.getByRole('complementary', { name: 'Gravação' }).locator('ol.steps li')
  await vi.waitFor(async () => expect(await lines.count()).toBe(2), { timeout: 5000 })
  await go('Verificar elemento')
  const box = (await page.locator('h1').boundingBox())!
  await vi.waitFor(async () => {
    await page.mouse.move(box.x + 10, box.y + 10)
    await page.mouse.click(box.x + 12, box.y + 10)
    expect(await lines.allInnerTexts()).toEqual(expect.arrayContaining([expect.stringContaining('Olá, Ana')]))
  }, { timeout: 8000 })
  await hands.close()
  await ui.getByLabel('Funcionalidade').fill('Painel')
  await ui.getByLabel('Cenário').fill('Gravado')
  await go('Salvar teste')
  await vi.waitFor(async () => expect((await api<{ name: string }[]>('listTests')).map(({ name }) => name)).toContain('Gravado'))
  await vi.waitFor(async () => expect(await tabs()).toEqual(['/entrar']), { timeout: 5000 })
}, 60_000)

it('desligar ou sair no meio do trabalho deixa só as abas da pessoa', async () => {
  await bar().getByRole('button', { name: 'Desligar' }).click()
  await bar().waitFor({ state: 'detached' })
  expect(await tabs()).toEqual(['/entrar'])
  await api('connectBrowser', 'chrome-aberto')
  await go('Navegador')
  await go('Gravar teste')
  await ui.getByText('Gravar no meu navegador').click()
  await go('Chrome aberto')
  await go('Gravar nele')
  await vi.waitFor(async () => expect((await tabs()).sort()).toEqual(['/entrar', '/painel']), { timeout: 10_000 })
  await sentinel.app.close()
  await vi.waitFor(async () => expect(await tabs()).toEqual(['/entrar']), { timeout: 5000 })
  expect(person.exitCode).toBeNull()
}, 40_000)
