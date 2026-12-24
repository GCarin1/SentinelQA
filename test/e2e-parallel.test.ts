import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import type { Bridge } from '../src/shared/types'
import { TestApp } from './app'
import { ExampleSystem, MODEL } from './system'

// O Chromium do ambiente faz o papel do Chrome instalado.
process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const system = new ExampleSystem()
// Um pedido com "aguarde" fica em espera até receber uma orientação do usuário.
const sentinel = new TestApp(`
  if (prompt.includes('aguarde') && !prompt.includes('Nova orientação') && prompt.includes('Feito: abro')) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500)
    return { mensagem: 'Esperando', acoes: [{ acao: 'nao-ver-texto', valor: 'texto que não existe' }], concluido: false }
  }
  ${MODEL}`)
let ui: TestApp['ui']

beforeAll(async () => {
  await system.start()
  await sentinel.launch()
  ui = sentinel.ui
  await ui.evaluate(() =>
    window.sentinel.saveKnowledge({ id: null, title: 'Acesso', content: 'Ao entrar, a mensagem deve ser "Bem-vinda, Gerente".' }),
  )
}, 60_000)

beforeEach(() => sentinel.explainFailure())

afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

async function start(goal: string, browser: string, viewport: string): Promise<void> {
  const another = ui.getByRole('button', { name: 'Novo agente' })
  if (await another.isVisible()) await another.click()
  await ui.getByLabel('Pedido ao agente').fill(goal)
  await sentinel.unfold('.agent-options.agent-browser')
  await ui.getByLabel('Navegador do agente').selectOption({ label: browser })
  await ui.getByLabel('Viewport do agente').selectOption({ label: viewport })
  await ui.getByRole('button', { name: 'Iniciar agente' }).click()
  await ui.getByRole('log').waitFor()
}

declare global {
  interface Window {
    sentinel: Bridge
  }
}

const agents = () => ui.locator('.agent-list li')
const finished = () => ui.locator('.agent-list .status.ok').count()

it('coordena três agentes ao mesmo tempo, em navegadores e viewports diferentes', async () => {
  await ui.getByRole('button', { name: 'Agente', exact: true }).click()
  await start(`Em ${system.origin}/login, valide o gerente e aguarde (celular)`, 'Chrome', 'Celular 390 x 844')
  await start(`Em ${system.origin}/login, valide o gerente e aguarde (desktop)`, 'Chrome', 'Desktop 1440 x 900')
  await start(`Em ${system.origin}/login, valide o gerente e aguarde (embutido)`, 'Embutido', 'Notebook 1366 x 768')
  await expect.poll(() => ui.getByText('3 ativos').count()).toBe(1)
  // O segundo agente já traz a visão de todos, com o embutido junto.
  await expect.poll(() => ui.locator('.agent-grid img').count(), { timeout: 15_000 }).toBe(3)
  await sentinel.uiShot('agentes-em-paralelo')
  await ui.getByRole('button', { name: 'Novo agente' }).click()
  await sentinel.unfold('.agent-options.agent-browser')
  await ui.getByLabel('Navegador do agente').selectOption({ label: 'Chrome' })
  await sentinel.uiShot('novo-agente')
  await ui.getByRole('button', { name: 'Cancelar' }).click()
})

it('recusa um segundo agente no navegador embutido', async () => {
  await ui.getByRole('button', { name: 'Novo agente' }).click()
  await ui.getByLabel('Pedido ao agente').fill('Outro pedido')
  await ui.getByRole('button', { name: 'Iniciar agente' }).click()
  await ui.getByText('O navegador embutido já está em uso').waitFor()
  await ui.getByRole('button', { name: 'Cancelar' }).click()
})

it('orienta cada agente em separado e salva um teste de cada', async () => {
  for (const index of [0, 1, 2]) {
    await agents().nth(index).getByRole('button').first().click()
    await ui.getByLabel('Orientação ao agente').fill('Pode seguir')
    await ui.getByRole('button', { name: 'Enviar orientação' }).click()
    await expect.poll(finished, { timeout: 12_000 }).toBe(index + 1)
  }
  expect(system.received).toHaveLength(3)
  const tests = await ui.evaluate(() => window.sentinel.listTests())
  expect(tests.map(({ viewport }) => viewport?.width).sort()).toEqual([1366, 1440, 390])
  await sentinel.uiShot('agentes-concluidos')
})

it('interrompe só o agente escolhido', async () => {
  await start(`Em ${system.origin}/login, aguarde`, 'Chrome', 'Tablet 768 x 1024')
  await ui.getByRole('button', { name: 'Interromper agente' }).click()
  await ui.getByText('Execução interrompida.').waitFor()
  expect(await finished()).toBe(3)
})

it('executa todos os testes no Chrome, em paralelo e sem IA', async () => {
  system.received = []
  await ui.getByRole('button', { name: 'Testes', exact: true }).click()
  await sentinel.runOptions()
  await ui.getByRole('combobox', { name: 'Navegador' }).selectOption({ label: 'Chrome' })
  await ui.getByLabel('Mostrar a janela').click()
  await ui.getByRole('button', { name: 'Executar todos' }).click()
  await expect.poll(() => ui.locator('.bug-list .badge.ok').count(), { timeout: 25_000 }).toBe(3)
  await sentinel.openItem('Gerente entra')
  await ui.locator('.detail-head').getByText('no Chrome').waitFor()
  expect(system.received).toHaveLength(3)
  sentinel.shot('testes-no-chrome')
})

it('cria a tabela de exemplos quando o pedido varia os dados', async () => {
  system.received = []
  await ui.getByRole('button', { name: 'Agente', exact: true }).click()
  await start(`Em ${system.origin}/login, valide todos os perfis`, 'Chrome', 'Desktop 1440 x 900')
  await ui.getByText('O agente percorreu só a primeira das 2 linhas de exemplo.').waitFor({ timeout: 15_000 })
  await ui.getByRole('button', { name: 'Abrir o teste salvo' }).click()
  await ui.getByText('Esquema do Cenário: Cada perfil entra').waitFor()
  await ui.getByRole('button', { name: 'Executar', exact: true }).click()
  await ui.getByText('última execução em').waitFor({ timeout: 20_000 })
  expect((system.received as { perfil: string }[]).map(({ perfil }) => perfil)).toEqual(['Gerente', 'Gerente', 'Cliente'])
  expect(await ui.locator('.steps .examples .status.ok').count()).toBe(2)
  await sentinel.uiShot('exemplos-da-ia')
})
