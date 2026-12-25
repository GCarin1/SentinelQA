import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import type { Run } from '../src/shared/types'
import { TestApp } from './app'
import { bug, evidence } from './fixtures'
import { TrackerServer } from './tracker-server'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const server = new TrackerServer()
const sentinel = new TestApp('return {}')
const data = join(sentinel.dir, 'dados')
const vault = join(sentinel.dir, 'cofre')
const profile = join(sentinel.dir, 'perfil.zip')
let ui: TestApp['ui']
/** Bugs e Testes também são seções das Configurações: vale a página, na barra lateral. */
const go = (name: string) => (/^(Bugs|Testes)$/.test(name) ? ui.locator('.sidebar') : ui).getByRole('button', { name, exact: true }).click()
const pick = (path: string) =>
  sentinel.app.evaluate(({ dialog }, target) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] })
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: target })
  }, path)

/** Um histórico conhecido: 12 dias com testes, agentes com e sem custo e bugs de três severidades. */
function seed(): void {
  const store = new Store(data)
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  const run = (patch: Partial<Run>, days: number) =>
    store.addRun({
      kind: 'teste', title: 'Gerente entra', startedAt: ago(days), durationMs: 2400, ok: true, message: null,
      connector: null, model: null, costUsd: null, browser: 'chrome', actions: [], ...patch,
    })
  for (let day = 0; day < 12; day++) {
    for (let index = 0; index <= day % 4; index++) run({}, day * 2)
    if (day % 3 === 0) run({ ok: false, message: 'O texto não apareceu.' }, day * 2)
  }
  run({ kind: 'agente', title: 'Valide o acesso do gerente', connector: 'Claude', model: 'sonnet', costUsd: 0.0421, durationMs: 74_000, actions: [{ text: 'abro "https://app.test"', ok: true }, { text: 'clico em "Entrar"', ok: false }] }, 1)
  run({ kind: 'agente', title: 'Explore o cadastro', connector: 'IDE' }, 2)
  run({ kind: 'agente', title: 'Confira os pedidos', connector: 'Anthropic', usage: { input: 9000, output: 1000, cached: 6750 } }, 3)
  run({ title: 'Execução antiga' }, 60)
  for (const severity of ['critica', 'alta', 'alta', 'baixa'] as const) {
    store.addBug({ evidence, images: [{ name: 'pagina.png', label: 'Página', dataUrl: PNG }] }, { ...bug, severity })
  }
  store.addTest({ feature: 'Acesso', name: 'Gerente entra', viewport: null, steps: [{ action: 'abrir', url: 'https://app.test/' }] })
  store.close()
}

beforeAll(async () => {
  await server.start()
  mkdirSync(join(vault, '.obsidian'), { recursive: true })
  seed()
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ safeStorage }) => safeStorage.setUsePlainTextEncryption(true))
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server.stop()
}, 20_000)

it('os totais da observabilidade coincidem com o banco', async () => {
  await go('Observabilidade')
  const store = new Store(data)
  const runs = store.runs(new Date(Date.now() - 29 * 86_400_000).toISOString()).filter(({ kind }) => kind === 'teste')
  const bugs = store.bugs().length
  store.close()
  const tile = (label: string) => ui.locator('.tiles > div', { hasText: label }).innerText()
  const passed = runs.filter(({ ok }) => ok).length
  expect(await tile('Aprovação dos testes')).toContain(`${passed} de ${runs.length} execuções`)
  expect(await tile('Aprovação dos testes')).toContain(`${Math.round((passed / runs.length) * 100)}%`)
  expect(await tile('Bugs registrados')).toContain(String(bugs))
  expect(await tile('Custo da IA')).toMatch(/US\$ 0,0421[\s\S]*2 sem custo\. 10\.000 tokens informados\. 75% da entrada veio do cache/)

  await ui.getByText('Ver em tabela').click()
  const cells = await ui.locator('.numbers tbody td').allInnerTexts()
  const sum = cells.filter((_, index) => index % 3).reduce((total, cell) => total + Number(cell), 0)
  expect(sum).toBe(runs.length)
  await ui.getByText('Ver em tabela').click()
  await ui.locator('.plot li[tabindex]').last().hover()
  await ui.locator('.tip').waitFor()
  await sentinel.uiShot('observabilidade')
  await go('90 dias')
  await ui.getByText('Execução antiga').waitFor()
  await sentinel.uiShot('observabilidade-90')
})

it('uma execução do agente mostra ações, duração e custo, ou que o custo falta', async () => {
  const run = ui.locator('.history details', { hasText: 'Valide o acesso do gerente' })
  expect(await run.locator('summary').innerText()).toMatch(/1 min 14 s[\s\S]*US\$ 0,0421/)
  await run.locator('summary').click()
  await run.getByText('clico em "Entrar" (falhou)').waitFor()
  expect(await ui.locator('.history summary', { hasText: 'Explore o cadastro' }).innerText()).toContain('Custo indisponível')
})

it('configura o Jira pela interface, com motivo quando o token está errado', async () => {
  await go('Configurações')
  await ui.locator('.subnav').getByRole('button', { name: 'Bugs', exact: true }).click()
  const jira = ui.getByRole('group', { name: 'Jira' })
  await jira.getByLabel('Site do Jira').fill(server.origin)
  await jira.getByRole('button', { name: 'Usar site' }).click()
  await jira.getByLabel('E-mail da conta').fill('ana@empresa.com')
  await jira.getByRole('button', { name: 'Usar e-mail' }).click()
  await jira.getByLabel('Token de API').fill('errado')
  await jira.getByRole('button', { name: 'Guardar' }).click()
  await jira.getByText('recusou o e-mail ou o token').waitFor()
  await jira.getByRole('button', { name: 'Apagar' }).click()
  await jira.getByLabel('Token de API').fill('token-jira')
  await jira.getByRole('button', { name: 'Guardar' }).click()
  await jira.getByLabel('Projeto').selectOption('QA')
  await jira.getByText('Configurado', { exact: true }).waitFor()
  expect(await jira.getByLabel('Tipo de item').inputValue()).toBe('2')
})

it('configura o Businessmap e o Obsidian', async () => {
  const map = ui.getByRole('group', { name: 'Businessmap' })
  await map.getByLabel('Site do Businessmap').fill(server.origin)
  await map.getByRole('button', { name: 'Usar site' }).click()
  await map.getByLabel('Chave de API').fill('chave-bm')
  await map.getByRole('button', { name: 'Guardar' }).click()
  await map.getByLabel('Quadro').selectOption({ label: 'Defeitos' })
  await map.getByLabel('Coluna').selectOption({ label: 'Triagem' })
  await map.getByText('Configurado', { exact: true }).waitFor()
  const obsidian = ui.getByRole('group', { name: 'Obsidian' })
  await go('Escolher cofre')
  await ui.getByText('não é um cofre do Obsidian').waitFor()
  await pick(vault)
  await go('Escolher cofre')
  await obsidian.getByText('Configurado', { exact: true }).waitFor()
  await ui.getByRole('group', { name: 'Jira' }).scrollIntoViewIfNeeded()
  await sentinel.uiShot('destinos')
})

it('envia o bug a cada destino e guarda os endereços', async () => {
  await go('Bugs')
  await sentinel.openItem(4)
  await sentinel.menu('Exportar', 'Enviar para o Jira')
  await ui.getByText('Bug 4 criado no Jira: QA-12.').waitFor()
  // Pela rede do aplicativo, o anexo precisa chegar inteiro.
  const upload = server.last('/rest/api/3/issue/QA-12/attachments').body
  expect(upload.includes(Buffer.from(PNG.split(',')[1]!, 'base64'))).toBe(true)
  await sentinel.menu('Exportar', 'Enviar para o Businessmap')
  await ui.getByText('a API do Businessmap não recebe arquivos').waitFor()
  await sentinel.menu('Exportar', 'Enviar para o Obsidian')
  await ui.getByText('Nota criada em').waitFor()
  expect(readdirSync(join(vault, 'SentinelQA'))).toContain('bug-0004-pagamento-falha.md')
  await ui.getByText('Jira QA-12').waitFor()
  await ui.getByText('Businessmap 77').waitFor()
  await sentinel.uiShot('bug-exportado')
  await sentinel.app.evaluate(({ shell }) => {
    shell.openExternal = async (url) => void ((globalThis as any).aberto = url)
  })
  await ui.getByRole('button', { name: /^Jira QA-12/ }).click()
  await vi.waitFor(async () => expect(await sentinel.app.evaluate(() => (globalThis as any).aberto)).toBe(`${server.origin}/browse/QA-12`))
})

it('traz de volta o status do item e oferece fechar o bug aqui', async () => {
  server.issues = { 'QA-12': { name: 'Em análise', category: 'indeterminate' } }
  server.cards = { 77: { column_id: 14, section: 2 } }
  await go('Atualizar status')
  await ui.getByRole('button', { name: 'Jira QA-12, Em análise' }).waitFor()
  await ui.getByRole('button', { name: 'Businessmap 77, Pronto' }).waitFor()
  server.issues['QA-12']!.category = 'done'
  server.issues['QA-12']!.name = 'Concluído'
  server.cards['77'] = { column_id: 15, section: 4 }
  await go('Atualizar status')
  const notice = ui.getByRole('group', { name: 'Concluídos em outra ferramenta' })
  await notice.getByText('O bug 4 está aberto aqui, mas o item dele já foi concluído no Jira e no Businessmap.').waitFor()
  await sentinel.uiShot('bug-concluido-la')
  await notice.getByRole('button', { name: 'Marcar como corrigido' }).click()
  await vi.waitFor(async () => expect(await ui.getByLabel('Status do bug').inputValue()).toBe('corrigido'))
  expect(await notice.count()).toBe(0)
})

it('exporta o perfil sem as credenciais e importa de volta', async () => {
  await go('Configurações')
  await go('Perfil')
  await pick(profile)
  await go('Exportar perfil')
  await ui.getByText('Perfil exportado em').waitFor()
  const file = readFileSync(profile, 'latin1')
  for (const secret of ['token-jira', 'chave-bm', 'errado']) expect(file).not.toContain(secret)

  await go('Bugs')
  await sentinel.openItem(4)
  await sentinel.more('Excluir')
  await go('Excluir bug')
  await vi.waitFor(async () => expect(await ui.locator('.bug-list li:not(.folder) button').count()).toBe(3))
  await go('Configurações')
  await ui.locator('.subnav').getByRole('button', { name: 'Bugs', exact: true }).click()
  // A conta muda depois da exportação: ao restaurar a antiga, o token atual não pode ir junto.
  const jira = ui.getByRole('group', { name: 'Jira' })
  await jira.getByLabel('E-mail da conta').fill('bia@empresa.com')
  await jira.getByRole('button', { name: 'Usar e-mail' }).click()
  await jira.getByLabel('Token de API').fill('token-da-bia')
  await jira.getByRole('button', { name: 'Guardar' }).click()
  await jira.getByText('Token de API no cofre').waitFor()
  await go('Perfil')
  await go('Importar perfil')
  await ui.getByText('Itens novos: testes 0, especificações 0, bugs 1.').waitFor()
  await ui.locator('.subnav').getByRole('button', { name: 'Bugs', exact: true }).click()
  await jira.getByLabel('Token de API').waitFor()
  expect(await jira.getByLabel('E-mail da conta').inputValue()).toBe('ana@empresa.com')
  await go('Bugs')
  await vi.waitFor(async () => expect(await ui.locator('.bug-list li:not(.folder) button').count()).toBe(4))
  expect(sentinel.errors).toEqual([])
})
