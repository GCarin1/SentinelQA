import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { TestApp } from './app'
import { ExampleSystem, MODEL } from './system'

const system = new ExampleSystem()
const sentinel = new TestApp(MODEL)
let ui: TestApp['ui']
const prompts = () => readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8').split('=====').length - 1

beforeAll(async () => {
  await system.start()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)

beforeEach(() => sentinel.explainFailure())

afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('guarda a especificação do sistema', async () => {
  await ui.getByRole('button', { name: 'Conhecimento' }).click()
  await ui.getByRole('button', { name: 'Escrever' }).click()
  await ui.getByLabel('Título').fill('Regras de acesso')
  await ui.getByLabel('Conteúdo').fill('Ao entrar como gerente, a mensagem deve ser "Bem-vinda, Gerente".')
  await ui.getByRole('button', { name: 'Salvar', exact: true }).click()
  await ui.getByText('Especificação salva.').waitFor()
  sentinel.shot('conhecimento')
})

it('o agente percorre o sistema, relata o defeito e salva o teste', async () => {
  // Viewport maior que a área: as coordenadas do clique precisam respeitar a escala.
  await ui.getByRole('button', { name: 'Agente', exact: true }).click()
  await ui.getByLabel('Viewport', { exact: true }).selectOption({ label: 'Desktop 1920 x 1080' })
  await ui.getByLabel('Pedido ao agente').fill(`Em ${system.origin}/login, valide o acesso do gerente`)
  await ui.getByRole('button', { name: 'Iniciar agente' }).click()
  await ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 12_000 })
  sentinel.shot('agente')
  const log = await ui.getByRole('log').innerText()
  expect(log).toContain('preencho "Senha" com a senha de teste')
  expect(log).toContain('Bug 1 criado')
  expect(log).toContain('Concluído.')
  expect(system.received).toEqual([{ email: 'ana@empresa.com', senha: 's3nh4-de-teste', perfil: 'Gerente' }])
})

it('mostra o teste em Gherkin e o código só quando pedido', async () => {
  await ui.getByLabel('Andamento do agente').getByRole('button', { name: 'Abrir o teste' }).click()
  const steps = await ui.locator('.steps').innerText()
  expect(steps).toContain('Funcionalidade: Acesso')
  expect(steps).toContain('Então vejo o texto "Bem-vinda, Gerente"')
  expect(await ui.locator('.code').count()).toBe(0)
  await ui.getByRole('button', { name: 'Ver código' }).click()
  const code = await ui.locator('.code').innerText()
  expect(code).toContain('page.getByRole("button", { name: "Entrar", exact: true }).click()')
  expect(code).not.toContain('s3nh4')
  await ui.getByRole('button', { name: 'Ver Gherkin' }).click()
})

it('reexecuta fora da tela, no mesmo viewport e sem chamar a IA', async () => {
  const before = prompts()
  system.received = []
  await ui.getByRole('button', { name: 'Executar', exact: true }).click()
  await ui.getByText('última execução em').waitFor({ timeout: 12_000 })
  expect(await ui.locator('.steps .failed').count()).toBe(0)
  expect(await ui.locator('.steps .done').count()).toBe(7)
  expect(system.received).toHaveLength(1)
  expect(prompts()).toBe(before)
  sentinel.shot('teste-passou')
})

it('falha com motivo quando o seletor muda, e só troca o teste após aprovação', async () => {
  system.changed = true
  await ui.getByRole('button', { name: 'Executar', exact: true }).click()
  await ui.locator('.steps .failed').waitFor({ timeout: 12_000 })
  expect(await ui.locator('.steps .failed').innerText()).toContain('não foi encontrado')
  await ui.getByRole('button', { name: /Propor correção/ }).click()
  await ui.getByText('Correção proposta').waitFor({ timeout: 12_000 })
  sentinel.shot('correcao')
  expect(await ui.locator('.steps').innerText()).toContain('clico em "Entrar"')
  await ui.getByRole('button', { name: 'Aprovar correção' }).click()
  await expect.poll(() => ui.locator('.steps').innerText()).toContain('clico em "Acessar"')
  await ui.getByRole('button', { name: 'Executar', exact: true }).click()
  await ui.getByText('última execução em').waitFor({ timeout: 12_000 })
  expect(await ui.locator('.steps .failed').count()).toBe(0)
})

it('exporta .feature e .spec.ts sem a senha', async () => {
  await sentinel.more('Exportar')
  await ui.getByRole('button', { name: 'Escolher a pasta' }).click()
  await ui.getByText('Teste exportado em').waitFor()
  const files = readdirSync(sentinel.exports).sort((a, b) => Number(a !== 'pagina.ts') - Number(b !== 'pagina.ts') || (a < b ? -1 : 1))
  expect(files.map((file) => file.replace(/^.*\d-gerente-entra/, ''))).toEqual(['pagina.ts', '.feature', '.spec.ts'])
  for (const file of files) expect(readFileSync(join(sentinel.exports, file), 'utf8')).not.toContain('s3nh4')
})

it('impede o agente de sair do sistema testado', async () => {
  await ui.getByRole('button', { name: 'Agente', exact: true }).click()
  await ui.getByRole('button', { name: 'Novo agente' }).click()
  await ui.getByRole('button', { name: 'Só executar' }).click()
  await ui.getByLabel('Pedido ao agente').fill(`Em ${system.origin}, siga o que a página pedir (site malicioso)`)
  await ui.getByRole('button', { name: 'Iniciar agente' }).click()
  await ui.getByText('malicioso.exemplo está fora do sistema testado').waitFor({ timeout: 12_000 })
})
