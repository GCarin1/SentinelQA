import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/types'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

/** Dois cenários seguidos: o segundo começa depois da troca de cenário, que em sessão comum apaga o login. */
const sentinel = new TestApp(`
  const parte = (nome) => prompt.split('\\n<' + nome + '>\\n')[1].split('</' + nome + '>')[0]
  const url = /http:\\/\\/[\\d.:]+/.exec(parte('pedido'))[0]
  const segundo = parte('historico').includes('Novo cenário')
  return { mensagem: 'ok', bugs: [], acoes: [{ acao: 'abrir', url: url + '/painel' }, { acao: 'ver-texto', valor: segundo ? 'Relatórios' : 'Painel' }], teste: { funcionalidade: 'Painel', cenario: segundo ? 'Segundo' : 'Primeiro' }, concluido: segundo }
`)
const sessions = new Set<string>()
let server: Server
let origin = ''
let ui: TestApp['ui']
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const profile = async () => (await api<{ chrome: { saved: boolean; inUse: boolean } }>('browserProfiles')).chrome
const folder = () => join(sentinel.dir, 'dados', 'navegadores', 'chrome')
/** Fecha a janela do perfil que este teste abriu, como a pessoa faria. */
const closeWindow = () => {
  const mine = readdirSync('/proc').filter((pid) => {
    if (!/^\d+$/.test(pid)) return false
    try {
      const command = readFileSync(`/proc/${pid}/cmdline`, 'utf8')
      return command.includes(`--user-data-dir=${folder()}`) && !command.includes('--type=')
    } catch {
      return false
    }
  })
  for (const pid of mine) process.kill(Number(pid), 'SIGTERM')
  return mine.length
}
let id = 0
const run = async () => (await api<{ lastRun: { ok: boolean } }>('runTest', id)).lastRun.ok

beforeAll(async () => {
  server = createServer((request, response) => {
    const html = (text: string, headers = {}) => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...headers }).end(text)
    const known = sessions.has(/sessao=([\w-]+)/.exec(request.headers.cookie ?? '')?.[1] ?? '')
    if (request.url === '/painel') return html(known ? '<!doctype html><title>Painel</title><h1>Painel</h1><p>Relatórios</p>' : '<!doctype html><title>Login</title><h1>Entre</h1>')
    if (request.url !== '/') return response.writeHead(404).end()
    // Só o navegador da pessoa chega aqui, e ela entra. O cookie não tem validade, como é comum em login de empresa.
    if (request.headers['user-agent']?.includes('Electron')) return html('<!doctype html><title>Embutido</title>')
    const session = randomUUID()
    sessions.add(session)
    html('<!doctype html><title>Entrou</title>', { 'Set-Cookie': `sessao=${session}; HttpOnly; Path=/` })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await api('setSettings', { testBrowser: 'chrome', testWindow: true, testProfile: true })
  const steps = [
    { action: 'abrir', url: `${origin}/painel` },
    { action: 'ver-texto', value: 'Painel' },
  ]
  id = (await api<{ id: number }>('saveTest', { id: null, feature: 'Painel', name: 'Abre', folder: '', tags: [], covers: [], steps, examples: null })).id
  await ui.reload()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('a pessoa entra uma vez no perfil, e os testes e os agentes seguintes já estão dentro', async () => {
  expect(DEFAULT_SETTINGS.testProfile).toBe(false)
  expect(await run()).toBe(false)

  await api('navigate', origin)
  await ui.getByRole('button', { name: /^Testes/ }).first().click()
  await ui.getByRole('button', { name: /Como executar/ }).click()
  await ui.getByLabel('Usar o perfil do SentinelQA no Chrome').waitFor()
  await sentinel.uiShot('perfil-proprio')
  await ui.getByRole('button', { name: 'Abrir para entrar' }).click()
  // Aberto pela pessoa, o perfil não atende um teste, e o aviso diz o que fazer.
  await vi.waitFor(async () => expect((await profile()).inUse).toBe(true))
  await expect(run()).rejects.toThrow(/já está em uso\. Feche a janela dele/)
  await vi.waitFor(() => expect(sessions.size).toBe(1), 10_000)
  expect(closeWindow()).toBe(1)
  await vi.waitFor(async () => expect(await profile()).toEqual({ saved: true, inUse: false }), 10_000)

  expect(await run()).toBe(true)
  expect(await run()).toBe(true)

  await api('startAgent', { goal: `Teste o painel em ${origin}`, context: '', docs: [], mode: 'teste', browser: 'chrome', viewport: null, displayId: null, showWindow: true, useLogin: false, useProfile: true })
  await ui.getByRole('button', { name: /^Agente/ }).first().click()
  await ui.locator('.entry.fim').waitFor({ timeout: 25_000 })
  const names = (await api<{ name: string }[]>('listTests')).map(({ name }) => name)
  expect(names).toEqual(expect.arrayContaining(['Primeiro', 'Segundo']))
  expect(sessions.size).toBe(1)
}, 90_000)

it('um teste de sessão limpa não usa o perfil, e apagar o perfil tira o login', async () => {
  await api('setSession', id, 'limpa')
  expect(await run()).toBe(false)
  await api('setSession', id, '')
  expect(await run()).toBe(true)

  await ui.getByRole('button', { name: /^Testes/ }).first().click()
  await ui.getByRole('button', { name: /Como executar/ }).click()
  await ui.getByRole('button', { name: 'Apagar o perfil' }).click()
  expect(existsSync(folder())).toBe(true)
  await sentinel.uiShot('perfil-apagar')
  await ui.locator('dialog').getByRole('button', { name: 'Apagar o perfil' }).click()
  await vi.waitFor(() => expect(existsSync(folder())).toBe(false))
  expect(await run()).toBe(false)
}, 60_000)

it('o SentinelQA fecha sem esperar a janela do perfil', async () => {
  await api('openBrowserProfile', 'chrome')
  await vi.waitFor(async () => expect((await profile()).inUse).toBe(true))
  const ended = new Promise<void>((resolve) => sentinel.app.process().once('exit', () => resolve()))
  const closed = sentinel.app.close()
  try {
    await ended
  } finally {
    // O Playwright só considera o aplicativo fechado depois que o navegador solta os canais que herdou.
    expect(closeWindow()).toBe(1)
  }
  // O Chrome que ainda está abrindo ignora o primeiro pedido para fechar.
  await expect.poll(closeWindow).toBe(0)
  await closed
}, 15_000)
