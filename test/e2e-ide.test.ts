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
const go = (name: string) => ui.getByRole('button', { name, exact: true }).click()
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
  await go('IDE')
  for (const name of ['Cursor', 'Claude Code']) {
    const card = ui.getByRole('group', { name, exact: true })
    await card.getByRole('button', { name: 'Conectar', exact: true }).click()
    await card.getByText('Conectado', { exact: true }).waitFor()
  }
  sentinel.shot('ide')
  const { mcpServers } = JSON.parse(readFileSync(join(sentinel.home, '.cursor', 'mcp.json'), 'utf8'))
  expect(mcpServers.outro).toEqual({ command: 'x' })
  ide = new McpClient(mcpServers.sentinelqa, 'cursor-teste')
  expect((await ide.start()).serverInfo.name).toBe('sentinelqa')
  const { result } = await ide.request('tools/list')
  expect(result.tools.length).toBeGreaterThan(10)
})

it('a IDE pega a tarefa da fila, testa o sistema e o resultado aparece no aplicativo', async () => {
  await ui.getByLabel('Pedido').fill('Teste o acesso do gerente')
  await go('Pôr na fila')
  await ui.getByText('Na fila', { exact: true }).waitFor()
  expect(await ide.tool('proxima_tarefa')).toContain('Teste o acesso do gerente')
  await ui.getByText('Em uso agora por: cursor-teste').waitFor()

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

  await ide.tool('concluir_tarefa', { id: 1, resultado: 'Teste 1 criado e aprovado.' })
  await ui.getByText('Teste 1 criado e aprovado.').waitFor()
  sentinel.shot('ide-tarefa')
})

it('o agente da IDE lê um método salvo e o usa em um passo', async () => {
  expect(await ide.tool('consultar_especificacoes')).toContain('- Conferir saudação (perfil): vejo o texto "Bem-vinda, <perfil>"; não vejo o texto "Erro"')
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

it('o bug enviado para a IDE volta com o texto escrito por ela', async () => {
  await go('Bugs')
  await sentinel.more('Enviar para a IDE')
  await ui.getByText('Bug na fila da IDE').waitFor()
  const task = await ide.tool('proxima_tarefa')
  expect(task).toContain('Vista no login.')
  await ide.tool('atualizar_bug', { id: 1, titulo: 'Senha trafega em texto puro', descricao: '### Resumo\nNovo texto.', severidade: 'critica' })
  await vi.waitFor(async () => expect(await ui.getByLabel('Título').inputValue()).toBe('Senha trafega em texto puro'))
  await ide.tool('concluir_tarefa', { id: 2, resultado: 'Bug reescrito.' })
  expect(await ide.tool('proxima_tarefa')).toContain('fila está vazia')
})

it('interromper no aplicativo tira o navegador da IDE', async () => {
  await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'Outro teste' })
  await ui.locator('.sidebar button', { hasText: 'Agente' }).click()
  await ui.getByRole('button', { name: 'Interromper agente' }).click()
  await vi.waitFor(() => expect(ide.tool('navegador_ler')).rejects.toThrow('interrompida'))
  // A tela embutida ficou livre para um novo pedido.
  await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'De novo' })
})

it('quando a IDE fecha, a tarefa volta para a fila e o navegador é liberado', async () => {
  await go('IDE')
  await ui.getByLabel('Pedido').fill('Tarefa interrompida')
  await go('Pôr na fila')
  await ui.getByText('Na fila', { exact: true }).waitFor()
  await ide.tool('proxima_tarefa')
  await ui.getByText('Com a IDE', { exact: true }).waitFor()
  ide.stop()
  await ui.getByText('Na fila', { exact: true }).waitFor()
  await ui.getByText('Nenhuma IDE em uso agora.').waitFor()
  await ui.locator('.running').waitFor({ state: 'detached' })
})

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
