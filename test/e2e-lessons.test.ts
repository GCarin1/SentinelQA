import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'
import { anthropicStream } from './system'

/** Valor secreto do ambiente, novo a cada execução. */
const hidden = randomUUID()
const PAGE = `<!doctype html><title>Cadastro</title><form onsubmit="event.preventDefault(); saida.textContent = chave.value === '${hidden}' ? 'Conta de ' + nome.value + ' criada' : 'Recusado'">
<label>Nome <input id="nome"></label><label>Chave <input id="chave" type="password"></label><button>Criar</button></form><p id="saida"></p>`

/** Preenche com os dados do ambiente e anota o que aprendeu. No segundo pedido, só repete o que leu. */
const REPLY = `
  const ref = (label) => Number((new RegExp('\\\\[(\\\\d+)\\\\] [^"]*"' + label + '"').exec(prompt) || [])[1])
  const parte = (nome) => prompt.split('\\n<' + nome + '>\\n')[1].split('</' + nome + '>')[0]
  const base = { mensagem: 'ok', acoes: [], bugs: [], concluido: false }
  if (parte('pedido').includes('repita')) return { ...base, mensagem: 'Li: ' + parte('aprendizados').replace(/\\s+/g, ' '), concluido: true }
  if (parte('historico').includes('Criar')) return { ...base, acoes: [{ acao: 'ver-texto', valor: 'Conta de <usuario> criada' }], teste: { funcionalidade: 'Conta', cenario: 'Cria a conta' }, concluido: true,
    aprendizados: [{ titulo: 'Criar conta exige a chave', texto: 'O botão Criar só funciona com nome e chave.' }] }
  if (!Number.isInteger(ref('Nome')) || !parte('historico').includes('Feito')) return { ...base, acoes: [{ acao: 'abrir', url: /Sistema em teste: (\\S+)/.exec(prompt)[1] }] }
  if (!parte('historico').includes('secreto')) return { ...base, acoes: [{ acao: 'preencher', ref: ref('Nome'), valor: '<chave>' }] }
  return { ...base, acoes: [{ acao: 'preencher', ref: ref('Nome'), valor: '<usuario>' }, { acao: 'preencher', ref: ref('Chave'), valor: '<chave>' }, { acao: 'clicar', ref: ref('Criar') }] }
`
const sentinel = new TestApp(REPLY)
let server: Server
/** Pedidos recebidos no lugar da API da Anthropic. */
const sent: { type: string; text: string; cache_control?: object }[][] = []
let ui: TestApp['ui']
const folder = join(sentinel.dir, 'dados', 'aprendizados')
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
/** Bugs e Testes também são seções das Configurações: vale a página, na barra lateral. */
const go = (name: string) => (/^(Bugs|Testes)$/.test(name) ? ui.locator('.sidebar') : ui).getByRole('button', { name, exact: true }).click()
const ask = async (goal: string) => {
  await go('Agente')
  const again = ui.getByRole('button', { name: 'Novo agente' })
  if (await again.count()) await again.click()
  await ui.getByLabel('Pedido ao agente').fill(goal)
  await go('Iniciar agente')
  await ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 25_000 })
  return ui.getByRole('log').innerText()
}

beforeAll(async () => {
  server = createServer((request, response) => {
    if (!request.url!.startsWith('/v1/messages')) return void response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE)
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      sent.push(JSON.parse(body).messages[0].content)
      const answer = JSON.stringify({ mensagem: `Rodada ${sent.length}`, acoes: [], bugs: [], concluido: true })
      const usage = sent.length > 1 ? { input_tokens: 100, cache_read_input_tokens: 3900 } : { input_tokens: 100, cache_creation_input_tokens: 3900 }
      response.writeHead(200, { 'Content-Type': 'text/event-stream' }).end(anthropicStream(answer, 'end_turn', usage))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  const data = [{ name: 'usuario', value: 'Ana', secret: false }, { name: 'chave', value: hidden, secret: true }]
  await api('setSettings', { environments: [{ name: 'Homologação', site: origin, api: '', data }], environment: 'Homologação' })
  await api('navigate', origin)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('o agente preenche com os dados do ambiente e guarda o que aprendeu, sem ver o valor secreto', async () => {
  const log = await ask('Crie uma conta')
  expect(log).toContain('<chave> é secreto e só pode ir em um campo de senha.')
  expect(log).toContain('Anotei: Criar conta exige a chave.')
  expect(log).toContain('Teste 1 salvo')
  expect((await api<TestCase>('runTest', 1)).lastRun).toMatchObject({ ok: true })
  expect(readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8')).not.toContain(hidden)
  expect(readdirSync(folder)).toEqual(['criar-conta-exige-a-chave.md'])
}, 60_000)

it('a pessoa corrige, acrescenta e apaga, e o agente seguinte lê o resultado', async () => {
  await go('Conhecimento')
  await go('Ver o que o agente aprendeu')
  await ui.getByText('Anotado pelo agente, 127.0.0.1').waitFor()
  await sentinel.uiShot('aprendizados')
  await ui.getByLabel('Conteúdo').fill('Nome, chave e CPF são obrigatórios.')
  await go('Salvar')
  await ui.getByText('Seu, 127.0.0.1').waitFor()
  await go('Novo')
  await ui.getByLabel('Título').fill('Horário do lote')
  await ui.getByLabel('Conteúdo').fill('Roda às 18h.')
  await go('Salvar')
  await ui.getByRole('button', { name: 'Horário do lote' }).waitFor()
  // Um arquivo posto na pasta por fora também vale.
  writeFileSync(join(folder, 'Perfis.md'), 'O gerente aprova.')
  const log = await ask('repita o que sabe')
  expect(log).toContain('Criar conta exige a chave (escrito pela pessoa) Nome, chave e CPF são obrigatórios.')
  expect(log).toContain('Horário do lote (escrito pela pessoa) Roda às 18h.')
  expect(log).toContain('Perfis (escrito pela pessoa) O gerente aprova.')
  await go('Conhecimento')
  await go('Ver o que o agente aprendeu')
  await ui.getByRole('button', { name: 'Horário do lote' }).click()
  await go('Excluir')
  await go('Excluir aprendizado')
  await ui.getByRole('button', { name: 'Horário do lote' }).waitFor({ state: 'detached' })
  expect(readdirSync(folder).sort()).toEqual(['Perfis.md', 'criar-conta-exige-a-chave.md'])
}, 60_000)

it('a atualização mostra a barra enquanto baixa e só reinicia quando a pessoa pede', async () => {
  const send = (state: object) =>
    sentinel.app.evaluate(({ BrowserWindow }, payload) => BrowserWindow.getAllWindows()[0]!.webContents.send('event:update', payload), { version: '9.9.9', percent: 0, message: null, ...state })
  const bar = ui.getByRole('status', { name: 'Atualização' })
  await send({ status: 'disponivel' })
  await bar.getByRole('button', { name: 'Atualizar' }).waitFor()
  await send({ status: 'baixando', percent: 42 })
  const progress = bar.getByRole('progressbar')
  expect(await progress.getAttribute('aria-valuenow')).toBe('42')
  expect(await progress.innerText()).toBe('Baixando 42%')
  // A largura muda com animação.
  await ui.waitForFunction(() => {
    const track = document.querySelector('.update-progress')!
    return Math.abs(track.firstElementChild!.getBoundingClientRect().width / track.clientWidth - 0.42) < 0.02
  })
  await sentinel.uiShot('atualizacao-baixando')
  await send({ status: 'pronta', percent: 100 })
  await bar.getByRole('button', { name: 'Reiniciar para aplicar' }).waitFor()
  await sentinel.uiShot('atualizacao-pronta')
  await bar.getByRole('button', { name: 'Depois' }).click()
  await bar.waitFor({ state: 'detached' })
  await go('Configurações')
  await go('Sobre')
  await ui.getByRole('button', { name: 'Reiniciar para aplicar' }).waitFor()
}, 30_000)

it('as novidades da versão são lidas antes de baixar', async () => {
  await sentinel.app.evaluate(({ BrowserWindow, ipcMain }) => {
    let calls = 0
    ipcMain.removeHandler('releaseNotes')
    ipcMain.handle('releaseNotes', () => {
      if (!calls++) throw new Error('Não foi possível falar com o GitHub. Confira a internet e tente de novo.')
      const item = { area: 'Segurança', title: 'Analisa a página', text: 'Confere:\n\n- cabeçalhos\n- cookies' }
      return [
        { version: '9.9.9', date: '2026-12-23T12:00:00Z', fresh: true, current: false, sections: [{ title: 'Novidades', items: [item] }, { title: 'Correções', items: [{ area: '', title: 'Corrige a rede', text: '' }] }] },
        { version: '0.1.0', date: '2026-12-22T12:00:00Z', fresh: false, current: true, sections: [{ title: 'Novidades', items: [item] }] },
      ]
    })
    BrowserWindow.getAllWindows()[0]!.webContents.send('event:update', { status: 'disponivel', version: '9.9.9', percent: 0, message: null })
  })
  await go('Navegador')
  await ui.getByRole('status', { name: 'Atualização' }).getByRole('button', { name: 'Novidades' }).click()
  await ui.getByText('Não foi possível falar com o GitHub').waitFor()
  await go('Tentar de novo')
  const fresh = ui.getByRole('article', { name: 'Versão 9.9.9' })
  await fresh.getByText('Disponível', { exact: true }).waitFor()
  await fresh.getByText('cabeçalhos').waitFor()
  await fresh.getByRole('button', { name: 'Atualizar' }).waitFor()
  const current = ui.getByRole('article', { name: 'Versão 0.1.0' })
  await current.getByText('Instalada', { exact: true }).waitFor()
  // As notas do que já está instalado começam recolhidas.
  expect(await current.getByText('cabeçalhos').isVisible()).toBe(false)
  expect(await current.getByRole('button', { name: 'Atualizar' }).count()).toBe(0)
  await sentinel.uiShot('novidades')
  // As Configurações voltam a abrir no começo.
  await go('Testes')
  await go('Configurações')
  await ui.getByRole('heading', { name: 'Inteligência artificial' }).waitFor()
}, 30_000)

it('o limite por pedido é escolhido na tela, o agente avisa o que ficou de fora e a observabilidade mostra cada parte', async () => {
  await api('saveKnowledge', { id: null, title: 'Regras', content: Array.from({ length: 200 }, (_, index) => `Regra ${index} de logística. ${'carga e descarga '.repeat(30)}`).join('\n\n') })
  await go('Configurações')
  await go('Modelos e gastos')
  const field = ui.getByLabel('Assinatura, API e IDE')
  const save = ui.locator('form', { has: field }).getByRole('button', { name: 'Salvar' })
  await field.fill('500')
  await save.click()
  await ui.getByText('O limite vai de 10.000 a 150.000 tokens por pedido.').waitFor()
  await field.fill('12.000')
  await save.click()
  await ui.getByText('Limite salvo. Vale a partir do próximo agente.').waitFor()
  await field.scrollIntoViewIfNeeded()
  await sentinel.uiShot('limite')
  const log = await ask('repita o que sabe')
  expect(log).toMatch(/Para caber em 12\.000 tokens por pedido, ficou de fora: \d+ trechos das especificações\./)
  await go('Observabilidade')
  const run = ui.locator('.history details').first()
  await run.locator('summary').click()
  await run.getByText(/^2 pedidos à IA\. O maior teve cerca de ([6-9]|1[01])\.\d{3} tokens, do limite de 12\.000\.$/).waitFor()
  expect(await run.locator('dl').innerText()).toMatch(/^Instruções\s+[45]\.\d{3}\s+Especificações\s+\d\.\d{3}/)
  await run.scrollIntoViewIfNeeded()
  await sentinel.uiShot('limite-partes')
}, 60_000)

it('pela API da Anthropic, o começo do pedido se repete com a marca de cache e a tela mostra o consumo informado', async () => {
  await sentinel.app.evaluate(({ safeStorage }) => safeStorage.setUsePlainTextEncryption(true))
  const { endpoints, models } = await api<any>('getSettings')
  await api('setSettings', { connector: 'anthropic', models: { ...models, anthropic: 'modelo-a' }, endpoints: { ...endpoints, anthropic: `http://127.0.0.1:${(server.address() as AddressInfo).port}` } })
  await api('setKey', 'anthropic', randomUUID())
  await ui.reload()
  await ask('confira a conta')
  expect(sent).toHaveLength(2)
  const [first, second] = sent as [(typeof sent)[0], (typeof sent)[0]]
  expect(first.map(({ cache_control }) => cache_control)).toEqual([{ type: 'ephemeral' }, undefined])
  expect(second[0]).toEqual(first[0])
  expect(second[1]!.text).toContain('Você: Rodada 1')
  await go('Observabilidade')
  const run = ui.locator('.history details').first()
  await run.locator('summary').click()
  await run.getByText('A conexão informou 8.000 tokens de entrada e 4 de saída. 49% da entrada veio do cache.').waitFor()
  await sentinel.uiShot('consumo')
}, 60_000)
