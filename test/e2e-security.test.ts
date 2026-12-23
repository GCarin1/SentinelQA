import { randomUUID } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import type { TestCase } from '../src/shared/steps'
import type { Bug } from '../src/shared/types'
import { TestApp } from './app'

vi.setConfig({ testTimeout: 60_000 })

const session = randomUUID().slice(0, 8)
const stored = randomUUID().slice(0, 8) + randomUUID().slice(0, 8)
const param = randomUUID().slice(0, 8)
const fragment = randomUUID().slice(0, 8)
const SECRETS = [session, stored, param, fragment]

const PAGE = `<!doctype html><html lang="pt-BR"><title>Conta</title><link rel="icon" href="data:,"><body>
<h1>Minha conta</h1>
<script src="/jquery.js"></script>
<script>localStorage.setItem('access_token', '${stored}'); document.body.dataset.pronta = '1'</script>`

/** Cada pedido que chegou ao servidor. */
const hits: string[] = []
let server: Server
let origin = ''
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']

const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const tab = () => ui.getByRole('button', { name: /^Segurança( \d+)?$/ })
const analyzeButton = () => ui.getByRole('button', { name: /^(Analisar esta página|Analisar de novo)$/ })
const finding = (title: string | RegExp) => ui.locator('details.issue', { hasText: title }).first()
const unfold = async (title: string | RegExp) => {
  const item = finding(title)
  await item.waitFor()
  if (!(await item.evaluate((el) => (el as HTMLDetailsElement).open))) await item.locator('> summary').click()
  return item
}
const visit = async (url: string, title: string) => {
  await button('Navegador').click()
  const address = ui.getByLabel('Endereço', { exact: true })
  await address.fill(url)
  await address.press('Enter')
  await ui.locator('.statusbar', { hasText: title }).waitFor()
  await ui.locator('.statusbar', { hasText: 'Carregando' }).waitFor({ state: 'hidden' })
}
const noSecret = (text: string) => {
  for (const value of SECRETS) expect(text).not.toContain(value)
}
const COOKIE = 'Scripts conseguem ler o cookie de login'

beforeAll(async () => {
  server = createServer((request, response) => {
    const { pathname } = new URL(request.url!, 'http://x')
    hits.push(pathname)
    if (pathname === '/jquery.js') return void response.writeHead(200, { 'Content-Type': 'text/javascript' }).end('/*! jQuery v1.12.4 | (c) jQuery Foundation */\nwindow.biblioteca = true')
    if (pathname === '/outra') return void response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Outra</title><link rel="icon" href="data:,"><p>Outra página')
    if (pathname !== '/conta') return void response.writeHead(404).end()
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `sessao=${session}; Path=/` }).end(PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  store.saveSettings({ testBrowser: 'embutido' })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await visit(`${origin}/conta?access_token=${param}#sid=${fragment}`, 'Conta')
}, 60_000)
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('analisa duas vezes sem fazer pedido nenhum, e não mostra valor secreto', async () => {
  sentinel.explainFailure()
  // Espera o que a própria página ainda estiver pedindo.
  await ui.waitForTimeout(1000)
  const before = hits.length
  await tab().click()
  await analyzeButton().click()
  await finding(COOKIE).waitFor()
  await ui.getByRole('button', { name: 'Analisar de novo' }).click()
  await ui.getByRole('button', { name: 'Analisar de novo' }).and(ui.locator(':enabled')).waitFor()
  await ui.waitForTimeout(1000)
  expect(hits.slice(before)).toEqual([])
  for (const title of [COOKIE, 'Token guardado onde qualquer script lê', 'Sem política de conteúdo (CSP)', /jquery 1\.12\.4/, 'Senha ou token no endereço']) await unfold(title)
  await finding(/jquery 1\.12\.4/).getByText(/CVE-\d{4}-\d+/).first().waitFor()
  noSecret(await ui.locator('body').innerText())
  expect(await ui.locator('body').innerText()).not.toContain('Página sem HTTPS')
  expect(sentinel.errors).toEqual([])
})

it('relata um bug só quando a pessoa salva, com severidade, correção, referência e sem valor secreto', async () => {
  sentinel.explainFailure()
  const item = await unfold(COOKIE)
  const report = item.getByRole('button', { name: `Relatar bug: ${COOKIE}`, exact: true })
  await report.focus()
  await ui.keyboard.press('Enter')
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  expect(await api<Bug[]>('listBugs')).toEqual([])
  const description = await ui.getByLabel('Descrição').inputValue()
  for (const part of ['sessao=(oculto)', '### Como corrigir', 'HttpOnly', 'CWE-1004']) expect(description).toContain(part)
  expect(await ui.getByLabel('Severidade').inputValue()).toBe('media')
  noSecret(description)
  // Com um relato aberto, não dá para começar outro.
  expect(await report.isDisabled()).toBe(true)
  await button('Salvar bug').click()
  await ui.getByText(/Bug \d+ salvo\./).waitFor()
  const bugs = await api<Bug[]>('listBugs')
  expect(bugs).toMatchObject([{ title: COOKIE, severity: 'media' }])
  expect(bugs[0]!.description).toContain('CWE-1004')
  noSecret(JSON.stringify(bugs.map(({ images: _images, ...bug }) => bug)))
  expect(sentinel.errors).toEqual([])
})

it('cria um teste que abre a página sem parâmetros e exige a gravidade do achado', async () => {
  sentinel.explainFailure()
  await button('Navegador').click()
  if (!(await finding(COOKIE).isVisible())) await tab().click()
  const item = await unfold(COOKIE)
  await item.getByRole('button', { name: `Criar teste: ${COOKIE}`, exact: true }).click()
  await vi.waitFor(async () => expect(await api<TestCase[]>('listTests')).toHaveLength(1))
  const [test] = await api<TestCase[]>('listTests')
  expect(test!.steps).toEqual([
    { action: 'abrir', url: `${origin}/conta` },
    { action: 'ver-seguranca', impact: 'moderado' },
  ])
  noSecret(JSON.stringify(test))
  expect(sentinel.errors).toEqual([])
})

it('avisa que o resultado é de outra página e desativa relatar e criar', async () => {
  sentinel.explainFailure()
  await visit(`${origin}/conta`, 'Conta')
  if (!(await analyzeButton().isVisible())) await tab().click()
  await analyzeButton().click()
  await unfold(COOKIE)
  await visit(`${origin}/outra`, 'Outra')
  if (!(await analyzeButton().isVisible())) await tab().click()
  await ui.getByText(`Este resultado é de ${origin}/conta.`, { exact: false }).waitFor()
  const item = await unfold(COOKIE)
  expect(await item.getByRole('button', { name: `Relatar bug: ${COOKIE}`, exact: true }).isDisabled()).toBe(true)
  expect(await item.getByRole('button', { name: `Criar teste: ${COOKIE}`, exact: true }).isDisabled()).toBe(true)
  expect(sentinel.errors).toEqual([])
})
