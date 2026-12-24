import { readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

/** Cadastro com login, campo obrigatório e uma regra que diverge do documento. */
let button = 'entrar'
const pages: Record<string, () => string> = {
  '/entrar': () => `<title>Acesso</title><form onsubmit="event.preventDefault(); localStorage.logado = 1; location.href = '/itens'">
    <label>Usuário <input id="usuario"></label><label>Senha <input id="senha" type="password"></label>
    <button id="${button}">${button === 'entrar' ? 'Entrar' : 'Acessar'}</button></form><script>if (localStorage.logado) document.body.append('Sessão aberta')</script>`,
  '/itens': () => `<title>Itens</title><h1>Cadastro de itens</h1><p>Até 20 unidades por item.</p>
    <form onsubmit="event.preventDefault(); saida.textContent = 'Item ' + nome.value + ' criado'">
    <label>Nome <input id="nome" required maxlength="30"></label><button id="salvar">Salvar</button></form>
    <button id="excluir" disabled>Excluir</button> <a id="ajuda" href="/ajuda">Ajuda</a><p id="saida"></p>`,
  '/ajuda': () => '<title>Ajuda</title><h1>Como cadastrar</h1>',
}
let server: Server
let origin = ''

// A IA falsa segue um roteiro. O número da rodada é o de mensagens que ela já deu.
const REPLY = `
  const ref = (label) => Number((new RegExp('\\\\[(\\\\d+)\\\\] [^"]*"' + label + '"').exec(prompt) || [])[1])
  if (prompt.includes('Indique qual elemento')) return { ref: ref('Acessar') }
  const pedido = prompt.split('<pedido>')[1].split('</pedido>')[0]
  const url = /http:\\/\\/[\\d.:]+/.exec(pedido)[0]
  const rodada = prompt.split('<historico>')[1].split('Você: ').length - 1
  const entrar = { acao: 'usar-metodo', metodo: 'Entrar no sistema', valores: { usuario: 'ana' } }
  const negativo = [
    () => ({ acoes: [entrar] }),
    () => ({ acoes: [{ acao: 'clicar', ref: ref('Salvar') }, { acao: 'ver-estado', ref: ref('Nome'), valor: 'recusado' }, { acao: 'nao-ver-texto', valor: 'criado' }],
      teste: { funcionalidade: 'Itens', cenario: 'Recusa item sem nome', negativo: true }, concluido: true }),
  ]
  const roteiro = pedido.includes('exploratório') ? [
    () => ({ plano: [{ cenario: 'Cadastra um item', tecnica: 'caso de uso', negativo: false }, { cenario: 'Recusa item sem nome', tecnica: 'partição de equivalência', negativo: true }], acoes: [{ acao: 'abrir', url: url + '/entrar' }] }),
    () => ({ acoes: [{ acao: 'preencher', ref: ref('Usuário'), valor: 'ana' }, { acao: 'preencher', ref: ref('Senha'), valor: 's3nh4-de-teste' }, { acao: 'clicar', ref: ref('Entrar') }] }),
    () => ({ acoes: [{ acao: 'ver-estado', ref: ref('Excluir'), valor: 'desabilitado' }, { acao: 'preencher', ref: ref('Nome'), valor: 'caneta' }, { acao: 'clicar', ref: ref('Salvar') }, { acao: 'ver-texto', valor: 'Item caneta criado' }, { acao: 'recarregar' }, { acao: 'nao-ver-texto', valor: 'Item caneta criado' }],
      duvidas: [{ titulo: 'Qual é o limite de unidades?', documento: 'Regras de itens', diz: 'Até 10 unidades.', mostra: 'Até 20 unidades por item.' }] }),
    () => ({ acoes: [{ acao: 'clicar', ref: ref('Ajuda') }, { acao: 'ver-url', valor: '/ajuda' }, { acao: 'voltar' }, { acao: 'ver-texto', valor: 'Cadastro de itens' }], concluido: true,
      teste: { funcionalidade: 'Itens', cenario: 'Cadastra um item', negativo: false, metodos: [{ nome: 'Entrar no sistema', do_passo: 1, ao_passo: 4, parametros: { usuario: 'ana' } }] } }),
    ...negativo,
  ] : [
    negativo[0],
    () => ({ ...negativo[1](), concluido: false }),
    () => ({ acoes: [{ acao: 'abrir', url: url + '/entrar' }, { acao: 'ver-texto', valor: 'Usuário' }, { acao: 'nao-ver-texto', valor: 'Sessão aberta' }],
      teste: { funcionalidade: 'Acesso', cenario: 'Acesso começa sem sessão', negativo: false }, concluido: true }),
  ]
  return { mensagem: 'Rodada ' + (rodada + 1), acoes: [], bugs: [], concluido: false, ...roteiro[rodada]() }
`
const sentinel = new TestApp(REPLY)
let ui: TestApp['ui']
const go = (name: string | RegExp) => ui.getByRole('button', { name, exact: true }).click()
const prompts = () => readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8').split('=====\n').slice(0, -1)
const ask = async (goal: string) => {
  await ui.getByLabel('Pedido ao agente').fill(goal)
  await go('Iniciar agente')
}
const finished = async () => {
  await ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 25_000 })
  return ui.getByRole('log').innerText()
}
const runAll = async (browser: string) => {
  await ui.evaluate((testBrowser) => (window as any).sentinel.setSettings({ testBrowser, testWindow: false, testParallel: 2 }), browser)
  return ui.evaluate(() => (window as any).sentinel.runTests([1, 2]))
}

beforeAll(async () => {
  server = createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html>${(pages[request.url!] ?? pages['/entrar']!)()}`)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  const file = join(sentinel.exports, 'Regras de itens.md')
  writeFileSync(file, 'Cada item aceita até 10 unidades. O nome é obrigatório.')
  await sentinel.app.evaluate(({ dialog }, path) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })), file)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('um pedido leigo, com contexto e documento, vira um teste do caminho principal e um negativo', async () => {
  await ui.evaluate((url) => (window as any).sentinel.navigate(url), `${origin}/entrar`)
  await go('Agente')
  await go('Explorar')
  await ui.getByText('Contexto e documentos').click()
  await ui.getByLabel('Contexto', { exact: true }).fill('O usuário ana já existe.')
  await go('Adicionar documento')
  await expect.poll(() => ui.getByLabel('Regras de itens').isChecked()).toBe(true)
  await sentinel.uiShot('qa-pedido')
  await ask('Faça um teste exploratório no cadastro de itens')
  const log = await finished()
  sentinel.shot('qa-agente')
  expect(log).toContain('2. Recusa item sem nome (negativo), partição de equivalência')
  expect(log).toContain('Fluxo criado: Entrar no sistema.')
  expect(log).toContain('Teste 1 salvo: Cadastra um item. Usa "Entrar no sistema".')
  // A senha veio do teste anterior: a IA falsa não a informou.
  expect(log).toContain('executo "Entrar no sistema" (usuario: "ana", senha: a senha de teste)')
  expect(log).toContain('Teste 2 salvo: Recusa item sem nome. Usa "Entrar no sistema".')
  expect(log).toContain('Concluído.')

  const [first, second, third, , fifth] = prompts()
  expect(prompts()).toHaveLength(6)
  expect(first).toContain(`Sistema em teste: ${origin}/entrar`)
  expect(first).toContain('O usuário ana já existe.')
  expect(first).toContain('Cada item aceita até 10 unidades.')
  expect(second).toContain('"Usuário"')
  // O que o campo exige chega à IA, para ela escolher os negativos.
  expect(third).toContain('obrigatório, máximo de 30 caracteres')
  // Terminar sem testar uma recusa é devolvido uma vez.
  expect(fifth).toContain('Falta um cenário negativo')
  expect(fifth).toContain('Entrar no sistema (usuario, senha): 1. abro')
})

it('cada teste roda sozinho, no embutido e no Chrome, com voltar, recarregar, campo recusado e botão desabilitado', async () => {
  for (const browser of ['embutido', 'chrome']) expect(await runAll(browser), browser).toMatchObject({ passed: 2, failed: [] })
}, 40_000)

it('a dúvida mostra o documento e a tela, e a resposta chega ao próximo agente', async () => {
  await go('Responder a dúvida')
  const versus = await ui.locator('.versus').innerText()
  expect(versus).toContain('Até 10 unidades.')
  expect(versus).toContain('Até 20 unidades por item.')
  await sentinel.uiShot('qa-duvida')
  await ui.getByLabel('Resposta').fill('Vale 20. O documento está antigo.')
  await go('Salvar resposta')
  await ui.getByText('Respondida', { exact: true }).first().waitFor()

  // O mesmo cenário, pedido de novo em outro navegador, não cria outro teste.
  await ui.getByRole('button', { name: /^Agente/ }).click()
  await go('Novo agente')
  await ui.getByText('Navegador e tela').click()
  await ui.getByLabel('Navegador do agente').selectOption('chrome')
  await ask('Confira se o cadastro recusa item sem nome')
  const log = await finished()
  expect(log).toContain('O teste 2, "Recusa item sem nome", já cobre este cenário.')
  // No navegador externo, cada cenário começa em sessão limpa: o login do anterior não vaza.
  expect(log).toContain('Teste 3 salvo: Acesso começa sem sessão.')
  expect(prompts().at(-1)).toContain('Resposta do usuário: Vale 20. O documento está antigo.')
  expect(await ui.evaluate(async () => (await (window as any).sentinel.listTests()).length)).toBe(3)
}, 40_000)

it('a correção aprovada em um teste vale para os outros que usam o método', async () => {
  button = 'acessar'
  expect((await runAll('chrome')).failed).toHaveLength(2)
  await go('Testes')
  await ui.locator('.bug-list').getByRole('button', { name: /Recusa item sem nome/ }).click()
  await ui.locator('.steps li.failed > p').waitFor()
  expect(await ui.locator('.steps li.failed > p').innerText()).toContain('No passo 4 do fluxo "Entrar no sistema", clico em "Entrar": ')
  expect(await ui.locator('.steps .inside li.error-text').innerText()).toContain('clico em "Entrar"')
  await sentinel.uiShot('qa-falha-metodo')
  await ui.getByRole('button', { name: /^Propor correção/ }).click()
  // A correção refaz o caminho até a falha e espera o elemento sumido antes de consultar a IA.
  await ui.getByText('A correção vale para todos os testes que o usam.').waitFor({ timeout: 45_000 })
  await go('Aprovar correção')
  await ui.getByText('Correção aplicada.').waitFor()
  expect(await runAll('chrome')).toMatchObject({ passed: 2, failed: [] })
}, 120_000)

it('a tela de fluxos mostra o uso, renomeia nos testes e desfaz sem quebrar nada', async () => {
  await go(/^Fluxos/)
  expect(await ui.locator('.bug-detail').innerText()).toContain('Usado em 2 testes.')
  await sentinel.uiShot('qa-metodos')
  await go('Renomear')
  await ui.getByLabel('Nome do fluxo').fill('Fazer login')
  await go('Salvar nome')
  await ui.getByRole('heading', { name: 'Fazer login' }).waitFor()
  expect(await ui.locator('.bug-detail').innerText()).not.toContain('s3nh4')
  await go('Separar em passos')
  await ui.locator('dialog[open]').getByRole('button', { name: 'Separar em passos' }).click()
  await go(/^Testes \d/)
  await ui.getByText('Editar passos').waitFor()
  await vi.waitFor(async () => expect(await ui.locator('.steps').innerText()).toContain('preencho "Senha" com a senha de teste'))
  expect(await runAll('chrome')).toMatchObject({ passed: 2, failed: [] })
  expect(sentinel.errors).toEqual([])
}, 40_000)
