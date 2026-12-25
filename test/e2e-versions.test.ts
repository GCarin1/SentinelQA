import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { delimiter, join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { addTests, changeTest, clone, bare, content, fill, git, ID, open, saveAll, see, snapshot, starter, test, testOf, type Person } from './git-people'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'
vi.setConfig({ testTimeout: 60_000 })

/** A resposta de /lento fica presa até o teste soltar. */
const held: ServerResponse[] = []
const server = createServer((request, response) => {
  if (request.url === '/lento') return void held.push(response)
  response.setHeader('content-type', 'text/html; charset=utf-8')
  response.end('<!doctype html><title>Loja</title><p>ok</p>')
})
let origin = ''
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
})

let app: TestApp
beforeEach(() => {
  app = new TestApp('return {}')
  app.explainFailure()
})
afterEach(async () => {
  await app.app?.close()
}, 20_000)

/** Abre o aplicativo com o projeto já preparado pelas classes do main. */
function remember(who: Person): void {
  who.store.close()
  const store = new Store(join(app.dir, 'dados'))
  store.saveSettings({ projects: [{ name: 'Loja', dir: who.dir }] } as never)
  store.close()
}
async function launch(who: Person): Promise<void> {
  remember(who)
  await app.launch()
  await chooseProject()
}
async function chooseProject(): Promise<void> {
  await app.ui.locator('.project .where').first().click()
  await app.ui.locator('.project').getByRole('button', { name: 'Loja' }).last().click()
  await app.ui.locator('.project').getByRole('button', { name: /^Versões/ }).waitFor()
}
const button = (name: string | RegExp) => app.ui.getByRole('button', { name, exact: typeof name === 'string' })
const dialog = () => app.ui.getByRole('dialog')
const toVersions = () => app.ui.locator('.project').getByRole('button', { name: /^Versões/ }).click()
const toTests = () => app.ui.locator('.sidebar .nav', { hasText: /^\s*Testes(?! manuais)/ }).click()
const rows = () => app.ui.locator('.bug-list button[data-row]')
const listed = async (...names: string[]) => {
  await toTests()
  await expect.poll(() => rows().count()).toBe(names.length)
  for (const name of names) await rows().filter({ hasText: name }).first().waitFor()
}
const picker = (branch: string) => button(`Branch ${branch}. Trocar`)
const pick = async (from: string, to: string) => {
  await picker(from).click()
  await app.ui.locator('.branch-menu:popover-open').getByRole('button', { name: new RegExp(`^${to}`) }).click()
}
const current = (who: Person) => git(who.dir, 'rev-parse', '--abbrev-ref', 'HEAD')
const commits = (who: Person) => Number(git(who.dir, 'rev-list', '--count', 'HEAD'))

/** Anda com Tab até o elemento com este texto ou nome receber o foco. */
async function tabTo(name: string | RegExp): Promise<void> {
  for (let step = 0; step < 80; step++) {
    await app.ui.keyboard.press('Tab')
    const label = await app.ui.evaluate(() => {
      const element = document.activeElement as HTMLElement
      return (element.getAttribute('aria-label') || element.closest('label')?.innerText || element.innerText || '').trim()
    })
    if (typeof name === 'string' ? label === name : name.test(label)) return
  }
  throw new Error(`O foco não chegou em ${name}.`)
}

/** Duas branches: "lado" tem um teste a mais. */
async function twoBranches(): Promise<Person> {
  const who = await starter()
  await who.versions.createBranch('lado')
  addTests(who, test('44444444-4444-4444-8444-444444444444', 'Só no lado', [open, see('x')]))
  await saveAll(who, 'Teste do lado')
  await who.versions.switchTo('main', false)
  return who
}

it('trocar de branch troca os testes na tela, e o que não foi salvo é protegido', async () => {
  const who = await twoBranches()
  await launch(who)
  await listed('Aplica cupom', 'Vê o total')

  // Só pelo teclado.
  await toVersions()
  await picker('main').focus()
  await app.ui.keyboard.press('Enter')
  await tabTo(/^lado/)
  await app.ui.keyboard.press('Enter')
  await picker('lado').waitFor()
  expect(current(who)).toBe('lado')
  await listed('Aplica cupom', 'Vê o total', 'Só no lado')

  await toVersions()
  await pick('lado', 'main')
  await picker('main').waitFor()
  await listed('Aplica cupom', 'Vê o total')

  // Uma mudança por salvar, feita por fora com o aplicativo aberto.
  writeFileSync(join(who.dir, 'nota.txt'), 'por salvar\n')
  await toVersions()
  await button('Conferir agora').or(button('Publicar a branch')).or(button('Ligar a um repositório')).first().waitFor()
  await picker('main').click()
  await app.ui.keyboard.press('Escape')
  await app.app.evaluate(({ BrowserWindow }) => void BrowserWindow.getAllWindows()[0]!.emit('focus'))
  await app.ui.getByText('1 mudança a salvar').waitFor()

  const before = snapshot(who.dir)
  await pick('main', 'lado')
  await dialog().getByRole('heading', { name: 'Trocar para lado' }).waitFor()
  await tabTo('Cancelar')
  await app.ui.keyboard.press('Enter')
  await dialog().waitFor({ state: 'hidden' })
  expect(snapshot(who.dir)).toEqual(before)

  await pick('main', 'lado')
  await dialog().getByRole('button', { name: 'Levar as mudanças' }).click()
  await picker('lado').waitFor()
  expect(current(who)).toBe('lado')
  expect(git(who.dir, 'status', '--porcelain')).toBe('?? nota.txt')
  await app.ui.getByText('1 mudança a salvar').waitFor()

  const count = commits(who)
  await pick('lado', 'main')
  await dialog().getByLabel('O que mudou').fill('Guarda a nota')
  await dialog().getByRole('button', { name: 'Salvar versão e trocar' }).click()
  await picker('main').waitFor()
  await app.ui.getByText('Nada a salvar').first().waitFor()
  expect(current(who)).toBe('main')
  expect(git(who.dir, 'status', '--porcelain')).toBe('')
  expect(git(who.dir, 'log', '-1', '--format=%s', 'lado')).toBe('Guarda a nota')
  expect(Number(git(who.dir, 'rev-list', '--count', 'lado'))).toBe(count + 1)
  expect(existsSync(join(who.dir, 'nota.txt'))).toBe(false)
  await listed('Aplica cupom', 'Vê o total')
})

/** Os dois mudaram os dois testes, e a Bia já enviou. */
async function conflicting(): Promise<Person> {
  const ana = await starter()
  await ana.versions.publish(bare())
  const bia = await clone(git(ana.dir, 'remote', 'get-url', 'origin'))
  for (const [who, mark] of [[bia, 'BIA'], [ana, 'ANA']] as const) {
    changeTest(who, ID.apply, (item) => ({ ...item, steps: [open, fill(`CUPOM-${mark}`), see('ok')] }))
    changeTest(who, ID.total, (item) => ({ ...item, steps: [open, see(`TOTAL-${mark}`)] }))
    await saveAll(who, `Da ${mark}`)
    if (who === bia) await bia.versions.sync()
  }
  await ana.versions.check(true)
  return ana
}

it('um conflito é resolvido pela tela, com "as duas" em um item e a recebida no outro', async () => {
  const who = await conflicting()
  await launch(who)
  await toVersions()
  await button('Receber 1 e enviar 1').click()
  const join_ = app.ui.getByRole('region', { name: 'Juntar versões' })
  await join_.waitFor()
  const conclude = button('Concluir')
  expect(await conclude.isDisabled()).toBe(true)

  // A primeira escolha só pelo teclado.
  const first = await join_.locator('.join-choice h2').innerText()
  const second = first === 'Aplica cupom' ? 'Vê o total' : 'Aplica cupom'
  await join_.getByRole('radio', { name: /Ficar com a minha/ }).focus()
  await app.ui.keyboard.press('ArrowDown')
  await app.ui.keyboard.press('ArrowDown')
  await expect.poll(() => join_.getByRole('radio', { name: /Ficar com as duas/ }).isChecked()).toBe(true)
  expect(await conclude.isDisabled()).toBe(true)
  await join_.locator('.change-list button', { hasText: second }).focus()
  await app.ui.keyboard.press('Enter')
  await join_.locator('.join-choice h2', { hasText: second }).waitFor()
  await join_.getByRole('radio', { name: /Ficar com a de Bia/ }).focus()
  await app.ui.keyboard.press('Space')
  await expect.poll(() => conclude.isEnabled()).toBe(true)
  await conclude.focus()
  await app.ui.keyboard.press('Enter')
  await join_.waitFor({ state: 'hidden' })

  const all = content(who).content.tests
  expect(all).toHaveLength(3)
  const [both, theirs] = first === 'Aplica cupom' ? [ID.apply, ID.total] : [ID.total, ID.apply]
  const mark = (id: string) => (id === ID.apply ? 'CUPOM' : 'TOTAL')
  expect(JSON.stringify(testOf(who, both)!.steps)).toContain(`${mark(both)}-BIA`)
  expect(JSON.stringify(testOf(who, theirs)!.steps)).toContain(`${mark(theirs)}-BIA`)
  const copy = all.find((item) => ![ID.apply, ID.total].includes(item.uid))!
  expect(copy.name).toBe(`${first}, minha versão`)
  expect(JSON.stringify(copy.steps)).toContain(`${mark(both)}-ANA`)
  expect(git(who.dir, 'status', '--porcelain')).toBe('')
  await listed('Aplica cupom', 'Vê o total', `${first}, minha versão`)
})

it('desistir de um conflito devolve tudo como estava', async () => {
  const who = await conflicting()
  const before = snapshot(who.dir)
  await launch(who)
  await toVersions()
  await button('Receber 1 e enviar 1').click()
  await app.ui.getByRole('radio', { name: /Ficar com a de Bia/ }).check()
  await button('Desistir e voltar como estava').click()
  await button('Receber 1 e enviar 1').waitFor()
  expect(snapshot(who.dir)).toEqual(before)
  await listed('Aplica cupom', 'Vê o total')
})

it('com um teste em execução a troca é recusada com o motivo, e depois funciona', async () => {
  const who = await twoBranches()
  changeTest(who, ID.total, (item) => ({ ...item, steps: [{ action: 'abrir', url: `${origin}/lento` }, see('pronto')] }))
  await saveAll(who, 'Lento')
  await launch(who)
  await toTests()
  await app.openItem('Vê o total')
  await button(/^Executar( os passos)?$/).first().click()
  await vi.waitFor(() => expect(held.length).toBeGreaterThan(0), 20_000)
  await toVersions()
  await pick('main', 'lado')
  await app.ui.getByText(/Espere o teste/).first().waitFor()
  expect(current(who)).toBe('main')
  await picker('main').waitFor()

  const response = held.shift()!
  response.setHeader('content-type', 'text/html; charset=utf-8')
  response.end('<!doctype html><title>Loja</title><p>pronto</p>')
  await toTests()
  await vi.waitFor(async () => {
    const tests: { name: string; lastRun: unknown }[] = await app.ui.evaluate(() => (window as any).sentinel.listTests())
    expect(tests.find((item) => item.name === 'Vê o total')!.lastRun).toBeTruthy()
  }, 20_000)
  await toVersions()
  await expect
    .poll(
      async () => {
        if (current(who) !== 'lado' && (await picker('main').isEnabled())) await pick('main', 'lado')
        return current(who)
      },
      { timeout: 15_000, interval: 500 },
    )
    .toBe('lado')
})

it('sem Git, a tela oferece a instalação, cancelar não instala e os testes continuam', async () => {
  const who = await starter()
  remember(who)
  // Uma pasta com os mesmos comandos, menos o Git.
  const bin = join(app.dir, 'sem-git')
  mkdirSync(bin)
  const path = process.env['PATH']!
  for (const dir of path.split(delimiter).filter(existsSync))
    for (const name of readdirSync(dir))
      if (!/^(git|winget)/.test(name) && !existsSync(join(bin, name)))
        try {
          symlinkSync(join(dir, name), join(bin, name))
        } catch {
          // Um atalho quebrado com o mesmo nome já está lá.
        }
  process.env['PATH'] = bin
  try {
    expect(() => execFileSync('git', ['--version'], { stdio: 'ignore' })).toThrow()
    await app.launch()
  } finally {
    process.env['PATH'] = path
  }
  await chooseProject()
  await toVersions()
  await app.ui.getByText('Falta instalar o Git').first().waitFor()
  await button('Instalar o Git').click()
  await dialog().getByText('Instalar o Git neste computador?').waitFor()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await dialog().waitFor({ state: 'hidden' })
  await button('Já instalei').click()
  await app.ui.getByText('Falta instalar o Git').first().waitFor()

  await listed('Aplica cupom', 'Vê o total')
  await app.menu('Criar teste', 'Montar passos')
  const builder = app.ui.getByRole('form', { name: 'Construtor de teste' })
  await builder.waitFor()
  const field = (name: string) => app.ui.getByRole('textbox', { name, exact: true }).or(app.ui.getByRole('combobox', { name, exact: true }))
  await field('Cenário').fill('Criado sem Git')
  await field('Funcionalidade').fill('Carrinho')
  const opened = () => app.ui.getByRole('list', { name: 'Passos' }).locator(':scope > li').filter({ has: app.ui.locator('button[aria-expanded="true"]') })
  await app.addStep('Mais', 'Abrir outro endereço')
  await opened().getByRole('textbox').fill(`${origin}/loja`)
  await app.addStep('Conferência', 'Um texto aparece')
  await opened().getByRole('textbox').fill('ok')
  await button('Salvar e executar').click()
  await vi.waitFor(async () => {
    const tests: { name: string; lastRun: { ok: boolean } | null }[] = await app.ui.evaluate(() => (window as any).sentinel.listTests())
    expect(tests.find((item) => item.name === 'Criado sem Git')?.lastRun).toMatchObject({ ok: true })
  }, 25_000)
  expect(git(who.dir, 'log', '--oneline').split('\n')).toHaveLength(1)
})
