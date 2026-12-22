import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'

const LOGIN = `<!doctype html><title>Acesso</title><form onsubmit="event.preventDefault(); location.href = senha.value === 's3nh4-certa' ? '/conta?d=' + documento.value : '/entrar?erro'">
<label>Documento <input id="documento"></label><label>Senha <input id="senha" type="password"></label><button>Entrar</button></form>`
const ACCOUNT = '<!doctype html><title>Conta</title><h1>Minha conta</h1><button onclick="saida.textContent = \'Extrato vazio\'">Extrato</button><p id="saida"></p>'

/** Cada pedido segue um roteiro. A IA falsa nunca sabe a senha. */
const REPLY = `
  const ref = (label) => Number((new RegExp('\\\\[(\\\\d+)\\\\] [^"]*"' + label + '"').exec(prompt) || [])[1])
  const parte = (nome) => prompt.split('<' + nome + '>')[1].split('</' + nome + '>')[0]
  const rodada = parte('historico').split('Você: ').length - 1
  const pedido = parte('pedido')
  const entrar = { acao: 'usar-passos', teste: 1, do_passo: 1, ao_passo: 4 }
  const extrato = (cenario) => ({ acoes: [{ acao: 'clicar', ref: ref('Extrato') }, { acao: 'ver-texto', valor: 'Extrato vazio' }], teste: { funcionalidade: 'Conta', cenario }, concluido: true })
  const roteiro = pedido.includes('saldo') ? [() => ({ ja_existe: [1], concluido: true })]
    : pedido.includes('em branco') ? [
      () => ({ acoes: [{ acao: 'abrir', url: /Sistema em teste: (\\S+)/.exec(pedido)[1] }] }),
      () => ({ acoes: [{ acao: 'preencher', ref: ref('Documento'), valor: '123.456.789-09' }, { acao: 'preencher', ref: ref('Senha'), valor: '' }, { acao: 'clicar', ref: ref('Entrar') }] }),
      () => ({ acoes: [{ acao: 'ver-texto', valor: 'Minha conta' }, { acao: 'recarregar' }, { acao: 'ver-texto', valor: 'Extrato' }], teste: { funcionalidade: 'Conta', cenario: 'Conta depois de recarregar' }, concluido: true }),
    ] : [
      () => ({ mensagem: 'Preciso que você informe a senha para continuar.', concluido: true }),
      () => ({ acoes: [entrar] }),
      () => extrato('Extrato vazio'),
    ]
  return { mensagem: 'Rodada ' + (rodada + 1), acoes: [], bugs: [], concluido: false, ...roteiro[rodada]() }
`
const sentinel = new TestApp(REPLY)
let server: Server
let ui: TestApp['ui']
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const prompts = () => readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8')
const ask = async (goal: string) => {
  await ui.getByRole('button', { name: 'Agente', exact: true }).click()
  const again = ui.getByRole('button', { name: 'Novo agente' })
  if (await again.count()) await again.click()
  await ui.getByLabel('Pedido ao agente').fill(goal)
  await ui.getByRole('button', { name: 'Iniciar agente' }).click()
  await ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 25_000 })
  return ui.getByRole('log').innerText()
}

beforeAll(async () => {
  server = createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(request.url!.startsWith('/conta') ? ACCOUNT : LOGIN)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  const target = (label: string, papel: string) => ({ label, selectors: [`papel=${papel}|${label}`, `rotulo=${label}`] })
  // Como um teste gravado pela pessoa: passos soltos, sem método.
  await api('saveTest', {
    id: null, feature: 'Conta', name: 'Consulta saldo', folder: '', tags: [], covers: [], examples: null,
    steps: [
      { action: 'abrir', url: `${origin}/entrar` },
      { action: 'preencher', target: target('Documento', 'textbox'), value: '12345678909' },
      { action: 'preencher', target: { label: 'Senha', selectors: ['rotulo=Senha'] }, value: 's3nh4-certa', secret: true },
      { action: 'clicar', target: target('Entrar', 'button') },
      { action: 'ver-texto', value: 'Minha conta' },
    ],
  })
  await api('navigate', `${origin}/entrar`)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('em vez de parar para pedir a senha, o agente repete o login do teste salvo e segue para o cenário novo', async () => {
  const log = await ask('Valide o extrato do cliente com o documento 123.456.789-09')
  sentinel.shot('reaproveita')
  expect(log).toContain('Repito 4 passos do teste 1, "Conta: Consulta saldo".')
  expect(log).toContain('preencho "Senha" com a senha de teste')
  expect(log).toContain('Teste 2 salvo: Extrato vazio.')
  expect((await api<TestCase>('runTest', 2)).lastRun).toMatchObject({ ok: true })
  const sent = prompts()
  expect(sent).toContain('Teste 1. Conta: Consulta saldo')
  expect(sent).toContain('(o mesmo dado do pedido)')
  expect(sent).toContain('Não peça a senha ao usuário')
  expect(sent).not.toContain('s3nh4-certa')
}, 60_000)

it('um campo de senha em branco recebe a senha salva para o mesmo documento', async () => {
  const log = await ask('Com a senha em branco, entre como 123.456.789-09 e recarregue')
  expect(log).toContain('Teste 3 salvo')
  expect((await api<TestCase>('runTest', 3)).lastRun).toMatchObject({ ok: true })
  expect(prompts()).not.toContain('s3nh4-certa')
}, 60_000)

it('um pedido que um teste salvo já cobre não é refeito', async () => {
  const log = await ask('Teste a consulta de saldo')
  expect(log).toContain('O teste 1, "Consulta saldo", já cobre este pedido. Ele não foi refeito.')
  expect(log).toContain('nada foi refeito')
  expect(await api<TestCase[]>('listTests')).toHaveLength(3)
  await ui.getByRole('button', { name: 'Abrir o teste salvo' }).click()
  await ui.getByRole('heading', { name: 'Consulta saldo' }).waitFor()
}, 40_000)
