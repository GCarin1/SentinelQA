import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Automation } from '../src/main/automation'
import { exportTest } from '../src/main/exporter'
import { Store } from '../src/main/store'
import { redact, secretColumns, withExamples, withoutSecrets } from '../src/shared/data'
import { checkSteps } from '../src/shared/editing'
import { createMethod, editedMethod, equivalent, expandSteps, identity, openMethods, reuseMethods, savedSecrets } from '../src/shared/methods'
import { gherkinLines, methodsToPlaywright, toPlaywright, type LeafStep, type TestRun } from '../src/shared/steps'

const target = (label: string, ...more: string[]) => ({ label, selectors: [`#${label.toLowerCase()}`, ...more] })
const login = (user: string, password: string): LeafStep[] => [
  { action: 'abrir', url: 'https://app.test/login' },
  { action: 'preencher', target: target('Usuario'), value: user },
  { action: 'preencher', target: target('Senha'), value: password, secret: true },
  { action: 'clicar', target: target('Entrar') },
]
const good: LeafStep[] = [...login('ana', 'certa-123'), { action: 'ver-texto', value: 'Bem-vinda, ana' }]
const bad: LeafStep[] = [...login('beto', 'errada-9'), { action: 'ver-texto', value: 'Senha incorreta' }, { action: 'nao-ver-texto', value: 'Bem-vinda' }]
const enter = createMethod('Entrar no sistema', good.slice(0, 4), { usuario: 'ana' }, [])
const failed: TestRun = { startedAt: '2026-12-22T12:00:00Z', durationMs: 1, ok: false, failedStep: 0, failedPart: 3, message: 'x', browser: 'chrome' }

let store: Store
let automation: Automation
const add = (name: string, steps: LeafStep[], lastRun: TestRun | null = null) => store.addTest({ feature: 'Acesso', name, steps, viewport: null }, lastRun).id
beforeEach(() => {
  store = new Store(mkdtempSync(join(tmpdir(), 'metodos-')))
  automation = new Automation({} as never, store, () => {}, () => ({}) as never)
})
afterEach(() => store.close())

it('a sequência vira método com os valores como parâmetros, e a senha nunca fica nele', () => {
  expect(enter.params).toEqual(['usuario', 'senha'])
  expect(JSON.stringify(enter)).not.toContain('certa-123')
  expect(enter.steps[1]).toMatchObject({ value: '<usuario>' })
})

it('guardar um método o aplica aos testes que repetiam os passos, e não cria outro igual', () => {
  const other = add('Senha errada', bad)
  const broken = add('Falhou', good, { ...failed, failedPart: undefined as never, failedStep: 4 })
  expect(automation['learn']('Entrar no sistema', good.slice(0, 4), { usuario: 'ana' })).toContain('1 teste salvo repetia')
  expect(store.test(other).steps).toHaveLength(3)
  expect(store.test(other).steps[0]).toMatchObject({ action: 'usar', method: 'Entrar no sistema', values: { usuario: 'beto', senha: 'errada-9' }, secret: ['senha'] })
  // O resultado da falha aponta para um passo: esse teste fica como está.
  expect(store.test(broken).steps).toHaveLength(5)
  expect(automation['learn']('Fazer login', login('carla', 'x1-y2-z3'), {})).toContain('já cobre')
  expect(store.methods()).toHaveLength(1)
  expect(() => automation['learn']('entrar NO sistema', good.slice(3), {})).toThrow('Já existe um fluxo')
})

it('abrir os métodos devolve exatamente os passos originais', () => {
  const api = (name: string): LeafStep[] => [
    { action: 'requisicao', method: 'POST', url: '/api/itens', body: JSON.stringify({ nome: name, qtd: 1 }), status: 201, contains: 'ok' },
    { action: 'ver-texto', value: `Item ${name} criado` },
  ]
  const create = createMethod('Criar item', api('caneta'), { nome: 'caneta' }, [enter])
  const methods = [enter, create]
  for (const steps of [good, bad, [...login('a', 'b'), ...api('mesa "grande"\\ 2'), ...api('$& <perfil>')], [...login('', 'z'), ...login('q', 'w')]]) {
    const reused = reuseMethods(steps, methods)
    expect(reused.length).toBeLessThan(steps.length)
    expect(expandSteps(reused, methods).steps.map(identity)).toEqual(steps.map(identity))
  }
})

it('não troca passos parecidos que fazem outra coisa', () => {
  const [open, user, password, click] = good as [LeafStep, LeafStep, LeafStep, LeafStep]
  for (const steps of [
    [open, user, password, { ...click, target: target('Cadastrar') } as LeafStep],
    [open, password, user, click],
    [{ action: 'abrir', url: 'https://outro.test/login' } as LeafStep, user, password, click],
    [open, user, { ...password, secret: false } as LeafStep, click],
    good.slice(1, 4),
  ]) expect(reuseMethods(steps, [enter])).toEqual(steps)
  // Um parâmetro usado em dois lugares precisa do mesmo valor nos dois.
  const twice = createMethod('Confirmar', [{ action: 'preencher', target: target('A'), value: 'x' }, { action: 'ver-texto', value: 'x' }], { v: 'x' }, [])
  expect(equivalent([{ action: 'preencher', target: target('A'), value: 'y' }, { action: 'ver-texto', value: 'z' }], [twice])).toBeUndefined()
})

it('recusa método curto, com outro dentro ou com senha escrita', () => {
  expect(() => createMethod('X', good.slice(0, 1), {}, [])).toThrow('ao menos dois')
  expect(() => createMethod('X', reuseMethods(good, [enter]), {}, [enter])).toThrow('não pode conter outro')
  expect(() => editedMethod(enter, login('<usuario>', 'escrita'))).toThrow('Passo 3: a senha fica no teste')
  expect(editedMethod(enter, enter.steps.with(1, { action: 'clicar', target: target('Lembrar') })).params).toEqual(['senha'])
})

it('a senha de uma chamada não aparece no Gherkin, na mensagem nem no que sai do computador', () => {
  const steps = reuseMethods(good, [enter])
  expect(gherkinLines(steps)[0]).toBe('Quando executo "Entrar no sistema" (usuario: "ana", senha: a senha de teste)')
  expect(redact('falhou com certa-123', { steps }, [])).toBe('falhou com a senha de teste')
  expect(JSON.stringify(withoutSecrets({ steps }))).not.toContain('certa-123')
  const table = withExamples(steps, { columns: ['quem', 'chave'], rows: [['ana', 'certa-123'], ['beto', 'x']] })
  expect(table.steps[0]).toMatchObject({ values: { usuario: '<quem>', senha: '<chave>' } })
  expect(table.steps[1]).toMatchObject({ value: 'Bem-vinda, <quem>' })
  expect(secretColumns(table)).toEqual(['chave'])
})

it('mudar um método vale para todos os testes, e desfazer mantém cada um inteiro', () => {
  store.addMethod(enter)
  const [one, two] = [good, bad].map((steps, index) => store.addTest({ feature: 'F', name: `T${index}`, steps: reuseMethods(steps, [enter]), viewport: null }).id)
  store.updateTest(one!, { lastRun: failed }, Buffer.from('imagem'))
  // A correção de um elemento dentro do método chega aos dois.
  automation.applyRepair(two!, { stepIndex: 0, method: enter.name, part: 3, target: target('Acessar') })
  for (const id of [one!, two!]) expect(expandSteps(store.test(id).steps, store.methods()).steps[3]).toMatchObject({ target: { label: 'Acessar' } })
  expect(automation.saveMethod(enter.name, { name: 'Fazer login', steps: store.methods()[0]!.steps })[0]!.name).toBe('Fazer login')
  expect(store.test(one!).lastRun).toMatchObject({ failedStep: 0, failedPart: 3 })

  expect(automation.dissolveMethod('Fazer login')).toEqual([])
  const flat = store.test(one!)
  expect(flat.steps).toHaveLength(5)
  expect(flat.lastRun).toMatchObject({ failedStep: 3 })
  expect(flat.lastRun).not.toHaveProperty('failedPart')
  expect(store.failureImage(one!)?.toString()).toBe('imagem')
  expect(checkSteps(store.test(two!).steps)).toHaveLength(6)
})

it('desfazer um fluxo tira do resultado os problemas, que diriam o passo errado', () => {
  store.addMethod(enter)
  const { id } = store.addTest({ feature: 'F', name: 'Problemas', steps: reuseMethods(good, [enter]), viewport: null })
  store.updateTest(id, { lastRun: { ...failed, problems: [], checked: [{ kind: 'acessibilidade', step: 1, url: 'http://x/' }] } })
  automation.saveMethod(enter.name, { name: 'Outro nome', steps: store.methods()[0]!.steps })
  expect(store.test(id).lastRun).toHaveProperty('checked')
  automation.dissolveMethod('Outro nome')
  expect(store.test(id).lastRun).toMatchObject({ failedStep: 3 })
  expect(store.test(id).lastRun).not.toHaveProperty('checked')
  expect(store.test(id).lastRun).not.toHaveProperty('problems')
})

it('no relato de bug, os passos do método aparecem um a um até o que falhou', () => {
  const steps = [...reuseMethods(good, [enter])]
  const open = openMethods({ id: 1, feature: 'F', name: 'N', steps, viewport: null, createdAt: '', lastRun: { ...failed, failedPart: 2 } }, [enter])
  expect(open.steps).toHaveLength(5)
  expect(open.lastRun!.failedStep).toBe(2)
})

it('a senha já salva para os mesmos dados é reaproveitada, e uma dúvida entre duas senhas não', () => {
  const call = (steps: LeafStep[]) => ({ steps: reuseMethods(steps, [enter]) })
  const tests = [call(good), call([...login('ana', 'certa-123'), good[4]!]), call(bad)]
  expect(savedSecrets(tests, enter, { usuario: 'ana' })).toEqual({ senha: 'certa-123' })
  expect(savedSecrets(tests, enter, { usuario: 'carla' })).toEqual({})
  expect(savedSecrets([...tests, call(login('ana', 'errada-9'))], enter, { usuario: 'ana' })).toEqual({})
  expect(savedSecrets([call(login('ana', '<chave>'))], enter, { usuario: 'ana' })).toEqual({})
})

it('um teste que usa método começa abrindo a página, e um método excluído é recusado', () => {
  expect(checkSteps(reuseMethods(good, [enter]), [enter])).toHaveLength(2)
  expect(() => checkSteps(reuseMethods(good, [enter]), [])).toThrow('Passo 1: O fluxo Entrar no sistema não existe mais.')
})

it('o código exportado roda e importa os métodos de um arquivo só', async () => {
  const refuse = createMethod('Conferir recusa', bad.slice(4), { mensagem: 'Senha incorreta' }, [])
  store.addMethod(enter)
  store.addMethod(refuse)
  const dir = mkdtempSync(join(tmpdir(), 'projeto-'))
  for (const steps of [good, bad]) exportTest(store, store.addTest({ feature: 'F', name: `Login ${steps.length}`, steps: reuseMethods(steps, store.methods()), viewport: null }).id, dir)
  const shared = readFileSync(join(dir, 'metodos.ts'), 'utf8')
  expect(shared.match(/export async function/g)).toHaveLength(2)
  expect(shared + readFileSync(join(dir, 'teste-0002-login-6.spec.ts'), 'utf8')).not.toMatch(/errada-9|certa-123/)

  // Um Playwright de mentira anota o que o código faria.
  const calls: string[] = []
  const locator = (selector: string) => ({ fill: async (text: string) => calls.push(`${selector}=${text}`), click: async () => calls.push(`${selector}!`) })
  const shown = (not: string) => async (_page: unknown, text: string) => calls.push(`${not}${text}`)
  const page = { goto: async (url: string) => calls.push(url), locator }
  Object.assign(globalThis, { fakePlaywright: { verTexto: shown(''), naoVerTexto: shown('sem '), test: (_: string, run: (all: object) => Promise<void>) => (pending = run({ page })) } })
  let pending: Promise<void> | undefined
  writeFileSync(join(dir, 'falso.ts'), 'export const { verTexto, naoVerTexto, test } = (globalThis as any).fakePlaywright\nexport type Page = any\n')
  for (const file of ['metodos.ts', 'teste-0002-login-6.spec.ts']) writeFileSync(join(dir, file), readFileSync(join(dir, file), 'utf8').replace('@playwright/test', './falso').replace('./pagina', './falso'))
  await import(/* @vite-ignore */ join(dir, 'teste-0002-login-6.spec.ts'))
  await pending
  expect(calls).toEqual(['https://app.test/login', '#usuario=beto', '#senha=', '#entrar!', 'Senha incorreta', 'sem Bem-vinda'])
})

it('não substitui um arquivo de métodos que não é do SentinelQA', () => {
  store.addMethod(enter)
  const dir = mkdtempSync(join(tmpdir(), 'projeto-'))
  writeFileSync(join(dir, 'metodos.ts'), 'export const meu = 1\n')
  const { id } = store.addTest({ feature: 'F', name: 'T', steps: reuseMethods(good, [enter]), viewport: null })
  expect(() => exportTest(store, id, dir)).toThrow('não é do SentinelQA')
  expect(readFileSync(join(dir, 'metodos.ts'), 'utf8')).toBe('export const meu = 1\n')
})

it('nomes parecidos ou reservados viram funções diferentes', () => {
  const steps = good.slice(3)
  const methods = ['Abrir menu', 'abrir-menu', 'delete', '2 passos'].map((name) => ({ name, params: [], steps }))
  const code = methodsToPlaywright(methods)
  expect([...code.matchAll(/async function (\w+)/g)].map(([, name]) => name)).toEqual(['abrirMenu', 'abrirMenu2', '_delete', '_2Passos'])
  expect(toPlaywright({ feature: 'F', name: 'N', viewport: null, steps: [{ action: 'usar', method: 'abrir-menu', values: {} }] }, [], methods)).toContain('await abrirMenu2(page)')
})
