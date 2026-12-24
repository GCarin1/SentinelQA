import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { McpClient } from './mcp-client'
import { ExampleSystem } from './system'

const system = new ExampleSystem()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let ide: McpClient
/** Bugs e Testes também são seções das Configurações: vale a página, na barra lateral. */
const go = (name: string) => (/^(Bugs|Testes)$/.test(name) ? ui.locator('.sidebar') : ui).getByRole('button', { name, exact: true }).click()
const refOf = (page: string, label: string) => Number(new RegExp(`\\[(\\d+)\\] [^"]*"${label}"`).exec(page)![1])

beforeAll(async () => {
  await system.start()
  mkdirSync(join(sentinel.home, '.cursor'))
  writeFileSync(join(sentinel.home, '.cursor', 'mcp.json'), '{"mcpServers":{"outro":{"command":"x"}}}')
  const store = new Store(join(sentinel.dir, 'dados'))
  store.addMethod({ name: 'Conferir saudação', params: ['perfil'], steps: [{ action: 'ver-texto', value: 'Bem-vinda, <perfil>' }, { action: 'nao-ver-texto', value: 'Erro' }] })
  store.saveKnowledge({ id: null, title: 'Acesso', content: '- Conta bloqueada mostra um aviso' })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  ide?.stop()
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('conecta o Cursor e o Claude Code pela interface, sem terminal', async () => {
  await go('Configurações')
  for (const name of ['Cursor', 'Claude Code']) {
    const card = ui.getByRole('group', { name: `${name}, na IDE`, exact: true })
    await card.getByRole('button', { name: 'Conectar', exact: true }).click()
    await card.getByRole('button', { name: 'Desconectar' }).waitFor()
  }
  sentinel.shot('ide')
  const { mcpServers } = JSON.parse(readFileSync(join(sentinel.home, '.cursor', 'mcp.json'), 'utf8'))
  expect(mcpServers.outro).toEqual({ command: 'x' })
  ide = new McpClient(mcpServers.sentinelqa, 'cursor-teste')
  expect((await ide.start()).serverInfo.name).toBe('sentinelqa')
  const { result } = await ide.request('tools/list')
  expect(result.tools.length).toBeGreaterThan(10)
  // O Claude Code trocaria um resultado grande por um arquivo se a ferramenta não pedisse mais espaço.
  for (const { _meta } of result.tools) expect(_meta['anthropic/maxResultSizeChars']).toBe(500_000)
})

it('a IDE testa o sistema por conta própria, com as ferramentas do aplicativo', async () => {
  await ide.tool('listar_testes')
  await ui.getByRole('group', { name: 'Cursor, na IDE' }).getByText('Em uso').waitFor()

  const page = await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'Acesso do gerente' })
  const after = await ide.tool('navegador_agir', {
    acoes: [
      { acao: 'preencher', ref: refOf(page, 'E-mail'), valor: 'ana@empresa.com' },
      { acao: 'preencher', ref: refOf(page, 'Senha'), valor: 's3nh4-de-teste' },
      { acao: 'selecionar', ref: refOf(page, 'Perfil'), valor: 'Gerente' },
      { acao: 'clicar', ref: refOf(page, 'Entrar') },
    ],
  })
  expect(after).toContain('Bem-vinda, Gerente')
  expect(after).not.toContain('ana@empresa.com')
  await expect(ide.tool('salvar_teste', { funcionalidade: 'Acesso', cenario: 'Gerente entra' })).rejects.toThrow('não verificou')
  await ide.tool('navegador_agir', { acoes: [{ acao: 'ver-texto', valor: 'Bem-vinda, Gerente' }] })
  expect(await ide.tool('salvar_teste', { funcionalidade: 'Acesso', cenario: 'Gerente entra' })).toContain('Teste 1 salvo')
  expect(await ide.tool('navegador_agir', { acoes: [{ acao: 'abrir', url: 'http://malicioso.exemplo/' }] })).toContain('fora do sistema testado')
  expect(await ide.tool('criar_bug', { titulo: 'Senha sem proteção', descricao: 'Vista no login.', severidade: 'alta' })).toContain('Bug 1 criado')
  await ide.tool('navegador_encerrar')
  expect(await ide.tool('executar_teste', { id: 1 })).toContain('passou')
})

it('o agente da IDE lê um método salvo e o usa em um passo', async () => {
  expect(await ide.tool('consultar_especificacoes')).toContain('Conferir saudação (perfil): 1. vejo o texto "Bem-vinda, <perfil>"; 2. não vejo o texto "Erro"')
  const page = await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'Acesso do cliente' })
  const after = await ide.tool('navegador_agir', {
    acoes: [
      { acao: 'clicar', ref: refOf(page, 'Entrar') },
      { acao: 'usar-metodo', metodo: 'Conferir saudação', valores: { perfil: 'Cliente' } },
    ],
  })
  expect(after).toContain('Feito: confiro "Conferir saudação" (perfil: "Cliente")')
  const save = () => ide.tool('salvar_teste', { funcionalidade: 'Acesso', cenario: 'Cliente entra' })
  const saved = await save()
  expect(saved).toContain('Teste 2 salvo.')
  expect(saved).toContain('Então confiro "Conferir saudação" (perfil: "Cliente")')
  expect(await save()).toContain('Teste 2 já cobre este cenário.')
  await ide.tool('navegador_encerrar')
  expect(await ide.tool('executar_teste', { id: 2 })).toContain('passou')
}, 20_000)

it('o agente da IDE simula a API, confere campos do JSON e liga o teste à regra', async () => {
  const page = await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'Conta bloqueada' })
  const after = await ide.tool('navegador_agir', {
    acoes: [
      { acao: 'simular', url: '/api/login', metodo: 'POST', efeito: 'resposta', status: 403, corpo: '{"mensagem":"Conta bloqueada"}' },
      { acao: 'clicar', ref: refOf(page, 'Entrar') },
      { acao: 'ver-texto', valor: 'Conta bloqueada' },
      { acao: 'parar-simulacao' },
      { acao: 'requisicao', metodo: 'POST', url: `${system.origin}/api/login`, corpo: '{"perfil":"Cliente"}', status: 200, cabecalhos: { 'X-Origem': 'ide' }, campos: { mensagem: 'Bem-vinda, Cliente' } },
    ],
  })
  expect(after).toContain('Feito: vejo o texto "Conta bloqueada"')
  expect(after).not.toContain('Falhou')
  const saved = await ide.tool('salvar_teste', { funcionalidade: 'Acesso', cenario: 'Conta bloqueada', regras: ['Conta bloqueada mostra um aviso'] })
  expect(saved).toContain('Teste 3 salvo.')
  await ide.tool('navegador_encerrar')
  expect(await ide.tool('executar_teste', { id: 3 })).toContain('passou')
  await go('Cobertura')
  await ui.getByText('1 de 1 regras têm teste.').waitFor()
}, 20_000)

/** A chamada em que o agente da IDE está à escuta agora. */
let listening: Promise<string>
const listen = (tool: string, args: object = {}) => {
  listening = ide.tool(tool, args)
  listening.catch(() => {})
}
/** O pedido que chegou e o número dele. */
const read = (text: string) => ({ id: Number(/^Pedido (\d+) do SentinelQA/.exec(text)![1]), text })

it('o texto de um bug é organizado pela IDE escolhida no seletor e volta para revisão', async () => {
  await go('Bugs')
  await sentinel.openItem('Senha sem proteção')
  await go('Editar')
  await ui.getByLabel('IA', { exact: true }).selectOption({ label: 'Cursor, na IDE' })
  await go('Organizar com IA')
  // Ninguém está à escuta: o aplicativo abre o chat com o texto pronto e espera a pessoa confirmar lá.
  const bar = ui.getByRole('status', { name: 'Pedido à IDE Cursor' })
  await bar.getByText('O chat abriu com o texto pronto.').waitFor()
  await sentinel.uiShot('ide-espera')
  const [url] = await sentinel.opened()
  expect(url).toMatch(/^cursor:\/\/anysphere\.cursor-deeplink\/prompt\?text=/)
  expect(decodeURIComponent(url!)).toContain('esperar_pedido')

  const { id, text } = read(await ide.tool('esperar_pedido'))
  expect(text).toContain('Vista no login.')
  await bar.waitFor({ state: 'detached' })
  listen('responder_pedido', { id, resposta: { title: 'Senha trafega em texto puro', description: '### Resumo\nNovo texto.', severity: 'critica' } })
  await vi.waitFor(async () => expect(await ui.getByLabel('Título').inputValue()).toBe('Senha trafega em texto puro'))
  // Nada muda no bug salvo antes de a pessoa salvar.
  expect(await ide.tool('listar_bugs')).toContain('Senha sem proteção')
  await go('Salvar alterações')
  await ui.getByText('Bug 1 atualizado.').waitFor()

  await go('Editar')
  await ui.getByLabel('IA', { exact: true }).selectOption({ label: 'Cursor, na IDE' })
  // Com o agente à escuta, o próximo pedido chega sem abrir a IDE de novo. Cancelado, a resposta atrasada não aparece.
  await go('Organizar com IA')
  const second = read(await listening)
  await bar.getByRole('button', { name: 'Cancelar pedido' }).click()
  await ui.getByText('Pedido à IDE cancelado.').waitFor()
  expect(await sentinel.opened()).toHaveLength(1)
  listen('responder_pedido', { id: second.id, resposta: '{"title":"Tarde demais","description":"x","severity":"baixa"}' })
  // A IDE não continua à escuta de um trabalho que a pessoa cancelou.
  const stopped = await listening
  expect(stopped).toContain('a resposta foi descartada')
  expect(stopped).toContain('A pessoa interrompeu este trabalho')
  expect(await ui.getByLabel('Título').inputValue()).toBe('Senha trafega em texto puro')
})

it('um agente do aplicativo conduz o navegador com as decisões da IDE e salva o teste', async () => {
  await go('Agente')
  await go('Novo agente')
  await ui.getByLabel('Pedido ao agente').fill(`Teste o acesso em ${system.origin}/login`)
  await ui.getByLabel('IA do agente').selectOption({ label: 'Cursor, na IDE' })
  await go('Iniciar agente')
  // A escuta anterior foi encerrada, então o chat abre de novo.
  await vi.waitFor(async () => expect(await sentinel.opened()).toHaveLength(2))
  const first = read(await ide.tool('esperar_pedido'))
  expect(first.text).toContain('Teste o acesso em')
  await ui.getByText('Aguardando: Cursor, na IDE.').waitFor()
  const second = read(await ide.tool('responder_pedido', { id: first.id, resposta: { mensagem: 'Vou abrir o login', plano: [{ cenario: 'Gerente entra' }], acoes: [{ acao: 'abrir', url: `${system.origin}/login` }], bugs: [], concluido: false } }))
  const acoes = [
    { acao: 'selecionar', ref: refOf(second.text, 'Perfil'), valor: 'Gerente' },
    { acao: 'clicar', ref: refOf(second.text, 'Entrar') },
    { acao: 'ver-texto', valor: 'Bem-vinda, Gerente' },
  ]
  sentinel.shot('ide-agente')
  listen('responder_pedido', { id: second.id, resposta: { mensagem: 'Vou entrar', acoes, bugs: [], teste: { funcionalidade: 'Acesso', cenario: 'Gerente entra pela IDE' }, concluido: true } })
  await go('Abrir o teste salvo')
  await ui.getByRole('heading', { name: 'Gerente entra pela IDE' }).waitFor()
}, 20_000)

it('o modelo escolhido no aplicativo vira o agente da IDE, e o consumo aparece como estimativa', async () => {
  await go('Bugs')
  await go('Editar')
  await ui.getByLabel('IA', { exact: true }).selectOption({ label: 'Cursor, na IDE' })
  listen('esperar_pedido')
  await ui.getByText('O agente dela está à escuta.').waitFor()
  await ui.getByText('Cursor, modelo do chat').click()
  await ui.getByLabel('Modelo', { exact: true }).fill('claude-opus-5')
  await ui.getByLabel('Esforço').selectOption('Alto')
  await ui.getByLabel('Contexto', { exact: true }).fill('300k')
  await ui.getByLabel('Entrada, US$ por milhão').fill('5')
  await ui.getByLabel('Saída, US$ por milhão').fill('25,5')
  await go('Salvar modelo')
  await ui.getByText('Cursor, claude-opus-5, esforço alto, contexto 300k').waitFor()
  await ui.getByLabel('Modelo', { exact: true }).scrollIntoViewIfNeeded()
  await sentinel.uiShot('ide-modelo')
  expect(readFileSync(join(sentinel.home, '.cursor', 'agents', 'sentinelqa.md'), 'utf8')).toContain('model: "claude-opus-5[effort=high,context=300k]"')
  // Quem estava à escuta com o modelo antigo para, e o chat abre com o agente certo.
  expect(await listening).toContain('Pare aqui')
  const before = (await sentinel.opened()).length
  await go('Organizar com IA')
  await vi.waitFor(async () => expect((await sentinel.opened()).length).toBe(before + 1))
  expect(decodeURIComponent((await sentinel.opened()).at(-1)!)).toContain('text=/sentinelqa Use o agente sentinelqa')
  const { id } = read(await ide.tool('esperar_pedido'))
  listen('responder_pedido', { id, resposta: { title: 'Senha trafega em texto puro', description: 'x', severity: 'alta' } })
  await vi.waitFor(async () => expect(await ui.getByLabel('Descrição').inputValue()).toBe('x'))
  await go('Salvar alterações')
  await ui.getByText('Bug 1 atualizado.').waitFor()
  await ui.locator('.sidebar .nav', { hasText: 'Observabilidade' }).click()
  const run = ui.locator('.history details').first()
  expect(await run.locator('summary').innerText()).toMatch(/Cerca de US\$ 0,0/)
  await run.locator('summary').click()
  await run.getByText('IDE, Cursor, claude-opus-5, esforço alto, contexto 300k').waitFor()
  await sentinel.uiShot('ide-consumo')
}, 40_000)

it('interromper um agente encerra a escuta da IDE que respondia por ele', async () => {
  await go('Agente')
  await go('Novo agente')
  await ui.getByLabel('Pedido ao agente').fill(`Teste o acesso em ${system.origin}/login`)
  await ui.getByLabel('IA do agente').selectOption({ label: 'Cursor, na IDE' })
  await go('Iniciar agente')
  const { id } = read(await listening)
  // Com a IDE pensando: ela para assim que responde, sem voltar à escuta.
  await ui.getByRole('button', { name: 'Interromper agente' }).click()
  const answer = await ide.tool('responder_pedido', { id, resposta: { mensagem: 'x', acoes: [], concluido: true } })
  expect(answer).toContain('Pare aqui')
  expect(answer).not.toContain('Chame esperar_pedido de novo')
}, 20_000)

it('interromper no aplicativo tira o navegador da IDE', async () => {
  await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'Outro teste' })
  await ui.locator('.sidebar .nav', { hasText: 'Agente' }).click()
  await ui.getByRole('button', { name: 'Interromper agente' }).click()
  await vi.waitFor(() => expect(ide.tool('navegador_ler')).rejects.toThrow('interrompida'))
  // A tela embutida ficou livre para um novo pedido.
  await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'De novo' })
})

it('quando a IDE fecha, o pedido volta à espera e o navegador é liberado', async () => {
  await go('Bugs')
  await go('Editar')
  await ui.getByLabel('IA', { exact: true }).selectOption({ label: 'Cursor, na IDE' })
  // A pessoa voltou a pôr a IDE à escuta depois da interrupção.
  listen('esperar_pedido')
  await go('Organizar com IA')
  expect(await listening).toContain('Senha trafega')
  const before = (await sentinel.opened()).length
  ide.stop()
  const bar = ui.getByRole('status', { name: 'Pedido à IDE Cursor' })
  await bar.getByText('Esperando Cursor').waitFor({ timeout: 20_000 })
  await ui.locator('.sidebar .running').waitFor({ state: 'detached' })
  await bar.getByText('Cursor foi fechado no meio do pedido.').waitFor()
  expect((await sentinel.opened()).length).toBe(before)
  await bar.getByRole('button', { name: 'Abrir de novo' }).click()
  await vi.waitFor(async () => expect((await sentinel.opened()).length).toBe(before + 1))
  await bar.getByRole('button', { name: 'Cancelar pedido' }).click()
  await bar.waitFor({ state: 'detached' })
}, 40_000)

it('com a opção de usar só a IDE, nenhum programa de assinatura é aberto', async () => {
  await go('Configurações')
  await ui.getByLabel('Usar só a IDE').click()
  await ui.getByRole('group', { name: 'OpenAI ou compatível' }).waitFor({ state: 'detached' })
  await sentinel.uiShot('ide-exclusiva')
  // Verificações iniciadas antes da troca terminam primeiro.
  await ui.waitForTimeout(1_000)
  const before = readFileSync(sentinel.commands, 'utf8')
  await go('Verificar de novo')
  await ui.getByRole('group', { name: 'Claude Code, na IDE' }).getByRole('button', { name: 'Desconectar' }).waitFor()
  await go('Bugs')
  await go('Editar')
  const options = await ui.getByLabel('IA', { exact: true }).locator('option').allInnerTexts()
  expect(options.filter((text) => !text.includes('na IDE'))).toEqual([])
  const refused = await ui.evaluate(() => (window as any).sentinel.askBug(1, 'nota', { connector: 'claude', model: '' }).catch((error: Error) => error.message))
  expect(refused).toContain('Só a IDE está liberada')
  expect(readFileSync(sentinel.commands, 'utf8')).toBe(before)
  await go('Configurações')
  await ui.getByLabel('Usar só a IDE').click()
  await ui.getByRole('group', { name: 'OpenAI ou compatível' }).waitFor()
}, 20_000)

it('a chave de API vai cifrada para o cofre e o modelo local responde', async () => {
  // Sem chaveiro no ambiente de teste, o Electron usa a cifra embutida dele.
  await sentinel.app.evaluate(({ safeStorage }) => safeStorage.setUsePlainTextEncryption(true))
  await go('Configurações')
  const openai = ui.getByRole('group', { name: 'OpenAI ou compatível' })
  await openai.getByLabel('Endereço do servidor').fill(`${system.origin}/v1`)
  await openai.getByRole('button', { name: 'Usar endereço' }).click()
  await openai.getByLabel('Chave de API').fill('sk-segredo-123')
  await openai.getByRole('button', { name: 'Guardar chave' }).click()
  await openai.getByText('Chave guardada no cofre').waitFor()
  await openai.getByLabel('Modelo').selectOption('modelo-teste')
  await openai.getByRole('radio').click()
  await ui.locator('.settings').evaluate((element) => element.scrollTo(0, 0))
  sentinel.shot('conexoes')
  const files = ['chaves.json', 'sentinelqa.db', 'sentinelqa.db-wal']
  for (const file of files) expect(readFileSync(join(sentinel.dir, 'dados', file), 'latin1')).not.toContain('sk-segredo-123')

  await go('Bugs')
  await go('Editar')
  await go('Organizar com IA')
  await vi.waitFor(async () => expect(await ui.getByLabel('Título').inputValue()).toBe('Título do modelo'))
  expect(system.authorization).toBe('Bearer sk-segredo-123')
  expect(system.model).toBe('modelo-teste')
})

it('a conexão com a Anthropic funciona pela rede do aplicativo', async () => {
  const answer = await ui.evaluate(async (origin) => {
    const { sentinel } = window as any
    const { endpoints } = await sentinel.getSettings()
    await sentinel.setSettings({ connector: 'anthropic', endpoints: { ...endpoints, anthropic: origin } })
    await sentinel.setKey('anthropic', 'chave-anthropic')
    return sentinel.askBug(1, 'nota')
  }, system.origin)
  expect(answer.title).toBe('Título do modelo')
  expect(system.authorization).toBe('Bearer chave-anthropic')
})

it('trocar de servidor apaga a chave do servidor anterior', async () => {
  await go('Configurações')
  // O texto escrito pela IA no teste anterior não foi salvo.
  await go('Sair sem salvar')
  const openai = ui.getByRole('group', { name: 'OpenAI ou compatível' })
  await openai.getByText('Chave guardada no cofre').waitFor()
  await openai.getByLabel('Endereço do servidor').fill('https://outro.invalid/v1')
  await openai.getByRole('button', { name: 'Usar endereço' }).click()
  await openai.getByLabel('Chave de API').waitFor()
  expect(sentinel.errors).toEqual([])
})
