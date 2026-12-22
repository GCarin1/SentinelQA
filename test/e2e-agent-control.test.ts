import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { McpClient } from './mcp-client'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

// Explora sem fim: só termina quando recebe o pedido para concluir. A pausa dá tempo de ver a tela.
const sentinel = new TestApp(`
  const url = /http:\\/\\/[\\d.:]+/.exec(prompt.split('<pedido>')[1])[0]
  const rodada = prompt.split('<historico>')[1].split('Você: ').length
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 700)
  const base = { mensagem: 'Rodada ' + rodada, acoes: [], bugs: [], concluido: false }
  if (prompt.includes('Só abra a página')) return { ...base, acoes: [{ acao: 'abrir', url }], concluido: true }
  if (prompt.includes('pediu para concluir agora')) return { ...base, acoes: [{ acao: 'abrir', url: url + '/nao-pode' }], teste: { funcionalidade: 'Loja', cenario: 'Lista os itens' }, concluido: true }
  if (rodada === 1) return { ...base, plano: ['Mostra a loja', 'Lista os itens', 'Recusa item sem nome'].map((cenario, i) => ({ cenario, tecnica: '', negativo: i === 2 })), acoes: [{ acao: 'abrir', url }, { acao: 'ver-texto', valor: 'Loja' }],
    teste: { funcionalidade: 'Loja', cenario: 'Mostra a loja' }, bugs: [{ titulo: 'Preço errado', descricao: 'Total não soma.', severidade: 'alta' }] }
  return { ...base, acoes: rodada === 2 ? [{ acao: 'abrir', url }, { acao: 'ver-texto', valor: 'Itens' }] : [{ acao: 'ver-texto', valor: 'Itens' }] }
`)
const cursorFile = join(sentinel.dir, 'pedidos-cursor.txt')
let server: Server
let origin = ''
let visited: string[] = []
let ui: TestApp['ui']
const ides: McpClient[] = []
const go = (name: string) => ui.getByRole('button', { name, exact: true }).click()

beforeAll(async () => {
  const cli = join(sentinel.dir, 'bin', 'cursor-agent')
  writeFileSync(
    cli,
    `#!/usr/bin/env node
const fs = require('node:fs')
const args = process.argv.slice(2)
if (args[0] === 'status') console.log('{"isAuthenticated":true}')
else if (args[0] === 'models') console.log('auto - Auto\\nrapido - Modelo rápido')
else {
  const prompt = fs.readFileSync('pedido.md', 'utf8')
  fs.appendFileSync(${JSON.stringify(cursorFile)}, args.join(' ') + '\\n')
  const url = /http:\\/\\/[\\d.:]+/.exec(prompt.split('<pedido>')[1])[0]
  console.log(JSON.stringify({ result: JSON.stringify({ mensagem: 'Pelo Cursor', acoes: [{ acao: 'abrir', url }], bugs: [], concluido: true }) }))
}`,
  )
  chmodSync(cli, 0o755)
  server = createServer((request, response) => {
    visited.push(request.url!)
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Loja</title><h1>Loja</h1><p>Itens</p>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  mkdirSync(join(sentinel.home, '.cursor'))
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  ides.forEach((ide) => ide.stop())
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('cada agente usa a conexão e o modelo escolhidos ao iniciar', async () => {
  await go('Agente')
  const start = async (ai: string, browser: string) => {
    await ui.getByLabel('Pedido ao agente').fill(`Só abra a página ${origin}`)
    await go('Só executar')
    await ui.getByLabel('IA do agente').selectOption({ label: ai })
    await sentinel.unfold('.agent-options.browser')
    await ui.getByLabel('Navegador do agente').selectOption({ label: browser })
    if (browser === 'Chrome') await ui.getByLabel('Mostrar a janela do navegador').uncheck()
    await go('Iniciar agente')
    await ui.getByRole('log').waitFor()
  }
  await sentinel.uiShot('agente-formulario')
  await start('Cursor, Modelo rápido', 'Embutido')
  await go('Novo agente')
  await start('Claude, Haiku (mais recente)', 'Chrome')
  await vi.waitFor(async () => expect(await ui.locator('.agent-list .status.ok').count()).toBe(2), 20_000)
  expect(readFileSync(cursorFile, 'utf8')).toContain('--model rapido')
  await ui.getByRole('region', { name: 'Andamento do agente' }).getByText('Claude, haiku').waitFor()
  // A escolha de um agente não muda a conexão padrão.
  expect(await ui.evaluate(() => (window as any).sentinel.getSettings())).toMatchObject({ connector: 'claude', models: { claude: 'sonnet' } })
})

it('a exploração mostra o andamento, conclui quando a pessoa pede e resume o que deixou', async () => {
  await go('Novo agente')
  await ui.getByLabel('Pedido ao agente').fill(`Explore a loja em ${origin}`)
  await go('Explorar')
  await ui.locator('form.ask').getByLabel('Duração').selectOption('curta')
  await go('Iniciar agente')
  const progress = ui.getByRole('region', { name: 'Andamento do agente' })
  await progress.getByText('1 de 3 cenários previstos, 1 bug').waitFor()
  await progress.getByText(/^Rodada [3-9] de 15$/).waitFor()
  await sentinel.uiShot('agente-andamento')
  visited = []
  await progress.getByRole('button', { name: 'Concluir agora' }).click()
  await progress.getByRole('button', { name: 'Concluindo' }).waitFor()
  const end = ui.locator('.entry.fim')
  await end.waitFor()
  expect(await end.innerText()).toBe('Concluído. Você pediu para concluir.\nDeixou 2 testes, 1 bug e 0 dúvidas.')
  expect(await ui.locator('.entry.erro').count()).toBe(0)
  // Na última rodada, o agente só fecha o que já fez.
  expect(visited).not.toContain('/nao-pode')
  await progress.getByText(/^Terminou na rodada/).waitFor()
  await sentinel.uiShot('agente-fim')
}, 30_000)

it('com duas IDEs conectadas, só a escolhida recebe a tarefa', async () => {
  await go('IDE')
  const card = ui.getByRole('group', { name: 'Cursor', exact: true })
  await card.getByRole('button', { name: 'Conectar', exact: true }).click()
  await card.getByText('Conectado', { exact: true }).waitFor()
  const { mcpServers } = JSON.parse(readFileSync(join(sentinel.home, '.cursor', 'mcp.json'), 'utf8'))
  for (const name of ['cursor-um', 'claude-dois']) {
    const ide = new McpClient(mcpServers.sentinelqa, name)
    ides.push(ide)
    await ide.start()
  }
  const [cursor, claude] = ides as [McpClient, McpClient]
  await cursor.tool('listar_testes')
  await claude.tool('listar_testes')
  await ui.getByLabel('Quem faz').selectOption('claude-dois')
  await ui.getByLabel('Pedido', { exact: true }).fill('Teste o acesso')
  await go('Pôr na fila')
  await ui.getByText('Para: claude-dois.').waitFor()
  await sentinel.uiShot('ide-destino')
  expect(await cursor.tool('proxima_tarefa')).toContain('fila está vazia')
  expect(await claude.tool('proxima_tarefa')).toContain('Teste o acesso')
  await ui.getByText('Com: claude-dois.').waitFor()
  await claude.tool('concluir_tarefa', { id: 1, resultado: 'Feito.' })

  // Um bug também vai para a IDE escolhida, e a tela diz onde ele está.
  await go('Bugs')
  await sentinel.more('Enviar para cursor-um')
  await ui.getByText('Texto pedido à IDE (cursor-um): esperando você falar com o agente dela').waitFor()
  expect(await sentinel.app.evaluate(({ clipboard }) => clipboard.readText())).toContain('pegue a próxima tarefa da fila')
  expect(await claude.tool('proxima_tarefa')).toContain('fila está vazia')
  expect(await cursor.tool('proxima_tarefa')).toContain('Preço errado')
  await ui.getByText('em andamento').waitFor()
  await sentinel.uiShot('bug-ide')
  expect(existsSync(cursorFile)).toBe(true)
  expect(sentinel.errors).toEqual([])
}, 30_000)
