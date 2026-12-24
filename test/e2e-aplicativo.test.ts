import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import type { NoticeTarget } from '../src/shared/notices'
import type { Settings } from '../src/shared/types'
import { TestApp } from './app'
import { bug, evidence } from './fixtures'

vi.setConfig({ testTimeout: 60_000 })
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const data = join(sentinel.dir, 'dados')
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const dialog = () => ui.locator('dialog[open]')
const row = (name: string) => ui.getByRole('row', { name: new RegExp(`^${name}`) })
const section = async (name: string) => {
  await button('Configurações').click()
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name, exact: true }).click()
}
const size = (width: number, height: number) => sentinel.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!), [width, height])
const current = () => ui.locator('.sidebar [aria-current="page"]').innerText()
/** Avisos mostrados, com um clique que se pode repetir. */
const spy = () =>
  sentinel.app.evaluate(({ BrowserWindow, Notification, safeStorage }) => {
    safeStorage.setUsePlainTextEncryption(true)
    BrowserWindow.getAllWindows()[0]!.isFocused = () => false
    const list: Electron.Notification[] = ((globalThis as any).avisos = [])
    Notification.isSupported = () => true
    Notification.prototype.show = function () {
      list.push(this)
    }
  })
const notes = () => sentinel.app.evaluate(() => (globalThis as any).avisos.map(({ title, body }: any) => `${title}: ${body}`) as string[])
const click = () => sentinel.app.evaluate(() => (globalThis as any).avisos.at(-1).emit('click'))
const reopen = async () => {
  await sentinel.app.close()
  await sentinel.launch()
  ui = sentinel.ui
  await spy()
}
const failing = (name: string) => api<{ id: number }>('saveTest', { id: null, feature: 'Loja', name, folder: '', tags: [], covers: [], examples: null, steps: [{ action: 'abrir', url: 'http://127.0.0.1:9/' }, { action: 'ver-texto', value: 'Loja' }] })
let kept = 0

beforeAll(async () => {
  const store = new Store(data)
  const lastRun = { startedAt: new Date().toISOString(), durationMs: 5, ok: false, failedStep: 0, message: 'x', browser: 'embutido' as const, environment: '' }
  const { id } = store.addTest({ feature: 'Loja', name: 'Carrinho', steps: [{ action: 'abrir', url: 'http://127.0.0.1:9/' }], viewport: { width: 800, height: 600 } })
  kept = id
  store.updateTest(id, { lastRun }, Buffer.alloc(300_000, 1))
  store.addRun({ kind: 'teste', title: 'Carrinho', startedAt: new Date(Date.now() - 40 * 86_400_000).toISOString(), durationMs: 5, ok: false, message: 'x', connector: null, model: null, costUsd: null, browser: 'embutido', actions: [] })
  store.addBug({ evidence, images: [] }, bug)
  store.addSpending('a', 'Claude', 3)
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await spy()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(() => sentinel.app?.close().catch(() => {}), 20_000)

it('a limpeza tira as telas das falhas, e o teste diz o que houve', async () => {
  await section('Armazenamento')
  await row('Telas das falhas').getByText('293 KB').waitFor()
  await row('Vídeos das falhas').getByText('Nada guardado').waitFor()
  await sentinel.uiShot('armazenamento')
  await button('Limpar telas das falhas').click()
  await dialog().getByText('1 imagem, 293 KB. As que já estão em um bug continuam nele.').waitFor()
  await sentinel.uiShot('armazenamento-pergunta')
  await dialog().getByRole('button', { name: 'Limpar' }).click()
  await ui.getByText('Telas apagadas: 293 KB liberados.').waitFor()
  await row('Telas das falhas').getByText('Nada guardado').waitFor()
  expect(existsSync(join(data, 'falhas', `${kept}.jpg`))).toBe(false)
  await button('Testes').first().click()
  await sentinel.openItem('Carrinho')
  await ui.getByText('A tela desta falha foi apagada na limpeza.').waitFor()
  expect(await api<unknown[]>('listBugs')).toHaveLength(1)
})

it('o prazo pergunta antes de apagar, e cancelar volta ao que era', async () => {
  await section('Armazenamento')
  const period = ui.getByLabel('Apagar sozinho o que tiver mais de')
  expect(await period.inputValue()).toBe('0')
  await period.selectOption('30')
  await dialog().getByText(/^Agora sai 1 execução, /).waitFor()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await vi.waitFor(async () => expect(await period.inputValue()).toBe('0'))
  await period.selectOption('30')
  await dialog().getByRole('button', { name: 'Apagar e manter ligado' }).click()
  await ui.getByText(/^Limpeza feita: /).waitFor()
  expect((await api<Settings>('getSettings')).cleanup).toBe(30)
  await row('Histórico de execuções').getByText('Nada guardado').waitFor()
})

it('a senha de um dado excluído aparece sem o valor e pode ser apagada', async () => {
  const value = randomUUID()
  await api('createProject', { name: 'Loja', dir: join(sentinel.exports, 'loja'), site: 'http://127.0.0.1:9', copy: false, login: null, workflow: false })
  await api('setSettings', { data: [{ name: 'SENHA_ADMIN', value, secret: true }] })
  // O dado sai da pasta sem passar pelo aplicativo, como em uma troca de branch.
  await api('closeProject')
  const file = join(sentinel.exports, 'loja', 'data', 'dados.json')
  expect(readFileSync(file, 'utf8')).not.toContain(value)
  writeFileSync(file, '[]\n')
  await section('Aparência')
  await section('Armazenamento')
  await ui.getByText('1 senha sem uso', { exact: true }).waitFor()
  await button('Ver e apagar').click()
  await dialog().getByText('Projeto Loja: SENHA_ADMIN').waitFor()
  expect(await ui.locator('body').innerText()).not.toContain(value)
  await sentinel.uiShot('senhas-sem-uso')
  await dialog().getByRole('button', { name: 'Apagar' }).click()
  await ui.getByText('Nenhuma senha sem uso.').waitFor()
})

it('o aviso do grupo leva aos testes que falharam e respeita o que não foi salvo', async () => {
  const ids = [(await failing('Login')).id, (await failing('Busca')).id]
  await failing('Outro')
  await api('setSettings', { testWatch: false })
  await api('runTests', ids)
  expect((await notes()).at(-1)).toBe('2 testes falharam: Login; Busca. De 2 testes.')
  await click()
  await vi.waitFor(async () => expect(await current()).toContain('Testes'))
  await vi.waitFor(async () => expect(await ui.locator('.bug-list button[data-row]').count()).toBe(2))
  await sentinel.uiShot('aviso-testes')

  await ui.locator('.register-head').getByRole('button', { name: /^Dados/ }).click()
  await button('Criar dado').click()
  await ui.getByLabel('Nome do dado').fill('CUPOM')
  await click()
  await dialog().getByText('Sair sem salvar o dado?').waitFor()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  expect(await ui.getByLabel('Nome do dado').inputValue()).toBe('CUPOM')
  await click()
  await dialog().getByRole('button', { name: /sem salvar/i }).click()
  await vi.waitFor(async () => expect(await ui.locator('.bug-list button[data-row]').count()).toBe(2))
  // Um teste só, executado na mão, não avisa. Com o aplicativo à frente, nada avisa.
  const before = (await notes()).length
  await api('runTests', ids.slice(0, 1))
  await sentinel.app.evaluate(({ BrowserWindow }) => void (BrowserWindow.getAllWindows()[0]!.isFocused = () => true))
  await api('runTests', ids)
  await sentinel.app.evaluate(({ BrowserWindow }) => void (BrowserWindow.getAllWindows()[0]!.isFocused = () => false))
  expect(await notes()).toHaveLength(before)
})

it('o aviso de outro projeto e o de um agente que sumiu abrem a página sem erro', async () => {
  const send = (target: NoticeTarget) => sentinel.app.evaluate(({ BrowserWindow }, value) => BrowserWindow.getAllWindows()[0]!.webContents.send('event:openNotice', value), target)
  await send({ place: { to: 'testes', result: { passed: 0, failed: ['x'], failedIds: [999] } }, project: { id: 'outro', name: 'Pedidos' } })
  await ui.getByText('Este aviso era do projeto Pedidos.').waitFor()
  await vi.waitFor(async () => expect(await ui.locator('.bug-list button[data-row]').count()).toBe(4))
  await send({ place: { to: 'agente', agent: 77 }, project: null })
  await vi.waitFor(async () => expect(await current()).toContain('Agente'))
  await send({ place: { to: 'gastos' }, project: null })
  await ui.getByRole('heading', { name: 'Limite de gasto' }).waitFor()
  await send({ place: { to: 'testes', result: null, error: 'Execução agendada: não terminou. Motivo.' }, project: null })
  await ui.getByText('Execução agendada: não terminou. Motivo.').waitFor()
  expect(sentinel.errors).toEqual([])
})

it('os avisos e a abertura mostram o que vale neste computador', async () => {
  await section('Abertura e avisos')
  const login = ui.getByLabel('Iniciar com o computador')
  await ui.getByText('O início automático só existe no Windows e no Mac.').waitFor()
  expect(await login.isDisabled()).toBe(true)
  expect(await ui.getByLabel('Quando o gasto chegar a 80% do limite').isDisabled()).toBe(true)
  await button('Testar aviso').click()
  await ui.getByText('Aviso enviado. Se ele não apareceu', { exact: false }).waitFor()
  expect((await notes()).at(-1)).toMatch(/^Aviso de teste/)
  await sentinel.uiShot('abertura')
  await ui.getByLabel('Quando um grupo de testes terminar').selectOption('nunca')
  await ui.getByLabel('Quando o agente parar: esperar você ou terminar').click()
  await vi.waitFor(async () => expect(await ui.getByLabel('Tocar um som').isDisabled()).toBe(true))
  // Uma mudança logo depois da outra não desfaz a primeira.
  expect((await api<Settings>('getSettings')).notices).toMatchObject({ batch: 'nunca', waiting: false })
})

it('abre direto na página escolhida, e o projeto só reabre quando está marcado', async () => {
  await ui.getByLabel('Página inicial').selectOption('ultima')
  await api('openProject', join(sentinel.exports, 'loja'))
  await button('Bugs').first().click()
  await section('Aparência')
  await vi.waitFor(async () => expect((await api<Settings>('getSettings')).lastPage).toBe('bugs'))
  await reopen()
  expect(await current()).toContain('Bugs')
  expect((await api<Settings>('getSettings')).project).toContain('loja')
  await section('Abertura e avisos')
  await ui.getByLabel('Reabrir o último projeto').click()
  await vi.waitFor(async () => expect((await api<Settings>('getSettings')).reopenProject).toBe(false))
  await reopen()
  expect((await api<Settings>('getSettings')).project).toBe('')
  expect(await current()).toContain('Bugs')
})

it('o diagnóstico mostra o texto exato que é salvo, sem nada da pessoa', async () => {
  const [name, host] = [`Zx${randomUUID().slice(0, 8)}`, `${randomUUID()}.test`]
  await failing(name)
  await expect(api('openProject', `/home/${name}/${host}`)).rejects.toThrow()
  await ui.evaluate((text) => void setTimeout(() => { throw new Error(text) }), `Cannot read https://${host}/${name}`)
  await vi.waitFor(() => expect(sentinel.errors.splice(0)).toHaveLength(1))
  await sentinel.app.evaluate((_electron, text) => void Promise.reject(new Error(`Cannot read ${text}`)), name)
  await section('Sobre')
  await button('Gerar diagnóstico').click()
  const text = (await ui.getByLabel('Texto do diagnóstico').textContent())!
  await sentinel.uiShot('diagnostico')
  for (const value of [name, host, 'loja', sentinel.dir, 'Carrinho']) expect(text.toLowerCase(), value).not.toContain(value.toLowerCase())
  expect(text).toContain('Testes: 5')
  expect(text).toContain('openProject')
  expect(text).toContain('Cannot read <endereço>')
  const file = join(sentinel.exports, 'diagnostico.txt')
  await sentinel.app.evaluate(({ dialog }, filePath) => void (dialog.showSaveDialog = async () => ({ canceled: false, filePath })), file)
  await button('Salvar arquivo').click()
  await ui.getByText(`Diagnóstico salvo em ${file}`).waitFor()
  expect(readFileSync(file, 'utf8')).toBe(text)
  await button('Copiar').click()
  await ui.getByText('Diagnóstico copiado.').waitFor()
  expect(text).toContain('principal')
  await dialog().getByRole('button', { name: 'Fechar' }).last().click()
})

it('cabe na menor janela, no tema claro', async () => {
  await api('setSettings', { theme: 'claro' })
  await ui.reload()
  await vi.waitFor(async () => expect(await ui.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light'))
  await size(1024, 640)
  for (const [name, shot] of [['Armazenamento', 'armazenamento'], ['Abertura e avisos', 'abertura'], ['Sobre', 'sobre']] as const) {
    await section(name)
    await ui.waitForTimeout(300)
    expect(await ui.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await sentinel.uiShot(`${shot}-1024-claro`)
  }
  await button('Gerar diagnóstico').click()
  await ui.getByLabel('Texto do diagnóstico').waitFor()
  await sentinel.uiShot('diagnostico-1024-claro')
  expect(sentinel.errors).toEqual([])
})
