import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { addTests, bare, changeTest, clone, content, fill, git, ID, open, saveAll, see, starter, testOf, type Person } from './git-people'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'
vi.setConfig({ testTimeout: 60_000 })

let app: TestApp
beforeEach(() => {
  app = new TestApp('return {}')
  app.explainFailure()
})
afterEach(async () => {
  await app.app?.close()
}, 20_000)

const store = <T>(work: (store: Store) => T): T => {
  const data = new Store(join(app.dir, 'dados'))
  try {
    return work(data)
  } finally {
    data.close()
  }
}
async function launch(): Promise<void> {
  await app.launch()
  await app.ui.locator('.project .where').first().click()
  await app.ui.locator('.project').getByRole('button', { name: 'Loja' }).last().click()
  await app.ui.locator('.project').getByRole('button', { name: /^Versões/ }).waitFor()
}
function remember(who: Person): void {
  who.store.close()
  store((data) => data.saveSettings({ projects: [{ name: 'Loja', dir: who.dir }] } as never))
}
const button = (name: string) => app.ui.getByRole('button', { name, exact: true })
const toBranches = async () => {
  await app.ui.locator('.project').getByRole('button', { name: /^Versões/ }).click()
  await app.ui.getByRole('group', { name: 'Parte', exact: true }).getByRole('button', { name: /^Branches/ }).click()
}
const row = (name: string) => app.ui.locator('.branch-tree li').filter({ has: app.ui.locator(`.branch-name strong > span[title="${name}"]`) })
const panel = (name: string) => app.ui.getByRole('complementary', { name: `Branch ${name}` })
const commit = (dir: string, file: string) => {
  writeFileSync(join(dir, file), `${file}\n`)
  git(dir, 'add', file)
  git(dir, 'commit', '-q', '-m', file)
}

it('a árvore mostra quem nasceu de quem e onde a pessoa está, e a correção permanece', async () => {
  const who = await starter()
  await who.versions.createBranch('develop')
  commit(who.dir, 'develop.txt')
  await who.versions.createBranch('cupom')
  commit(who.dir, 'cupom.txt')
  // Criada por fora do aplicativo.
  git(who.dir, 'switch', '-q', '-c', 'externa')
  commit(who.dir, 'externa.txt')
  git(who.dir, 'switch', '-q', 'cupom')
  remember(who)
  await launch()
  await toBranches()

  // Cada filha vem depois da mãe, um nível para dentro.
  await expect.poll(() => app.ui.locator('.branch-name strong > span[title]').allInnerTexts()).toEqual(['main', 'develop', 'cupom', 'externa'])
  const indent = (name: string) => row(name).locator('.branch-name').evaluate((element) => Number.parseInt((element as HTMLElement).style.paddingLeft) || 0)
  const levels = await Promise.all(['main', 'develop', 'cupom', 'externa'].map(indent))
  expect(levels).toEqual([...levels].sort((a, b) => a - b))
  expect(new Set(levels).size).toBe(4)
  await row('cupom').getByText('Você está aqui').waitFor()
  expect(await app.ui.getByText('Você está aqui').count()).toBe(1)

  await row('develop').getByRole('button').click()
  await panel('develop').getByText('Nasceu de').waitFor()
  expect(await panel('develop').locator('dl > div').first().innerText()).toContain('main')
  expect(await panel('develop').locator('dl > div').first().innerText()).not.toContain('provável')

  await row('externa').getByRole('button').click()
  const born = panel('externa').locator('dl > div').first()
  await expect.poll(() => born.innerText()).toContain('cupom')
  expect(await born.innerText()).toContain('provável')
  await panel('externa').getByRole('button', { name: 'Corrigir: nasceu de' }).click()
  await panel('externa').getByRole('combobox', { name: 'Nasceu de' }).selectOption('develop')
  await expect.poll(() => born.innerText()).toContain('develop')
  expect(await born.innerText()).not.toContain('provável')

  await app.app.close()
  await launch()
  await toBranches()
  await row('externa').getByRole('button').click()
  const again = panel('externa').locator('dl > div').first()
  await expect.poll(() => again.innerText()).toContain('develop')
  expect(await again.innerText()).not.toContain('provável')
  expect(git(who.dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('cupom')
})

it('a linhagem do teste mostra versões, autor, cópia, regra e bug, e restaurar cria uma mudança nova', async () => {
  const who = await starter()
  changeTest(who, ID.apply, (item) => ({ ...item, covers: [{ doc: 'Manual de compras', rule: 'Cupom muda o total' }] }))
  await saveAll(who, 'Liga a regra')
  await who.versions.publish(bare())
  const bia = await clone(git(who.dir, 'remote', 'get-url', 'origin'))
  changeTest(bia, ID.apply, (item) => ({ ...item, steps: [open, fill('DA-BIA'), see('ok')] }))
  await saveAll(bia, 'Troca o cupom')
  await bia.versions.sync()
  await who.versions.sync()
  const original = testOf(who, ID.apply)!
  addTests(who, { ...original, uid: '55555555-5555-4555-8555-555555555555', name: 'Cópia do cupom', copyOf: ID.apply, createdAt: new Date().toISOString() })
  await saveAll(who, 'Cria a cópia')
  remember(who)

  // O número do teste é o aplicativo que dá: o bug é ligado depois de ele abrir uma vez.
  await launch()
  const id = await app.ui.evaluate(async () => ((await (window as any).sentinel.listTests()) as { id: number; name: string }[]).find((item) => item.name === 'Aplica cupom')!.id)
  await app.app.close()
  store((data) =>
    data.addBug(
      {
        evidence: {
          pageUrl: 'http://127.0.0.1:1/loja',
          pageTitle: 'Loja',
          viewport: { width: 1280, height: 720 },
          userAgent: 'teste',
          capturedAt: new Date().toISOString(),
          element: null,
          request: null,
          consoleErrors: [],
          test: { id, name: 'Aplica cupom' } as never,
        },
        images: [],
      },
      { title: 'Cupom não muda o total', description: 'x', severity: 'media' },
    ),
  )
  await launch()
  await app.ui.locator('.sidebar .nav', { hasText: /^\s*Testes(?! manuais)/ }).click()
  await app.ui.locator('.bug-list button[data-row]', { hasText: 'Aplica cupom' }).first().click()
  await app.ui.getByRole('tab', { name: 'Linhagem' }).click()

  const versions = app.ui.getByRole('region', { name: 'Versões deste teste' })
  await versions.getByText('Troca o cupom').waitFor()
  const entry = (message: string) => versions.locator('li', { hasText: message })
  expect(await entry('Troca o cupom').innerText()).toContain('Bia')
  expect(await entry('Troca o cupom').innerText()).toContain('DA-BIA')
  expect(await entry('Base').innerText()).toMatch(/Você|Ana/)
  const from = app.ui.getByRole('region', { name: 'De onde veio' })
  await from.getByText('Cupom muda o total').waitFor()
  const linked = app.ui.getByRole('region', { name: 'Ligados a ele' })
  await linked.getByText('Cupom não muda o total').waitFor()

  // Da cópia se chega à origem.
  await linked.getByRole('button', { name: /Cópia do cupom/ }).click()
  await app.ui.getByRole('tab', { name: 'Linhagem' }).click()
  await from.getByRole('button', { name: /Aplica cupom/ }).click()
  await app.ui.getByRole('tab', { name: 'Linhagem' }).click()

  const commits = Number(git(who.dir, 'rev-list', '--count', 'HEAD'))
  const head = git(who.dir, 'rev-parse', 'HEAD')
  await button('Comparar com Base').click()
  const dialog = app.ui.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Voltar a esta versão' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await versions.getByText('Mudança a salvar').waitFor()
  await expect.poll(() => JSON.stringify(testOf(who, ID.apply)!.steps)).toContain('"value":"A"')
  expect(git(who.dir, 'rev-parse', 'HEAD')).toBe(head)
  expect(Number(git(who.dir, 'rev-list', '--count', 'HEAD'))).toBe(commits)
  expect(git(who.dir, 'status', '--porcelain')).not.toBe('')
  expect(content(who).damaged).toEqual([])
  // A cópia continua como estava.
  expect(JSON.stringify(testOf(who, '55555555-5555-4555-8555-555555555555')!.steps)).toContain('DA-BIA')
})
