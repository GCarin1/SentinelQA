import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Automation } from '../src/main/automation'
import { Store } from '../src/main/store'
import { createMethod } from '../src/shared/methods'
import { adopt, elementUses, proposeScreens, screenName, screenPath, statusFrom, type SiteScreen } from '../src/shared/screens'
import type { LeafStep, Step, TestRun } from '../src/shared/steps'

const target = (label: string, ...selectors: string[]) => ({ label, selectors })
const enter = target('Entrar', 'papel=button|Entrar', '#entrar')
const email = target('E-mail', 'rotulo=E-mail', '#email')
const login: LeafStep[] = [
  { action: 'abrir', url: 'https://homologacao.app.test/login?volta=/' },
  { action: 'preencher', target: email, value: 'ana@app.test' },
  { action: 'clicar', target: enter },
]
const passed: TestRun = { startedAt: '2026-12-22T12:00:00Z', durationMs: 1, ok: true, failedStep: null, message: null, browser: 'chrome' }

let store: Store
let automation: Automation
const add = (name: string, steps: Step[], lastRun: TestRun | null = passed) => store.addTest({ feature: 'Acesso', name, steps, viewport: null }, lastRun).id
/** Cria a tela de login com os dois elementos e aponta os testes para ela. */
const organize = (): SiteScreen => {
  automation.screens.confirm(propose())
  return store.siteScreens()[0]!
}
const propose = () => proposeScreens(store.tests(), store.methods(), store.siteScreens())
beforeEach(() => {
  store = new Store(mkdtempSync(join(tmpdir(), 'telas-')))
  automation = new Automation({} as never, store, () => {}, () => ({}) as never)
})
afterEach(() => store.close())

it('corrigir um elemento corrige os testes e os fluxos que o usam, e só eles', () => {
  const method = createMethod('Entrar no sistema', login, { usuario: 'ana@app.test' }, [])
  store.addMethod(method)
  const direct = add('Direto', [...login, { action: 'ver-url', value: '/painel' }])
  const through = add('Pelo fluxo', [{ action: 'usar', method: method.name, values: { usuario: 'ana@app.test' } }, { action: 'ver-texto', value: 'Olá' }])
  const other = add('Outro', [{ action: 'abrir', url: 'https://app.test/ajuda' }, { action: 'clicar', target: target('Sair', 'papel=link|Sair') }])
  const screen = organize()
  expect(screen).toMatchObject({ name: 'Login', url: '/login', elements: [{ name: 'E-mail', kind: 'textbox' }, { name: 'Entrar', kind: 'button' }] })

  const elements = screen.elements.map((element) => (element.name === 'Entrar' ? { ...element, name: 'Acessar', selectors: ['papel=button|Acessar'] } : element))
  automation.screens.save({ ...screen, elements })
  const fixed = { label: 'Acessar', selectors: ['papel=button|Acessar'], element: screen.elements[1]!.id }
  expect(store.test(direct)).toMatchObject({ steps: [{}, { target: { label: 'E-mail' } }, { target: fixed }, {}], lastRun: null })
  expect(store.methods()[0]!.steps[2]).toMatchObject({ target: fixed })
  // O teste não mudou, mas o fluxo dele sim: o resultado anterior não vale mais.
  expect(store.test(through).lastRun).toBeNull()
  expect(store.test(other).lastRun).toEqual(passed)

  // Trocar só o nome não muda o que o teste faz.
  store.updateTest(direct, { lastRun: passed })
  automation.screens.save({ ...screen, elements: elements.map((element) => ({ ...element, name: `${element.name}!` })) })
  expect(store.test(direct)).toMatchObject({ steps: [{}, {}, { target: { label: 'Acessar!' } }, {}], lastRun: passed })
})

it('a correção proposta pela IA chega a todos os testes que usam o elemento', () => {
  const [first, second] = [add('Um', login), add('Dois', [...login, { action: 'ver-texto', value: 'Olá' }])]
  const element = organize().elements[1]!.id
  automation.applyRepair(first, { stepIndex: 2, target: { label: 'Prosseguir', selectors: ['papel=button|Prosseguir'], element } })
  expect(store.test(second)).toMatchObject({ steps: [{}, {}, { target: { label: 'Entrar', selectors: ['papel=button|Prosseguir'], element } }, {}], lastRun: null })
})

it('propõe telas pelos endereços dos testes, e só o que a pessoa confirma é aplicado', () => {
  const painel: Step[] = [...login, { action: 'ver-url', value: '/painel' }, { action: 'clicar', target: target('Sair', 'papel=button|Sair') }]
  const [first, second] = [add('Sai', painel), add('Entra', [login[0]!, { action: 'clicar', target: target('Botão', '#entrar', 'papel=button|Entrar') }])]
  const before = JSON.stringify(store.tests())
  const proposals = propose()
  expect(JSON.stringify(store.tests())).toBe(before)
  expect(store.siteScreens()).toEqual([])
  // O mesmo botão gravado em outra ordem é um elemento só.
  expect(proposals.map(({ name, url, elements }) => [name, url, elements.map(({ name: label, uses }) => [label, uses])])).toEqual([
    ['Login', '/login', [['E-mail', 1], ['Entrar', 2]]],
    ['Painel', '/painel', [['Sair', 1]]],
  ])
  const { changed } = automation.screens.confirm([{ ...proposals[0]!, name: 'Acesso', elements: [proposals[0]!.elements[1]!] }, { ...proposals[1]!, elements: [] }])
  expect(changed).toBe(2)
  expect(store.siteScreens()).toMatchObject([{ name: 'Acesso', elements: [{ name: 'Entrar' }] }])
  const id = store.siteScreens()[0]!.elements[0]!.id
  expect(store.test(first).steps).toEqual([painel[0], painel[1], { action: 'clicar', target: { ...enter, element: id } }, painel[3], painel[4]])
  expect(store.test(second)).toMatchObject({ steps: [{}, { target: { element: id } }], lastRun: passed })
  // O que ficou de fora volta a ser proposto, na tela que já existe.
  expect(propose()).toMatchObject([{ screen: store.siteScreens()[0]!.id, name: 'Acesso', elements: [{ name: 'E-mail' }] }, { screen: null, name: 'Painel' }])
})

it('não apaga um elemento em uso sem confirmação, e o teste continua achando o botão', () => {
  const test = add('Entra', login)
  const screen = organize()
  const without = { ...screen, elements: screen.elements.slice(0, 1) }
  expect(() => automation.screens.save(without)).toThrow(`teste ${test} (Entra)`)
  expect(() => automation.screens.delete(screen.id)).toThrow('Em uso por')
  expect(store.siteScreens()).toEqual([screen])
  automation.screens.save(without, true)
  expect(store.test(test)).toMatchObject({ steps: [{}, { target: { element: screen.elements[0]!.id } }, { target: enter }], lastRun: passed })
  expect(store.test(test).steps[2]).toEqual(login[2])
  expect(elementUses(store.tests(), store.methods()).get(screen.elements[0]!.id)).toEqual({ tests: [{ id: test, name: 'Entra' }], methods: [] })
})

it('um passo novo aponta para o elemento da tela em que ele acontece, e na dúvida fica como está', () => {
  const element = (id: string, name: string) => ({ id, name, kind: 'button', selectors: ['papel=button|Entrar'], status: null, checkedAt: null })
  const screens = [
    { id: 'a', name: 'Login', url: '/login', elements: [element('a1', 'Entrar no sistema')] },
    { id: 'b', name: 'Sala', url: '/sala', elements: [element('b1', 'Entrar na sala')] },
  ]
  expect(adopt(login, screens)[2]).toMatchObject({ target: { label: 'Entrar no sistema', element: 'a1' } })
  const elsewhere: Step[] = [{ action: 'abrir', url: 'https://app.test/' }, login[2]!]
  expect(adopt(elsewhere, screens)).toEqual(elsewhere)
})

it('recusa nomes repetidos ou vazios', () => {
  add('Entra', login)
  const screen = organize()
  const empty = { id: '', name: 'login', url: '/x', elements: [] }
  expect(() => automation.screens.save(empty)).toThrow('Já existe uma tela chamada login.')
  expect(() => automation.screens.save({ ...empty, name: ' ' })).toThrow('Dê um nome à tela.')
  expect(() => automation.screens.save({ ...screen, elements: screen.elements.map((element) => ({ ...element, name: 'Igual' })) })).toThrow('Já existe um elemento chamado Igual')
})

it('reconhece a tela pelo caminho e a situação pela contagem', () => {
  expect(screenPath('https://app.test/pedidos/123/itens/?a=1')).toBe('/pedidos/:id/itens')
  expect(screenPath('https://app.test/#/clientes/9?x=1')).toBe('/#/clientes/:id')
  expect(['https://app.test/', '/meus-pedidos/7', '/a/minha%20conta.html'].map(screenName)).toEqual(['Início', 'Meus pedidos', 'Minha conta'])
  const selectors = ['papel=button|Entrar', '#entrar']
  expect([[1, 1], [2, 1], [0, 1], [2, 2], [0, 0]].map((counts) => statusFrom(selectors, counts))).toEqual(['estavel', 'fragil', 'fragil', 'fragil', 'nao-achado'])
  expect(statusFrom(['body > button:nth-of-type(1)'], [1])).toBe('fragil')
})
