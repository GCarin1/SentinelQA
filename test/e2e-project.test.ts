import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { ProjectFolder } from '../src/main/project-files'
import { Store } from '../src/main/store'
import type { ProjectContent } from '../src/shared/project'
import type { Step, TestCase } from '../src/shared/steps'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const password = `zq${randomUUID().slice(0, 8)}`
/** Senhas que o site recebeu. */
const received: string[] = []
const SHOP = `<!doctype html><title>Loja</title><h1>Loja aberta</h1>
<form><label>Senha <input id="senha" type="password"></label><button>Entrar</button></form><p id="saida"></p><script>
document.querySelector('form').onsubmit = async (event) => {
  event.preventDefault()
  const resposta = await fetch('/api/entrar', { method: 'POST', body: senha.value })
  saida.textContent = resposta.ok ? 'Bem-vinda' : 'Senha errada'
}
</script>`

const sentinel = new TestApp('return {}')
/** No Linux do CI não há cofre do sistema, e o aplicativo recusa guardar senha sem cifrar. */
const launch = async () => {
  await sentinel.launch()
  await sentinel.app.evaluate(({ safeStorage }) => safeStorage.setUsePlainTextEncryption(true))
}
let server: Server
let origin = ''
let ui: TestApp['ui']
/** A pasta do projeto, como o aplicativo a guardou. */
let dir = ''

const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const tests = () => api<TestCase[]>('listTests')
const names = async () => (await tests()).map(({ name }) => name).sort()
const find = async (name: string) => (await tests()).find((item) => item.name === name)!
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const field = (name: string) => ui.getByLabel(name, { exact: true })
const dialog = () => ui.getByRole('dialog')
const part = (name: 'Testes' | 'Dados') => ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: new RegExp(`^${name}`) }).click()
const toTests = async () => {
  await button('Testes').click()
  await part('Testes')
}
const rows = () => ui.locator('.bug-list button[data-row]')
const listed = (name: string) => rows().filter({ hasText: name })
/** A marca de um item na lista, escrita ou só dita ao leitor de tela. */
const mark = (text: RegExp) => ui.getByText(text).or(ui.getByLabel(text)).or(ui.getByTitle(text)).first()
const projectBlock = () => ui.getByRole('group', { name: 'Projeto', exact: true })

/** Todos os arquivos da pasta, com o conteúdo. */
function files(root: string, base = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of readdirSync(join(root, base))) {
    const path = base ? `${base}/${name}` : name
    if (path === '.git') continue
    if (statSync(join(root, path)).isDirectory()) Object.assign(out, files(root, path))
    else out[path] = readFileSync(join(root, path), 'utf8')
  }
  return out
}
const read = (path: string) => readFileSync(join(dir, path), 'utf8')
const specOf = (name: string) => Object.entries(files(dir)).find(([path, text]) => path.endsWith('.spec.ts') && text.includes(`test(${JSON.stringify(name)}`))![0]
const jsonOf = (name: string) => Object.entries(files(dir)).find(([path, text]) => path.startsWith('.sentinelqa/testes/') && (JSON.parse(text) as { nome?: string }).nome === name)![0]

/** O que outra pessoa faria: a pasta muda com o conteúdo e o código juntos, como ao receber do repositório. */
const outside = (change: (content: ProjectContent) => ProjectContent) =>
  new ProjectFolder(dir, { secrets: { get: () => '', set: () => {} }, copies: mkdtempSync(join(tmpdir(), 'sentinel-copias-')) }).update(change)
const changeTest = (name: string, change: (test: ProjectContent['tests'][number]) => ProjectContent['tests'][number]) =>
  outside((content) => ({ ...content, tests: content.tests.map((test) => (test.name === name ? change(test) : test)) }))
const withText = (value: string) => (test: ProjectContent['tests'][number]) => ({ ...test, steps: test.steps.map((step): Step => (step.action === 'ver-texto' ? { ...step, value } : step)) })
const textOf = async (name: string) => (await find(name)).steps.flatMap((step) => (step.action === 'ver-texto' ? [step.value] : []))

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      if (request.url === '/api/entrar') {
        received.push(body)
        return void response.writeHead(body === password ? 200 : 401).end()
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(SHOP)
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  const open: Step = { action: 'abrir', url: `${origin}/loja` }
  store.addTest({ feature: 'Loja', name: 'Abre a loja', viewport: null, tags: ['fumaça'], steps: [open, { action: 'ver-texto', value: 'Loja aberta' }] })
  store.addTest({
    feature: 'Loja',
    name: 'Entra na conta',
    viewport: null,
    steps: [
      open,
      { action: 'preencher', target: { label: 'Senha', selectors: ['rotulo=Senha'] }, value: password, secret: true },
      { action: 'clicar', target: { label: 'Entrar', selectors: ['papel=button|Entrar'] } },
      { action: 'ver-texto', value: 'Bem-vinda' },
    ],
  })
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await launch()
  ui = sentinel.ui
}, 60_000)

// Cada caso parte da janela limpa e com o projeto aberto, depois que ele existe.
beforeEach(async () => {
  sentinel.explainFailure()
  if (dir && (await api<{ project: string }>('getSettings')).project !== dir) await api('openProject', dir)
  await ui.reload()
  await ui.getByText('SentinelQA', { exact: true }).waitFor()
  await toTests()
})
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('cria o projeto a partir dos testes atuais, sem a senha na pasta, e fechar devolve os originais', async () => {
  const before = await tests()
  await projectBlock().getByRole('button', { name: /^Criar projeto/ }).click()
  const form = ui.getByRole('form', { name: 'Criar projeto' })
  await form.getByLabel('Nome do projeto').fill('Loja de exemplo')
  await form.getByLabel('Onde guardar').fill(join(sentinel.dir, 'projeto'))
  await form.getByLabel('Endereço do sistema em teste').fill(origin)
  await form.getByRole('checkbox', { name: 'Levar os 2 testes que já estão neste computador' }).check()
  await form.getByRole('button', { name: 'Criar projeto', exact: true }).click()
  await ui.getByText('Projeto criado com 2 testes.').waitFor({ timeout: 15_000 })

  dir = (await api<{ project: string }>('getSettings')).project
  expect(dir.startsWith(join(sentinel.dir, 'projeto'))).toBe(true)
  await projectBlock().getByText('Projeto aberto').waitFor()
  // O marcador acompanha a página mesmo quando o bloco do projeto muda de altura.
  await vi.waitFor(async () =>
    expect(await ui.locator('.sidebar').evaluate((bar) => new DOMMatrix(getComputedStyle(bar.querySelector('.marker')!).transform).f - bar.querySelector<HTMLElement>('.nav[aria-current=page]')!.offsetTop)).toBe(0),
  )
  const all = files(dir)
  expect(Object.keys(all).filter((path) => path.startsWith('.sentinelqa/testes/'))).toHaveLength(2)
  expect(Object.keys(all).filter((path) => path.endsWith('.spec.ts'))).toHaveLength(2)
  expect(Object.entries(all).filter(([, text]) => text.includes(password)).map(([path]) => path)).toEqual([])
  expect(await names()).toEqual(['Abre a loja', 'Entra na conta'])
  expect((await find('Abre a loja')).tags).toEqual(['fumaça'])

  // A senha continua valendo neste computador.
  received.length = 0
  expect((await api<TestCase>('runTest', (await find('Entra na conta')).id)).lastRun).toMatchObject({ ok: true })
  expect(received).toEqual([password])

  await projectBlock().getByRole('button', { name: /Loja de exemplo/ }).click()
  await ui.getByRole('button', { name: 'Fechar projeto' }).or(ui.getByRole('menuitem', { name: 'Fechar projeto' })).click()
  await vi.waitFor(async () => expect((await api<{ project: string }>('getSettings')).project).toBe(''))
  expect(await tests()).toEqual(before)
}, 60_000)

it('reabre o aplicativo no mesmo projeto, com o último resultado', async () => {
  await sentinel.openItem('Abre a loja')
  await button('Executar').click()
  await ui.locator('.detail-head').getByText('Passou', { exact: true }).waitFor({ timeout: 20_000 })
  const before = (await find('Abre a loja')).lastRun

  await sentinel.app.close()
  await launch()
  ui = sentinel.ui
  await projectBlock().getByRole('button', { name: /Loja de exemplo/ }).waitFor()
  expect((await api<{ project: string }>('getSettings')).project).toBe(dir)
  await toTests()
  expect(await names()).toEqual(['Abre a loja', 'Entra na conta'])
  expect((await find('Abre a loja')).lastRun).toEqual(before)
  await sentinel.openItem('Abre a loja')
  await ui.locator('.detail-head').getByText('Passou', { exact: true }).waitFor()
}, 60_000)

it('mostra sozinha a mudança feita na pasta', async () => {
  await listed('Abre a loja').waitFor()
  const added = randomUUID()
  outside((content) => ({
    ...content,
    tests: [...content.tests, { ...content.tests.find(({ name }) => name === 'Abre a loja')!, uid: added, name: 'Veio de fora', createdAt: new Date().toISOString() }],
  }))
  await listed('Veio de fora').waitFor({ timeout: 10_000 })
  changeTest('Veio de fora', (test) => ({ ...test, name: 'Renomeado por fora' }))
  await listed('Renomeado por fora').waitFor({ timeout: 10_000 })
  expect(await listed('Veio de fora').count()).toBe(0)
  outside((content) => ({ ...content, tests: content.tests.filter(({ uid }) => uid !== added) }))
  await vi.waitFor(async () => expect(await listed('Renomeado por fora').count()).toBe(0), 10_000)
  expect(await rows().count()).toBe(2)
}, 40_000)

it('marca o código alterado à mão e só o troca depois da escolha', async () => {
  const spec = specOf('Abre a loja')
  const generated = read(spec)
  appendFileSync(join(dir, spec), '// ajuste feito à mão\n')
  const mine = read(spec)
  await mark(/código alterado, nº \d+/).waitFor({ timeout: 10_000 })
  await sentinel.openItem('Abre a loja')
  const title = ui.getByText('O código deste teste foi alterado fora do SentinelQA')
  await title.waitFor()
  await ui.getByText(spec).first().waitFor()
  expect(await button('Editar passos').isDisabled()).toBe(true)
  await button('Executar os passos').waitFor()
  await expect(api('renameTest', (await find('Abre a loja')).id, 'Loja', 'Outro nome')).rejects.toThrow()

  // Desistir de gerar de novo não toca no arquivo.
  await button('Gerar de novo').click()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await dialog().waitFor({ state: 'hidden' })
  expect(read(spec)).toBe(mine)

  await button('Manter o código').click()
  await ui.getByText('Código mantido', { exact: true }).first().waitFor()
  const kept = ui.getByRole('region', { name: 'Código mantido' })
  await kept.getByText(`npx playwright test ${spec}`).waitFor()
  await mark(/código mantido, nº \d+/).waitFor()
  expect(await title.count()).toBe(0)
  expect(read(spec)).toBe(mine)

  await kept.getByRole('button', { name: 'Voltar aos passos' }).click()
  await dialog().getByRole('button', { name: 'Gerar de novo' }).click()
  await vi.waitFor(() => expect(read(spec)).toBe(generated), 10_000)
  await vi.waitFor(async () => expect(await button('Editar passos').isEnabled()).toBe(true))
  expect(await kept.count()).toBe(0)
  const copies = join(sentinel.dir, 'dados', 'codigo-substituido')
  expect(existsSync(copies)).toBe(true)
  expect(Object.values(files(copies))).toContain(mine)
}, 60_000)

it('diz qual arquivo está danificado, mostra os outros e se recupera quando ele é corrigido', async () => {
  const file = jsonOf('Abre a loja')
  const text = read(file)
  writeFileSync(join(dir, file), '{ "name": ')
  await ui.getByText('1 arquivo não pôde ser lido').first().waitFor({ timeout: 10_000 })
  await ui.getByText(file).first().waitFor()
  await button(`Mostrar na pasta: ${file}`).waitFor()
  await projectBlock().getByText('1 arquivo com problema').waitFor()
  await listed('Entra na conta').waitFor()
  expect(await listed('Abre a loja').count()).toBe(0)
  expect(read(file)).toBe('{ "name": ')

  writeFileSync(join(dir, file), text)
  await listed('Abre a loja').waitFor({ timeout: 10_000 })
  await vi.waitFor(async () => expect(await ui.getByText('1 arquivo não pôde ser lido').count()).toBe(0))
  await projectBlock().getByText('Projeto aberto').waitFor()
}, 40_000)

it('não perde a edição aberta quando o teste muda por fora, e guarda a outra versão', async () => {
  await sentinel.openItem('Abre a loja')
  await button('Editar passos').click()
  await sentinel.openStep('vejo o texto')
  await field('Texto que aparece').fill('Loja')

  changeTest('Abre a loja', withText('aberta'))
  const warning = ui.getByRole('status').filter({ hasText: 'Este teste mudou enquanto você editava' })
  await warning.waitFor({ timeout: 10_000 })
  expect(await field('Texto que aparece').inputValue()).toBe('Loja')
  expect(await button('Salvar teste').isDisabled()).toBe(true)
  expect(await textOf('Abre a loja')).toEqual(['aberta'])

  await button('Comparar e escolher').click()
  const choice = dialog().filter({ hasText: 'Qual versão de "Abre a loja" fica?' })
  await choice.getByRole('radio', { name: /A sua edição/ }).check()
  expect(await choice.getByRole('checkbox', { name: /Guardar a outra como um teste novo/ }).isChecked()).toBe(true)
  await choice.getByRole('button', { name: 'Ficar com a minha' }).click()
  await choice.waitFor({ state: 'hidden' })
  expect(await field('Texto que aparece').inputValue()).toBe('Loja')
  await button('Salvar teste').click()

  await vi.waitFor(async () => {
    expect(await textOf('Abre a loja')).toEqual(['Loja'])
    expect(await textOf('Abre a loja, outra versão')).toEqual(['aberta'])
  }, 10_000)
  expect(read(jsonOf('Abre a loja, outra versão'))).toContain('aberta')
}, 40_000)

it('o teste apagado durante a edição pode continuar como teste novo', async () => {
  await sentinel.openItem('Abre a loja, outra versão')
  await button('Editar passos').click()
  await sentinel.openStep('vejo o texto')
  await field('Texto que aparece').fill('Loja')
  outside((content) => ({ ...content, tests: content.tests.filter(({ name }) => name !== 'Abre a loja, outra versão') }))
  await ui.getByText('Este teste foi apagado enquanto você editava').waitFor({ timeout: 10_000 })
  expect(await field('Texto que aparece').inputValue()).toBe('Loja')
  await button('Continuar como teste novo').click()
  await button('Salvar teste').click()
  await vi.waitFor(async () => expect(await textOf('Abre a loja, outra versão')).toEqual(['Loja']), 10_000)
}, 40_000)

it('a aba Dados grava ambientes e dados na pasta, sem o valor secreto', async () => {
  await part('Dados')
  const places = ui.getByRole('list', { name: 'Onde o dado vale' })
  await places.getByRole('button', { name: /^Qualquer ambiente/ }).waitFor()
  await button('Criar ambiente').click()
  await field('Nome do ambiente').fill('Homologação')
  await field('Endereço do site').fill('http://127.0.0.1:4999')
  await button('Salvar ambiente').click()
  await places.getByRole('button', { name: /^Homologação/ }).waitFor()
  await vi.waitFor(() => expect(read('data/ambientes.json')).toContain('http://127.0.0.1:4999'))
  await button('Editar ambiente').waitFor()

  const row = (name: string) => ui.getByRole('row').filter({ has: button(`Excluir dado ${name}`) })
  const secretBox = () => ui.getByLabel('É senha ou dado pessoal')
  const create = async (name: string, value: string) => {
    await button('Criar dado').click()
    await field('Nome do dado').fill(name)
    await field('Valor').fill(value)
  }
  await create('PERFIL', 'gerente')
  expect(await secretBox().isChecked()).toBe(false)
  await button('Salvar dado').click()
  await row('PERFIL').getByText('gerente').waitFor()

  const key = `zq${randomUUID().slice(0, 8)}`
  await create('SENHA_DO_GERENTE', key)
  expect([await secretBox().isChecked(), await secretBox().isDisabled()]).toEqual([true, true])
  await button('Salvar dado').click()
  await row('SENHA_DO_GERENTE').getByText('Valor guardado').waitFor()

  const cpf = '529.982.247-25'
  await create('CLIENTE', cpf)
  expect([await secretBox().isChecked(), await secretBox().isDisabled()]).toEqual([true, true])
  await button('Salvar dado').click()
  await row('CLIENTE').getByText('Valor guardado').waitFor()

  await button('Editar SENHA_DO_GERENTE').waitFor()
  const body = await ui.locator('body').innerText()
  for (const value of [key, cpf]) {
    expect(body).not.toContain(value)
    expect(Object.entries(files(dir)).filter(([, text]) => text.includes(value)).map(([path]) => path)).toEqual([])
  }
  expect(Object.values(files(dir)).join('\n')).toContain('gerente')
  expect(read('.env.example')).toContain('QA_SENHA_DO_GERENTE=')

  await button('Excluir dado PERFIL').click()
  // A exclusão pode perguntar antes.
  if (await dialog().count()) await dialog().getByRole('button', { name: /^Excluir/ }).click()
  await vi.waitFor(async () => expect(await row('PERFIL').count()).toBe(0))
  await vi.waitFor(() => expect(read('data/ambientes.json')).not.toContain('PERFIL'))

  // Um dado secreto criado em outro computador chega sem valor.
  outside((content) => ({ ...content, data: [...content.data, { name: 'TOKEN_NOVO', value: '', secret: true }] }))
  await places.getByRole('button', { name: /^Qualquer ambiente/ }).click()
  const own = `zq${randomUUID().slice(0, 8)}`
  await field('Senha de TOKEN_NOVO').fill(own)
  await ui.getByRole('row').filter({ has: field('Senha de TOKEN_NOVO') }).getByRole('button', { name: 'Guardar', exact: true }).click()
  await row('TOKEN_NOVO').getByText('Valor guardado').waitFor()
  expect(Object.values(files(dir)).join('\n')).not.toContain(own)

  await places.getByRole('button', { name: /^Homologação/ }).click()
  await button('Excluir ambiente Homologação').click()
  await dialog().getByRole('button', { name: 'Excluir ambiente', exact: true }).click()
  await vi.waitFor(() => expect(read('data/ambientes.json')).not.toContain('Homologação'))
  expect(sentinel.errors).toEqual([])
}, 60_000)
