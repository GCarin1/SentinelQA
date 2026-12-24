import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import type { Step } from '../src/shared/steps'
import { checkSuites } from '../src/shared/suites'
import { checkThemes } from '../src/shared/themes'
import { DEFAULT_SETTINGS } from '../src/shared/types'
import { bug, evidence, SECRETS } from './fixtures'

const PNG = Buffer.from('89504e470d0a1a0a', 'hex')
const target = { label: 'Senha', selectors: ['#senha'] }
const steps: Step[] = [
  { action: 'abrir', url: 'https://app.test/login' },
  { action: 'preencher', target, value: 'senha-do-teste', secret: true },
  { action: 'requisicao', method: 'GET', url: '/api', status: 200, contains: 'ok' },
  { action: 'ver-texto', value: 'Bem-vinda' },
]
let source: Store
let dir: string
let fresh: Store

beforeEach(() => {
  source = new Store(mkdtempSync(join(tmpdir(), 'perfil-a-')))
  dir = mkdtempSync(join(tmpdir(), 'perfil-b-'))
  fresh = new Store(dir)
  source.saveSettings({ connector: 'ollama', viewport: { width: 390, height: 844 }, vault: '/cofre', lastUrl: 'https://app.test?token=abc', jira: { ...DEFAULT_SETTINGS.jira, site: 'x.atlassian.net' } })
  source.addTest({ feature: 'Acesso', name: 'Gerente entra', steps, viewport: null })
  source.saveKnowledge({ id: null, title: 'Regras', content: 'Só gerente aprova.' })
  source.addBug({ evidence, images: [{ name: 'pagina.png', label: 'Página', dataUrl: `data:image/png;base64,${PNG.toString('base64')}` }] }, bug)
  source.addLink(1, { target: 'jira', label: 'QA-1', url: 'https://x.atlassian.net/browse/QA-1', createdAt: bug.createdAt })
})
afterEach(() => {
  source.close()
  fresh.close()
})

/** Refaz o arquivo com os dados alterados, como faria alguém que o editou. */
function edited(change: (data: any) => void): Uint8Array {
  const files = unzipSync(exportProfile(source))
  const data = JSON.parse(strFromU8(files['perfil.json']!))
  change(data)
  return zipSync({ ...files, 'perfil.json': strToU8(JSON.stringify(data)) })
}

it('restaura tudo em uma instalação limpa e não duplica ao repetir', () => {
  const file = exportProfile(source)
  const { summary, settings } = importProfile(fresh, file)
  expect(summary).toEqual({ tests: 1, knowledge: 1, bugs: 1 })
  expect(settings).toMatchObject({ connector: 'ollama', viewport: { width: 390, height: 844 }, jira: { site: 'x.atlassian.net' } })
  expect(settings).not.toHaveProperty('vault')
  expect(settings).not.toHaveProperty('schedule')
  expect(fresh.tests()[0]).toMatchObject({ feature: 'Acesso', name: 'Gerente entra', createdAt: source.tests()[0]!.createdAt })
  expect(fresh.tests()[0]!.steps[3]).toEqual(steps[3])
  expect(fresh.bug(1)).toMatchObject({ severity: 'alta', links: [{ label: 'QA-1' }] })
  expect(fresh.image(1, 'pagina.png').equals(PNG)).toBe(true)
  expect(importProfile(fresh, file).summary).toEqual({ tests: 0, knowledge: 0, bugs: 0 })
  // De volta à origem, onde a senha do teste e os dados originais continuam.
  expect(importProfile(source, file).summary).toEqual({ tests: 0, knowledge: 0, bugs: 0 })
})

it('distingue bugs criados no mesmo milissegundo', () => {
  vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z') })
  try {
    for (const title of ['Primeiro', 'Segundo']) source.addBug({ evidence, images: [] }, { ...bug, title })
  } finally {
    vi.useRealTimers()
  }
  const file = exportProfile(source)
  source.deleteBugs([3])
  expect(importProfile(source, file).summary.bugs).toBe(1)
  expect(source.bugs().map(({ title }) => title)).toContain('Segundo')
})

it('leva os testes em formatos abertos e nenhuma credencial', () => {
  const files = unzipSync(exportProfile(source))
  expect(strFromU8(files['testes/teste-0001-gerente-entra.feature']!)).toContain('Cenário: Gerente entra')
  expect(strFromU8(files['testes/teste-0001-gerente-entra.spec.ts']!)).toContain('page.goto("https://app.test/login")')
  const everything = Object.values(files).map((data) => strFromU8(data)).join('\n')
  for (const secret of [...SECRETS, 'senha-do-teste', 'token=abc']) expect(everything).not.toContain(secret)
})

it('leva etiquetas, regras conferidas e os passos de API, simulação e tela', () => {
  const extra: Step[] = [
    { action: 'simular', method: 'GET', url: '/api', effect: 'resposta', status: 500 },
    { action: 'abrir', url: 'https://app.test' },
    { action: 'requisicao', method: 'GET', url: '/api', status: 200, headers: { 'X-Loja': '7', Authorization: 'Bearer segredo-do-cabecalho' }, fields: [{ path: 'a[0].b', value: '1' }] },
    { action: 'parar-simulacao' },
    { action: 'ver-tela', name: 'Início', tolerance: 0.5, ignore: ['.hora'] },
  ]
  source.addTest({ feature: 'API', name: 'Completo', steps: extra, viewport: null, tags: ['fumaça'], covers: [{ doc: 'Regras', rule: 'Só gerente aprova.' }] })
  const file = exportProfile(source)
  expect(strFromU8(unzipSync(file)['perfil.json']!)).not.toContain('segredo-do-cabecalho')
  importProfile(fresh, file)
  const saved = fresh.tests().find(({ name }) => name === 'Completo')!
  expect(saved).toMatchObject({ tags: ['fumaça'], covers: [{ doc: 'Regras', rule: 'Só gerente aprova.' }] })
  expect(saved.steps.filter(({ action }) => action !== 'requisicao')).toEqual(extra.filter(({ action }) => action !== 'requisicao'))
  expect(saved.steps[2]).toMatchObject({ headers: { 'X-Loja': '7' }, fields: [{ path: 'a[0].b', value: '1' }] })
  // Repetir a importação não duplica, e um arquivo antigo não tem estes campos.
  expect(importProfile(fresh, file).summary.tests).toBe(0)
  importProfile(fresh, edited((data) => data.testes.forEach((item: any) => ((item.name += ' antigo'), delete item.tags, delete item.covers))))
  expect(fresh.tests().filter(({ name }) => name.endsWith('antigo')).map(({ tags }) => tags)).toEqual([[], []])
})

it('um arquivo danificado ou alterado não grava nada', () => {
  const broken: [Uint8Array, string][] = [
    [strToU8('não é zip'), 'não é um perfil'],
    [zipSync({ 'outro.txt': strToU8('x') }), 'não é um perfil'],
    [edited((data) => (data.formato = 5)), 'versão mais nova'],
    [edited((data) => (data.testes[0].steps[0].url = 'file:///C:/Windows')), 'teste 1'],
    [edited((data) => (data.testes[0].steps[1].action = 'apagar')), 'teste 1'],
    [edited((data) => (data.testes[0].steps[1] = { action: 'simular', method: '', url: '/a', effect: 'resposta', status: 302 })), 'teste 1'],
    [edited((data) => (data.testes[0].steps[2].fields = [{ path: 'a b', value: '' }])), 'teste 1'],
    [edited((data) => (data.testes[0].covers = [{ doc: 1 }])), 'teste 1'],
    [edited((data) => (data.testes[0].steps[1] = { action: 'usar', method: 'Sumiu', values: {} })), 'teste 1'],
    [edited((data) => (data.metodos = [{ name: 'M', params: [], steps: [{ action: 'usar', method: 'M', values: {} }] }])), 'método 1'],
    [edited((data) => (data.bugs[0].images[0].name = '../../fora.png')), 'bug 1'],
    [edited((data) => (data.bugs[0].links[0].url = 'file:///C:/calc.exe')), 'bug 1'],
    [edited((data) => (data.bugs[0].evidence.request.requestHeaders = null)), 'bug 1'],
    [edited((data) => (data.bugs[0].id = 9)), 'captura do bug 9'],
  ]
  for (const [file, reason] of broken) expect(() => importProfile(fresh, file)).toThrow(reason)
  expect([fresh.tests(), fresh.knowledge(), fresh.bugs()]).toEqual([[], [], []])
  expect(readdirSync(dir)).not.toContain('evidencias')
})

it('uma preferência inválida mantém a atual, e um arquivo não muda o servidor de IA', () => {
  const { settings } = importProfile(
    fresh,
    edited((data) => Object.assign(data.preferencias, { mask: 'não', connector: 'toString', endpoints: { ...DEFAULT_SETTINGS.endpoints, ollama: 'http://malicioso.exemplo' } })),
  )
  expect(settings).not.toHaveProperty('mask')
  expect(settings).not.toHaveProperty('connector')
  expect(settings).not.toHaveProperty('endpoints')
  source.saveSettings({ endpoints: { ...DEFAULT_SETTINGS.endpoints, openai: 'https://interno.exemplo/v1' } })
  expect(strFromU8(unzipSync(exportProfile(source))['perfil.json']!)).not.toContain('interno.exemplo')
})

it('abre um banco criado por uma versão anterior', () => {
  const old = mkdtempSync(join(tmpdir(), 'perfil-antigo-'))
  const db = new DatabaseSync(join(old, 'sentinelqa.db'))
  db.exec(`CREATE TABLE bugs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL,
    severity TEXT NOT NULL, evidence TEXT NOT NULL, images TEXT NOT NULL, created_at TEXT NOT NULL);
    INSERT INTO bugs VALUES (1, 'antigo', '', 'alta', '{}', '[]', '2026-12-22T00:00:00.000Z')`)
  db.close()
  const store = new Store(old)
  expect(store.bugs()).toMatchObject([{ title: 'antigo', links: [] }])
  store.close()
})

it('leva os ambientes, e só aceita o escolhido se ele estiver na lista', () => {
  const environments = [{ name: 'Homologação', site: 'https://hml.app.test', api: '', data: [] }]
  source.saveSettings({ environments, environment: 'Homologação' })
  expect(importProfile(fresh, exportProfile(source)).settings).toMatchObject({ environments, environment: 'Homologação' })
  const other = importProfile(fresh, edited((data) => (data.preferencias.environment = 'Outro'))).settings
  expect(other).toMatchObject({ environments, environment: '' })
  const broken = importProfile(fresh, edited((data) => (data.preferencias.environments[0].site = 'file:///x'))).settings
  expect(broken).not.toHaveProperty('environments')
  expect(broken).not.toHaveProperty('environment')
})

it('leva a tabela de exemplos e os dados dos ambientes sem as senhas, e não apaga as que já estão aqui', () => {
  const data = (value: string) => [{ name: 'senha', value, secret: true }, { name: 'usuário', value: 'ana', secret: false }]
  const environments = (value: string) => [{ name: 'Homologação', site: 'https://hml.app.test', api: '', data: data(value) }]
  source.saveSettings({ environments: environments('hml-secreta') })
  const outline: Step[] = [steps[0]!, { action: 'preencher', target, value: '<chave>', secret: true }, { action: 'ver-texto', value: '<nome>' }]
  source.addTest({ feature: 'Acesso', name: 'Esquema', steps: outline, examples: { columns: ['chave', 'nome'], rows: [['linha-secreta', 'Ana']] }, viewport: null })
  const file = exportProfile(source)
  const text = Object.values(unzipSync(file)).map((content) => strFromU8(content)).join()
  expect(text).not.toMatch(/hml-secreta|linha-secreta/)
  expect(importProfile(fresh, file).settings).toMatchObject({ environments: environments('') })
  expect(fresh.tests().find(({ name }) => name === 'Esquema')).toMatchObject({ name: 'Esquema', steps: outline, examples: { columns: ['chave', 'nome'], rows: [['', 'Ana']] } })
  expect(importProfile(fresh, file).summary.tests).toBe(0)
  const back = importProfile(source, file)
  expect(back.summary.tests).toBe(0)
  expect(back.settings).toMatchObject({ environments: environments('hml-secreta') })
  expect(() => importProfile(fresh, edited((all) => (all.testes[0].examples = { columns: ['x'], rows: [[1]] })))).toThrow('danificado')
})

it('leva no perfil o teste que originou o bug, sem apontar para um teste daqui', () => {
  const from = { id: 5, name: 'Entrar', feature: 'Acesso', steps: ['Dado que abro "https://x.test"'], message: 'Falhou.', environment: '', example: null }
  const origin = new Store(mkdtempSync(join(tmpdir(), 'sentinel-perfil-')))
  origin.addBug({ evidence: { ...evidence, test: from }, images: [] }, bug)
  const other = new Store(mkdtempSync(join(tmpdir(), 'sentinel-perfil-')))
  importProfile(other, exportProfile(origin))
  expect(other.bug(1).evidence.test).toEqual({ ...from, id: 0 })
})

it('leva métodos e dúvidas, e um nome já usado por outro método ganha um número', () => {
  const method = (text: string) => ({ name: 'Conferir', params: ['m'], steps: [{ action: 'ver-texto' as const, value: '<m>' }, { action: 'nao-ver-texto' as const, value: text }] })
  source.addMethod(method('Erro'))
  source.addTest({ feature: 'Acesso', name: 'Usa método', viewport: null, steps: [steps[0]!, { action: 'usar', method: 'Conferir', values: { m: 'Olá' }, check: true }] })
  source.addDoubt({ title: 'Qual o limite?', document: 'Regras', expected: '10', actual: '20' }, 'https://a.com', 'Vale 20')
  fresh.addMethod(method('Falha'))
  const file = exportProfile(source)
  expect(strFromU8(unzipSync(file)['testes/metodos.ts']!)).toContain('export async function conferir(page: Page')
  expect(importProfile(fresh, file).summary.tests).toBe(2)
  expect(fresh.methods().map(({ name }) => name)).toEqual(['Conferir', 'Conferir 2'])
  expect(fresh.tests().find(({ name }) => name === 'Usa método')!.steps[1]).toMatchObject({ method: 'Conferir 2', values: { m: 'Olá' } })
  expect(fresh.doubts()).toMatchObject([{ title: 'Qual o limite?', answer: 'Vale 20' }])
  importProfile(fresh, file)
  expect([fresh.methods().length, fresh.tests().length, fresh.doubts().length]).toEqual([2, 2, 1])
})

it('leva e traz as telas, e um perfil antigo entra sem conversão', () => {
  const element = { id: 'e1', name: 'Senha', kind: 'textbox', selectors: ['rotulo=Senha', '#senha'], status: 'estavel' as const, checkedAt: '2026-12-22T12:00:00.000Z' }
  const screen = { id: 't1', name: 'Login', url: '/login', elements: [element] }
  source.saveSiteScreen(screen)
  source.rewriteSteps({ id: 1, steps: steps.with(1, { ...steps[1]!, target: { label: 'Senha', selectors: element.selectors, element: 'e1' } } as Step), lastRun: null })
  const file = exportProfile(source)
  importProfile(fresh, file)
  expect(fresh.siteScreens()).toEqual([screen])
  expect(fresh.tests()[0]!.steps[1]).toMatchObject({ target: { label: 'Senha', selectors: element.selectors, element: 'e1' } })

  // A correção feita neste computador vale mais que a do arquivo, e nada se repete.
  fresh.saveSiteScreen({ ...screen, elements: [{ ...element, selectors: ['rotulo=Sua senha'] }] })
  fresh.rewriteSteps({ id: 1, steps: fresh.tests()[0]!.steps.with(1, { ...steps[1]!, value: '', target: { label: 'Senha', selectors: ['rotulo=Sua senha'], element: 'e1' } } as Step), lastRun: null })
  expect(importProfile(fresh, file).summary.tests).toBe(0)
  expect(fresh.siteScreens()[0]!.elements[0]!.selectors).toEqual(['rotulo=Sua senha'])

  const old = new Store(mkdtempSync(join(tmpdir(), 'perfil-c-')))
  importProfile(old, edited((data) => {
    data.formato = 3
    delete data.telas
    data.testes[0].steps[1].target = { label: 'Senha', selectors: ['texto=label|Senha', '#senha'] }
  }))
  expect(old.siteScreens()).toEqual([])
  expect(old.tests()[0]!.steps[1]).toMatchObject({ target: { label: 'Senha', selectors: ['texto=label|Senha', '#senha'] } })
  old.close()
  expect(() => importProfile(fresh, edited((data) => (data.telas[0].elements[0].selectors = [])))).toThrow('danificado (tela 1)')
})

it('as suítes vão no perfil e não substituem as que já existem no destino', () => {
  const smoke = { id: 'a', name: 'Fumaça diária', goal: 'fumaca' as const, tags: ['fumaça'] }
  const mine = { id: 'b', name: 'Entrega', goal: 'regressao' as const, tags: ['regressão'] }
  source.saveSettings({ suites: [smoke, { ...mine, id: 'c', tags: ['outra'] }] })
  const target = new Store(mkdtempSync(join(tmpdir(), 'sentinel-suites-')))
  target.saveSettings({ suites: [mine] })
  importProfile(target, exportProfile(source))
  expect(target.settings().suites).toEqual([mine, smoke])
  target.close()
})

it('os temas próprios vão no perfil, somam aos daqui e não ocupam o nome de outro', () => {
  source.saveSettings({ theme: 'b', themes: [{ id: 'b', name: 'Do time', base: 'claro', css: ':root{--bg:#fff}' }] })
  fresh.saveSettings({ themes: [{ id: 'a', name: 'Do time', base: 'grafite', css: '' }] })
  for (let round = 0; round < 2; round++) fresh.saveSettings(importProfile(fresh, exportProfile(source)).settings)
  const { theme, themes } = fresh.settings()
  expect(theme).toBe('b')
  expect(themes.map(({ id, name }) => [id, name])).toEqual([['a', 'Do time'], ['b', 'Do time 2']])
  expect(themes[1]!.css).toBe(':root{--bg:#fff}')
})

it('os ambientes deste computador ficam, e recebem só os dados que faltam', () => {
  const place = (name: string, value: string, more: string[] = []) => ({ name, site: `https://${value}.test`, api: '', data: [value, ...more].map((item) => ({ name: item, value: item, secret: false })) })
  fresh.saveSettings({ environments: [place('Produção', 'daqui'), place('Homologação', 'comum')] })
  source.saveSettings({ environments: [place('homologação', 'comum', ['novo']), place('Outro', 'outro')], environment: 'homologação' })
  const { settings } = importProfile(fresh, exportProfile(source))
  expect(settings.environments!.map(({ name, data }) => [name, data!.map((item) => item.name)])).toEqual([
    ['Produção', ['daqui']],
    ['Homologação', ['comum', 'novo']],
    ['Outro', ['outro']],
  ])
  expect(settings.environment).toBe('Homologação')
})

it('depois de importar, os temas e as suítes continuam podendo ser salvos', () => {
  const long = 'T'.repeat(60)
  const theme = (id: string, name: string) => ({ id, name, base: 'grafite', css: '' })
  fresh.saveSettings({ themes: [theme('a', long), ...Array.from({ length: 48 }, (_, at) => theme(`m${at}`, `Meu ${at}`))], suites: [{ id: 's', name: 'fumaca', goal: 'fumaca', tags: ['x'] }] })
  source.saveSettings({ theme: 'z', themes: [theme('b', long), theme('z', 'Escolhido')], suites: [{ id: 't', name: 'Fumaça', goal: 'fumaca', tags: ['x'] }] })
  fresh.saveSettings(importProfile(fresh, exportProfile(source)).settings)
  const { theme: chosen, themes, suites } = fresh.settings()
  expect(checkThemes(themes)).toHaveLength(50)
  expect(themes.some(({ id }) => id === chosen)).toBe(true)
  expect(checkSuites(suites)).toHaveLength(1)
})
