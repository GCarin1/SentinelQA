import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ExternalBrowser } from '../src/main/browsers/external'
import { Driver } from '../src/main/driver'
import { ProjectFolder } from '../src/main/project-files'
import { Store } from '../src/main/store'
import { spotsOf, type Accepted, type Problem } from '../src/shared/problems'
import type { ProjectContent, ProjectTest } from '../src/shared/project'
import type { LeafStep, Step, TestCase } from '../src/shared/steps'
import { TestApp } from './app'
import { chrome } from './chrome'

process.env['SENTINELQA_CHROME'] ??= chrome ?? ''
vi.setConfig({ testTimeout: 120_000 })

const session = randomUUID().slice(0, 8)
const stored = randomUUID().slice(0, 8) + randomUUID().slice(0, 8)

/** Um segundo cookie de login é um lugar novo para o mesmo problema. */
let extra = false
const hits: string[] = []
const body = (more = '') => `<!doctype html><html lang="pt-BR"><title>Loja</title><link rel="icon" href="data:,"><body><h1>Loja</h1>${more}`
const ERROR = 'at com.loja.Pedido.salvar(Pedido.java:42)'
const DEFECT = body(`<script src="/jquery.js"></script><script>localStorage.setItem('access_token', '${stored}')</script>`)

const server: Server = createServer((request, response) => {
  const { pathname } = new URL(request.url!, 'http://x')
  hits.push(pathname)
  const html = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  if (pathname === '/jquery.js') return void response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }).end('/*! jQuery v1.12.4 | (c) jQuery Foundation */\nwindow.biblioteca = true')
  if (pathname === '/defeito') {
    const cookies = [`sessao=${session}; Path=/`, ...(extra ? [`auth=${session}; Path=/`] : [])]
    return void response.writeHead(200, { ...html, 'Set-Cookie': cookies }).end(DEFECT)
  }
  if (pathname === '/correta')
    return void response
      .writeHead(200, { ...html, 'Content-Security-Policy': "default-src 'self'; frame-ancestors 'self'", 'X-Content-Type-Options': 'nosniff', 'Set-Cookie': 'sessao=ok; Path=/; HttpOnly; SameSite=Lax' })
      .end(body())
  if (pathname === '/velha') return void response.writeHead(302, { Location: '/defeito' }).end()
  // Um pedido que nunca termina, e um que chega depois da página pronta.
  if (pathname === '/ao-vivo' || pathname === '/tarde')
    return void response
      .writeHead(200, { ...html, 'Content-Security-Policy': "default-src 'self'; script-src 'nonce-abc'; frame-ancestors 'self'", 'X-Content-Type-Options': 'nosniff' })
      .end(body(`<script nonce="abc">fetch('/${pathname === '/tarde' ? 'pedidos' : 'eventos'}')</script>`))
  if (pathname === '/eventos') return void response.writeHead(200, { 'Content-Type': 'text/event-stream' }).write('data: 1\n\n')
  if (pathname === '/pedidos') return void setTimeout(() => response.writeHead(200, { 'Content-Type': 'text/plain' }).end(ERROR), 300)
  response.writeHead(404).end()
})
let origin = ''
const temps: string[] = []
const temp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'sentinel-seg-'))
  temps.push(dir)
  return dir
}

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const open = (path: string): Step => ({ action: 'abrir', url: `${origin}${path}` })
const check = (accepted?: Accepted[]): LeafStep => ({ action: 'ver-seguranca', impact: 'moderado', ...(accepted ? { accepted } : {}) })

describe('no aplicativo, no embutido e no Chrome', () => {
  const sentinel = new TestApp('return {}')
  let ui: TestApp['ui']
  const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
  const button = (name: string) => ui.getByRole('button', { name, exact: true })
  const dialog = () => ui.getByRole('dialog')
  const region = () => ui.getByRole('region', { name: 'Problemas de segurança', exact: true })
  const find = async (name: string) => (await api<TestCase[]>('listTests')).find((item) => item.name === name)!
  const create = (name: string, steps: Step[]) => api<TestCase>('saveTest', { id: null, feature: 'Loja', name, folder: '', tags: [], covers: [], examples: null, steps })
  const run = async (name: string, testBrowser: 'embutido' | 'chrome') => {
    await api('setSettings', { testBrowser })
    return (await api<TestCase>('runTest', (await find(name)).id)).lastRun!
  }
  const spots = (problems: Problem[] = [], state = 'falha') => problems.filter((item) => item.state === state).flatMap((item) => spotsOf(item).map(({ place }) => `${item.rule} ${place}`)).sort()

  beforeAll(async () => {
    const store = new Store(join(sentinel.dir, 'dados'))
    store.saveSettings({ testBrowser: 'chrome', testWindow: false })
    store.close()
    await sentinel.launch()
    ui = sentinel.ui
  }, 60_000)
  afterAll(async () => {
    await sentinel.app?.close()
  }, 20_000)

  it('o passo não faz pedido nenhum ao servidor', async () => {
    sentinel.explainFailure()
    await create('Sem o passo', [open('/defeito'), { action: 'ver-texto', value: 'Loja' }])
    await create('Com o passo', [open('/defeito'), { action: 'ver-texto', value: 'Loja' }, check(), check()])
    for (const browser of ['embutido', 'chrome'] as const) {
      const requests = async (name: string) => {
        const before = hits.length
        const result = await run(name, browser)
        await new Promise((done) => setTimeout(done, 1000))
        return { result, list: hits.slice(before).sort() }
      }
      const without = await requests('Sem o passo')
      const with_ = await requests('Com o passo')
      expect(with_.result, browser).toMatchObject({ ok: false, failedStep: 2 })
      expect([browser, with_.list]).toEqual([browser, without.list])
    }
  })

  it('um redirecionamento, um pedido sem fim e um que chega depois', async () => {
    await create('Velha', [open('/velha'), check()])
    // Outro nome, para não herdar o cookie e o token que a página com defeito deixou no navegador embutido.
    const clean = (path: string): Step => ({ action: 'abrir', url: `${origin.replace('127.0.0.1', 'localhost')}${path}` })
    await create('Ao vivo', [clean('/ao-vivo'), check()])
    await create('Tarde', [clean('/tarde'), check()])
    for (const browser of ['embutido', 'chrome'] as const) {
      expect((await run('Velha', browser)).message, browser).toContain('de segurança de gravidade média ou pior')
      expect(await run('Ao vivo', browser), browser).toMatchObject({ ok: true })
      expect(spots((await run('Tarde', browser)).problems), browser).toEqual(['erro-interno GET /pedidos, pilha de erro do Java'])
    }
  })

  it('acha as mesmas regras nos dois, aceito pela tela passa, e um lugar novo derruba de novo', async () => {
    sentinel.explainFailure()
    await create('Aceitar', [open('/defeito'), check()])
    const chrome_ = await run('Aceitar', 'chrome')
    const embedded = await run('Aceitar', 'embutido')
    for (const result of [chrome_, embedded]) {
      expect(result).toMatchObject({ ok: false, failedStep: 1 })
      expect(result.message).toContain('de segurança de gravidade média ou pior')
      expect(JSON.stringify(result)).not.toContain(session)
      expect(JSON.stringify(result)).not.toContain(stored)
    }
    expect(spots(chrome_.problems).map((item) => item.split(' ')[0])).toEqual(expect.arrayContaining(['biblioteca-jquery', 'cookie-httponly', 'csp-ausente', 'quadro', 'token-no-armazenamento']))
    expect(spots(embedded.problems)).toEqual(spots(chrome_.problems))

    await button('Testes').click()
    await sentinel.openItem('Aceitar')
    await region().waitFor()
    for (const { title } of embedded.problems!.filter(({ state }) => state === 'falha')) {
      const item = region().locator('details.pb', { hasText: title }).first()
      if (!(await item.evaluate((el) => (el as HTMLDetailsElement).open))) await item.locator('> summary').click()
      await button(`Aceitar este problema: ${title}`).click()
      await dialog().getByRole('heading', { name: 'Aceitar este problema?' }).waitFor()
      await dialog().getByRole('textbox', { name: 'Motivo (obrigatório)' }).fill('Ambiente de teste')
      await dialog().getByRole('textbox', { name: 'Quem aceita' }).fill('Ana')
      await dialog().getByRole('button', { name: 'Aceitar problema' }).click()
      await dialog().waitFor({ state: 'hidden' })
    }
    for (const browser of ['embutido', 'chrome'] as const) {
      const result = await run('Aceitar', browser)
      expect([browser, result.ok, result.message]).toEqual([browser, true, null])
      expect(spots(result.problems, 'aceito')).toEqual(spots(chrome_.problems))
    }
    extra = true
    for (const browser of ['chrome', 'embutido'] as const) {
      const result = await run('Aceitar', browser)
      expect([browser, result.ok, spots(result.problems)]).toEqual([browser, false, ['cookie-httponly cookie auth']])
    }
    extra = false
    expect(sentinel.errors).toEqual([])
  })
})

describe('o projeto exportado, executado com @playwright/test', () => {
  let browser: ExternalBrowser
  beforeAll(async () => {
    browser = await ExternalBrowser.launch({ id: 'chrome', viewport: { width: 1000, height: 700 }, visible: false } as never)
  }, 60_000)
  afterAll(async () => {
    await browser?.close()
  })

  async function engine() {
    let problems: Omit<Problem, 'step' | 'part'>[] = []
    const driver = new Driver(browser, null, (list) => (problems = list))
    const signal = new AbortController().signal
    await driver.perform(open('/defeito') as LeafStep, signal)
    await driver.perform(check(), signal).catch(() => {})
    return problems.filter(({ state }) => state === 'falha')
  }

  it('falha na página com defeito, passa na correta e com tudo aceito, também dentro de um fluxo', async () => {
    const found = await engine()
    const all: Accepted[] = found.map((item) => ({ rule: item.rule, title: item.title, elements: spotsOf(item).map(({ place }) => place), reason: 'Ambiente de teste', by: 'Ana', at: '2026-12-01' }))
    const flows = [
      { uid: randomUUID(), name: 'Conferir tudo', params: [], steps: [check()] },
      { uid: randomUUID(), name: 'Conferir o conhecido', params: [], steps: [check(all)] },
    ]
    const use = (method: string): Step => ({ action: 'usar', method, values: {} })
    const simulated: Step = { action: 'simular', url: '/pedidos', method: '', effect: 'resposta', status: 500, body: ERROR } as Step
    const cases: [string, string, Step | Step[], boolean][] = [
      ['com defeito', '/defeito', check(), false],
      ['correta', '/correta', check(), true],
      ['tudo aceito', '/defeito', check(all), true],
      ['aceite vencido', '/defeito', check(all.map((item) => ({ ...item, until: '2020-01-01' }))), false],
      ['fluxo com defeito', '/defeito', use('Conferir tudo'), false],
      ['fluxo aceito', '/defeito', use('Conferir o conhecido'), true],
      ['redirecionado', '/velha', check(), false],
      ['pedido sem fim', '/ao-vivo', check(), true],
      ['pedido simulado', '/correta', [simulated, open('/tarde'), check()], true],
    ]
    const content: ProjectContent = {
      id: randomUUID(),
      name: 'Loja',
      tests: cases.map(([name, path, step], index): ProjectTest => ({ uid: randomUUID(), feature: 'Acesso', name, steps: [open(path), step].flat(), examples: null, tags: [], covers: [], viewport: null, folder: '', createdAt: `2026-12-23T10:${10 + index}:00.000Z` })),
      screens: [],
      methods: flows,
      suites: [],
      environments: [{ name: 'Um', site: origin, api: '', data: [] }],
      data: [],
      login: null,
    }
    const dir = temp()
    ProjectFolder.create(dir, content, { secrets: { get: () => '', set: () => {} }, copies: temp() })
    symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'dir')
    writeFileSync(join(dir, 'aqui.config.ts'), `import base from './playwright.config'\nexport default { ...base, use: { ...base.use, launchOptions: ${JSON.stringify(chrome ? { executablePath: chrome } : { channel: 'chrome' })} } }\n`)
    const node = (args: string[]) =>
      new Promise<string>((done) => {
        const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(QA_|CI$|NODE_OPTIONS$|VITEST|FORCE_COLOR)/.test(name))) as Record<string, string>
        execFile(process.execPath, args, { cwd: dir, env, timeout: 90_000, maxBuffer: 20 * 1024 * 1024 }, (_error, stdout, stderr) => done(`${stdout}\n${stderr}`))
      })
    expect((await node([join(dir, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', dir])).trim()).toBe('')
    const out = await node([join(dir, 'node_modules/@playwright/test/cli.js'), 'test', '--config=aqui.config.ts', '--reporter=json', '--workers=1', '--retries=0'])
    interface Suite {
      suites?: Suite[]
      specs?: { title: string; tests: { results: { status: string; error?: { message: string } }[] }[] }[]
    }
    const results = new Map<string, { ok: boolean; error: string }>()
    const walk = (suite: Suite) => {
      for (const spec of suite.specs ?? []) {
        const [result] = spec.tests[0]!.results
        results.set(spec.title, { ok: result!.status === 'passed', error: (result!.error?.message ?? '').replace(/\u001b\[[\d;]*m/g, '') })
      }
      suite.suites?.forEach(walk)
    }
    ;(JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as { suites: Suite[] }).suites.forEach(walk)
    expect(results.size).toBe(cases.length)
    for (const [name, , , passes] of cases) {
      const { ok, error } = results.get(name)!
      expect([name, ok, passes ? error : ''], error).toEqual([name, passes, ''])
      if (passes) continue
      expect(error).toContain('Problemas de segurança')
      // As bibliotecas são conferidas só pelo aplicativo.
      for (const item of found.filter(({ rule }) => !rule.startsWith('biblioteca-'))) expect([name, error]).toEqual([name, expect.stringContaining(item.title)])
      expect(error).not.toContain(session)
      expect(error).not.toContain(stored)
    }
    expect(readFileSync(join(dir, 'core/seguranca.ts'), 'utf8')).toContain('verSeguranca')
  }, 240_000)
})
