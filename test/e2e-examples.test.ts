import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { pdf } from './fixtures'
import { ExampleSystem } from './system'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const system = new ExampleSystem()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const input = (label: string) => ui.getByLabel(label, { exact: true })
const part = (name: 'Testes' | 'Dados') => ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: new RegExp(`^${name}`) }).click()
const listed = () => ui.locator('.bug-list .title').allInnerTexts()
const field = (label: string, id: string) => ({ label, selectors: [`#${id}`] })

beforeAll(async () => {
  await system.start()
  const store = new Store(join(sentinel.dir, 'dados'))
  const open = { action: 'abrir' as const, url: `${system.origin}/login` }
  store.addTest({ feature: 'Conta', name: 'Mostra a página', viewport: null, steps: [open, { action: 'ver-texto', value: 'Senha' }] })
  store.addTest({
    feature: 'Acesso',
    name: 'Perfil entra',
    viewport: null,
    steps: [
      open,
      { action: 'preencher', target: field('E-mail', 'email'), value: 'ana@empresa.com' },
      { action: 'preencher', target: field('Senha', 'senha'), value: 'troque', secret: true },
      { action: 'selecionar', target: field('Perfil', 'perfil'), value: 'Gerente' },
      { action: 'clicar', target: field('Entrar', 'entrar') },
      { action: 'ver-texto', value: 'Bem-vinda, Gerente' },
    ],
  })
  store.saveSettings({ testBrowser: 'chrome', testWindow: false, environments: [{ name: 'Homologação', site: system.origin, api: '' }], environment: 'Homologação' })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('guarda a senha do ambiente sem mostrá-la', async () => {
  await button('Testes').click()
  await part('Dados')
  await ui.getByRole('list', { name: 'Onde o dado vale' }).getByRole('button', { name: /^Homologação/ }).click()
  expect(await ui.getByRole('button', { name: /^Excluir dado / }).count()).toBe(0)
  await button('Criar dado').click()
  await ui.getByLabel('Nome do dado').fill('senha')
  await input('Valor').fill('s3nh4-hml')
  // Pelo nome, o dado já é tratado como senha, sem deixar desmarcar.
  const secret = ui.getByLabel('É senha ou dado pessoal')
  expect([await secret.isChecked(), await secret.isDisabled()]).toEqual([true, true])
  await button('Salvar dado').click()
  const row = ui.getByRole('row').filter({ has: button('Excluir dado senha') })
  await row.getByText('Valor guardado').waitFor()
  expect(await ui.getByRole('button', { name: /^Excluir dado / }).count()).toBe(1)
  await row.scrollIntoViewIfNeeded()
  await sentinel.uiShot('dados-do-ambiente')
  expect(await ui.locator('body').innerText()).not.toContain('s3nh4-hml')
})

it('transforma o teste em esquema e envia os dados de cada linha', async () => {
  await button('Testes').click()
  await part('Testes')
  await sentinel.openItem('Perfil entra')
  await button('Editar passos').click()
  await ui.getByText('também pode usar: <senha>').waitFor()
  await (await sentinel.openStep('preencho "Senha"')).getByLabel('Valor').fill('<senha>')
  await (await sentinel.openStep('"Perfil"')).getByLabel('Valor').fill('<perfil>')
  await sentinel.openStep('Bem-vinda')
  await ui.getByLabel('Texto que aparece').fill('Bem-vinda, <mensagem>')
  await button('Usar exemplos').click()
  // Copiado de uma planilha, com o cabeçalho.
  await sentinel.app.evaluate(({ clipboard }) => clipboard.writeText('perfil\tmensagm\r\nGerente\tGerente\r\n'))
  await input('Nome da coluna 1').focus()
  await ui.keyboard.press('Control+V')
  await button('Nova linha').click()
  await input('perfil, linha 2').fill('Cliente')
  await input('mensagm, linha 2').fill('Outra')
  await button('Salvar teste').click()
  await ui.getByText('Nenhum passo usa a coluna mensagm.').waitFor()
  await input('Nome da coluna 2').fill('mensagem')
  await input('Nome da coluna 2').scrollIntoViewIfNeeded()
  await sentinel.uiShot('editar-exemplos')
  await button('Salvar teste').click()
  await ui.getByText('Esquema do Cenário: Perfil entra').waitFor()
  await button('Executar').click()
  await ui.locator('.steps').getByText('1 de 2 exemplos falharam. Exemplo 2: O texto "Bem-vinda, Outra" não apareceu').waitFor({ timeout: 20_000 })
  expect(system.received).toEqual([
    { email: 'ana@empresa.com', senha: 's3nh4-hml', perfil: 'Gerente' },
    { email: 'ana@empresa.com', senha: 's3nh4-hml', perfil: 'Cliente' },
  ])
  expect((await ui.locator('.steps .examples tbody tr').allInnerTexts()).map((row) => row.trim().split(/\s+/))).toEqual([
    ['Passou', 'Gerente', 'Gerente'],
    ['Falhou', 'Cliente', 'Outra'],
  ])
  await sentinel.uiShot('exemplos-resultado')
  await button('Ver código').click()
  expect(await ui.locator('pre.code').innerText()).toMatch(/exemplo\["perfil"\][\s\S]*for \(|for \([\s\S]*exemplo\["perfil"\]/)
  expect(await ui.locator('pre.code').innerText()).toContain('process.env["senha"]')
  await button('Ver Gherkin').click()
}, 40_000)

it('duplica, busca sem acento e repete só as falhas', async () => {
  await sentinel.more('Duplicar')
  await ui.getByRole('heading', { name: 'Perfil entra (cópia)' }).waitFor()
  expect(await listed()).toEqual(['Perfil entra', 'Perfil entra (cópia)', 'Mostra a página'])
  await ui.getByLabel('Buscar testes').fill('PAGINA')
  await vi.waitFor(async () => expect(await listed()).toEqual(['Mostra a página']))
  await button('Executar 1 teste').click()
  await ui.getByText('O teste passou.').waitFor({ timeout: 15_000 })
  await ui.getByLabel('Buscar testes').fill('nada disso')
  await ui.getByText('Nenhum teste com estes filtros.').waitFor()
  await ui.getByLabel('Buscar testes').fill('')
  system.received = []
  await button('Repetir a falha').click()
  await ui.getByText('1 de 1 falharam: Perfil entra.').waitFor({ timeout: 25_000 })
  expect(system.received).toHaveLength(2)
}, 50_000)

it('mostra na Observabilidade os testes que mais falham e abre o escolhido', async () => {
  await button('Observabilidade').click()
  const rows = ui.locator('.health tbody tr')
  await rows.first().waitFor()
  const cells = (await rows.allInnerTexts()).map((row) => row.split('\t').map((cell) => cell.trim()))
  expect(cells.map(([name, failed, rate, , state]) => [name, failed, rate, state])).toEqual([
    ['Perfil entra', '2 de 2', '100%', 'Com falhas'],
    ['Mostra a página', '0 de 1', '0%', 'Estável'],
  ])
  await ui.locator('.health').scrollIntoViewIfNeeded()
  await sentinel.uiShot('saude')
  await rows.getByRole('button', { name: 'Perfil entra', exact: true }).click()
  await ui.getByRole('heading', { name: 'Perfil entra', exact: true }).waitFor()
})

it('oferece relatar a falha como bug e só salva quando a pessoa confirma', async () => {
  const saved = () => {
    const store = new Store(join(sentinel.dir, 'dados'))
    const bugs = store.bugs()
    const image = bugs[0] && store.image(bugs[0].id, 'falha.png').subarray(1, 4).toString()
    store.close()
    return { bugs, image }
  }
  await button('Relatar bug').click()
  const panel = ui.locator('.report')
  await panel.getByAltText('Tela no momento da falha').waitFor()
  await sentinel.uiShot('relato-da-falha')
  await panel.getByRole('button', { name: 'Descartar relato' }).click()
  expect(saved().bugs).toEqual([])

  await button('Relatar bug').click()
  expect(await panel.getByLabel('Título').inputValue()).toBe('Falha no teste Perfil entra')
  expect(await panel.getByLabel('Descrição').inputValue()).toContain('O texto "Bem-vinda, Outra" não apareceu')
  await panel.getByRole('button', { name: 'Salvar bug' }).click()
  await ui.getByText('Bug 1 salvo.').waitFor()
  const { bugs, image } = saved()
  expect(image).toBe('PNG')
  expect(JSON.stringify(bugs)).not.toContain('s3nh4-hml')
  expect(bugs[0]!.evidence).toMatchObject({
    pageUrl: `${system.origin}/login`,
    test: { name: 'Perfil entra', environment: 'Homologação', example: '2 (perfil: Cliente, mensagem: Outra)' },
  })
  await button('Relatar outro bug').waitFor()
  await sentinel.uiShot('falha-ja-relatada')
  await button('Bug 1').click()
  await ui.getByText('Dados técnicos').click()
  await ui.locator('.bug-detail').getByText('Teste', { exact: true }).waitFor()
  await sentinel.uiShot('bug-da-falha')
})

it('importa um documento do Word e um PDF como especificações', async () => {
  const file = join(sentinel.dir, 'Requisitos.docx')
  const xml = '<w:document><w:body><w:p><w:r><w:t>Só gerente aprova.</w:t></w:r></w:p></w:body></w:document>'
  writeFileSync(file, zipSync({ 'word/document.xml': strToU8(xml) }))
  const other = join(sentinel.dir, 'Limites.pdf')
  writeFileSync(other, pdf('Limite de R$ 10 mil.'))
  await sentinel.app.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths })
  }, [file, other])
  await button('Conhecimento').click()
  await button('Importar arquivos').click()
  await ui.getByRole('button', { name: /^Requisitos\.docx/ }).click()
  expect(await ui.getByLabel('Conteúdo').inputValue()).toBe('Só gerente aprova.')
  await ui.getByRole('button', { name: /^Limites\.pdf/ }).click()
  expect(await ui.getByLabel('Conteúdo').inputValue()).toBe('Limite de R$ 10 mil.')
  expect(sentinel.errors).toEqual([])
})
