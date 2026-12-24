import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const html = (title: string, body: string) => `<!doctype html><html lang="pt-BR"><title>${title}</title><meta name="viewport" content="width=device-width">${body}</html>`
const LOGIN = html('Acesso', `<form method="post"><label>Documento <input name="documento"></label><label>Senha <input name="senha" type="password"></label><button>Entrar</button></form>`)
const HOME = html('Início', '<h1>Olá, Joana</h1><a href="/pedidos">Pedidos</a>')
const ORDERS = html('Pedidos', `<h1>Pedidos</h1><button onclick="saida.textContent = 'Compra feita'">Comprar</button><button onclick="saida.textContent = 'Troca feita'">Trocar</button><p id="saida"></p>`)
const STUCK = html('Presa', `<button>Menu</button><div role="dialog" aria-label="Aviso de manutenção" style="position:fixed;inset:0;background:#fff">Aviso</div>`)

/** Uma IA que só segue o lembrete. Depois do primeiro cenário, ela tenta entrar de novo, como a de verdade fez. */
const REPLY = `
  const parte = (nome) => (prompt.split('<' + nome + '>\\n')[1] || '').split('\\n</' + nome + '>')[0]
  const ref = (label) => Number((new RegExp('\\\\[(\\\\d+)\\\\] [^"]*"' + label + '"').exec(prompt) || [])[1])
  const pedido = parte('pedido'), foco = parte('foco'), historico = parte('historico'), tela = parte('pagina_atual')
  const base = { titulo: 'Exploração dos pedidos', mensagem: 'Sigo', acoes: [], bugs: [], concluido: false }
  const origem = /https?:\\/\\/[^\\s/]+/.exec(prompt.split('<pedido>')[1])[0]
  if (pedido.includes('presa')) return { ...base, acoes: tela.includes('Título: Presa') ? [{ acao: 'clicar', ref: ref('Menu') }] : [{ acao: 'abrir', url: origem + '/presa' }] }
  const entrar = [{ acao: 'preencher', ref: ref('Documento'), valor: 'joana' }, { acao: 'preencher', ref: ref('Senha'), valor: 'chave-' + 'da-joana' }, { acao: 'clicar', ref: ref('Entrar') }]
  if (tela.includes('Título: Acesso')) return { ...base, acoes: entrar }
  if (foco.includes('"outros_agentes"')) return { ...base, plano: [{ cenario: 'Comprar' }, { cenario: 'Trocar' }], outros_agentes: [{ tela: 'celular', pedido: 'Explore os pedidos no celular' }], acoes: [{ acao: 'abrir', url: origem + '/entrar' }] }
  if (historico.startsWith('Nada')) return { ...base, plano: [{ cenario: 'Comprar' }, { cenario: 'Trocar' }], acoes: [{ acao: 'abrir', url: origem + '/entrar' }] }
  const atual = foco.includes('"Trocar"') ? 'Trocar' : 'Comprar'
  if (tela.includes('Título: Pedidos')) return { ...base, acoes: [{ acao: 'clicar', ref: ref(atual) }, { acao: 'ver-texto', valor: atual === 'Trocar' ? 'Troca feita' : 'Compra feita' }], teste: { funcionalidade: 'Pedidos', cenario: atual, negativo: atual === 'Trocar' }, concluido: atual === 'Trocar' }
  const teste = Number((/Teste (\\d+) salvo/.exec(historico) || [])[1])
  if (atual === 'Trocar' && !historico.includes('Você já está dentro')) return { ...base, acoes: [{ acao: 'usar-passos', teste, do_passo: 1, ao_passo: 4 }] }
  return { ...base, acoes: [{ acao: 'clicar', ref: ref('Pedidos') }] }
`
const sentinel = new TestApp(REPLY)
let server: Server
let origin = ''
let logins = 0
let ui: TestApp['ui']
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)

beforeAll(async () => {
  server = createServer((request, response) => {
    const signed = /sessao=1/.test(request.headers.cookie ?? '')
    const page = (body: string) => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(body)
    const go = (to: string, headers = {}) => response.writeHead(303, { Location: to, ...headers }).end()
    if (request.url === '/presa') return void page(STUCK)
    if (request.method === 'POST') {
      logins++
      return void request.resume().on('end', () => go('/', { 'Set-Cookie': 'sessao=1; Path=/' }))
    }
    // Com a conta aberta, a tela de login leva para o início, como em muitos sistemas.
    if (request.url === '/entrar') return void (signed ? go('/') : page(LOGIN))
    if (!signed) return void go('/entrar')
    page(request.url === '/pedidos' ? ORDERS : HOME)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await ui.getByRole('button', { name: 'Agente', exact: true }).click()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

async function start(goal: string, browser: string, mode = 'Explorar'): Promise<void> {
  const again = ui.getByRole('button', { name: 'Novo agente' })
  if (await again.isVisible()) await again.click()
  await ui.getByLabel('Pedido ao agente').fill(goal)
  await ui.getByRole('button', { name: mode, exact: true }).click()
  await sentinel.unfold('.agent-options.agent-browser')
  await ui.getByLabel('Navegador do agente').selectOption({ label: browser })
  await ui.getByRole('button', { name: 'Iniciar agente' }).click()
}
const done = (count: number) => expect.poll(() => ui.locator('.agent-list .status.ok').count(), { timeout: 30_000 }).toBe(count)

it('no navegador embutido, o segundo cenário continua dentro do sistema e na área pedida', async () => {
  await start(`Em ${origin}/entrar, faça login com joana e explore os pedidos`, 'Embutido')
  await done(1)
  // A conta seguiu aberta: nenhum login a mais.
  expect(logins).toBe(1)
  const log = await ui.getByRole('log').innerText()
  expect(log).toContain('entro no sistema para o próximo cenário')
  expect(log).toContain('Você já está dentro do sistema com esta conta')
  const tests = await api<TestCase[]>('listTests')
  expect(tests.map(({ name }) => name).sort()).toEqual(['Comprar', 'Trocar'])
  // Cada teste tem o próprio login e roda sozinho.
  for (const { id } of tests) expect(await api('runTest', id)).toMatchObject({ lastRun: { ok: true } })
}, 60_000)

it('o pedido com duas telas abre outro agente, e os dois aparecem lado a lado', async () => {
  logins = 0
  await start(`Em ${origin}/entrar, faça login com joana e explore os pedidos nas visões notebook e celular`, 'Chrome')
  await ui.getByText(/Outro agente aberto no Chrome, em tela de celular/).waitFor({ timeout: 20_000 })
  await expect.poll(() => ui.locator('.agent-grid > button').count()).toBe(3)
  await expect.poll(() => ui.locator('.agent-grid img').count(), { timeout: 15_000 }).toBe(3)
  await done(3)
  // Em sessão limpa, o login se repete: dois cenários em cada tela.
  expect(logins).toBe(4)
  const tests = await api<TestCase[]>('listTests')
  expect(tests.sort((a, b) => b.id - a.id).slice(0, 4).map(({ viewport }) => viewport!.width).sort()).toEqual([1366, 1366, 390, 390].sort())
  await sentinel.uiShot('agentes-lado-a-lado')
  const grid = (await ui.locator('.agent-grid').boundingBox())!
  for (const tile of await ui.locator('.agent-grid > button').all()) {
    const box = (await tile.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(grid.y + grid.height + 1)
    expect(box.width).toBeGreaterThan(200)
  }
}, 60_000)

it('clicar em um mostra só ele, e a lista usa o título, sem o pedido', async () => {
  await ui.locator('.agent-grid > button').nth(1).click()
  await expect.poll(() => ui.locator('.agent-grid > button').count()).toBe(1)
  await sentinel.uiShot('agente-sozinho')
  await ui.getByRole('button', { name: 'Todos lado a lado' }).click()
  await expect.poll(() => ui.locator('.agent-grid > button').count()).toBe(3)
  const names = await ui.locator('.agent-list').innerText()
  expect(names).toContain('Exploração dos pedidos')
  expect(names).not.toMatch(/joana|faça login/)
})

it('diz o que está na frente, não repete a falha sem fim e para com o motivo', async () => {
  await start(`Em ${origin}/presa, teste a tela presa`, 'Chrome', 'Criar teste')
  await ui.getByText(/O agente parou de avançar/).waitFor({ timeout: 60_000 })
  const log = await ui.getByRole('log').innerText()
  expect(log).toContain('"Menu" está encoberto por outro elemento: "Aviso de manutenção".')
  expect(log.match(/está encoberto por outro elemento/g)).toHaveLength(2)
  expect(log).toContain('Isso já falhou duas vezes com a tela igual')
  expect(readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8')).toContain('rodadas repetindo telas e ações')
}, 90_000)
