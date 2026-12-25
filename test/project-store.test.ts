import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Automation } from '../src/main/automation'
import { Projects } from '../src/main/projects'
import { Store } from '../src/main/store'
import { createMethod } from '../src/shared/methods'
import type { LeafStep, TestRun } from '../src/shared/steps'
import type { ProjectView } from '../src/shared/types'

const target = (label: string, ...selectors: string[]) => ({ label, selectors })
const passed: TestRun = { startedAt: '2026-12-22T12:00:00Z', durationMs: 1, ok: true, failedStep: null, message: null, browser: 'chrome' }
const password = randomUUID().slice(0, 8)
const login: LeafStep[] = [
  { action: 'abrir', url: 'https://hml.app.test/entrar' },
  { action: 'preencher', target: target('Usuário', '#usuario'), value: 'ana' },
  { action: 'preencher', target: target('Senha', '#senha'), value: password, secret: true },
  { action: 'clicar', target: target('Entrar', 'papel=button|Entrar') },
]

let base: string
let store: Store
let automation: Automation
let projects: Projects
let values: Map<string, string>
let seen: (ProjectView | null)[]
let busy: string | null

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'projeto-'))
  store = new Store(join(base, 'dados'))
  automation = new Automation(
    {} as never,
    store,
    () => {},
    () => ({}) as never,
  )
  values = new Map()
  seen = []
  busy = null
  projects = new Projects(store, {
    secrets: (id) => ({ get: (key) => values.get(id + key) ?? '', set: (key, value) => void values.set(id + key, value) }),
    copies: join(base, 'copias'),
    busy: () => busy,
    onChange: (view) => seen.push(view),
    onProblem: (message) => {
      throw new Error(message)
    },
  })
})
afterEach(() => store.close())

const add = (name: string, steps = login) => store.addTest({ feature: 'Acesso', name, steps, viewport: null }, passed)
const create = (name = 'Loja') =>
  projects.create({ name, dir: join(base, name), site: 'https://hml.app.test', copy: true, login: null, workflow: false })
const files = (dir: string): string =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .flatMap((entry) => (entry.isFile() ? [readFileSync(join(entry.parentPath, entry.name), 'utf8')] : []))
    .join('\n')

it('criar o projeto copia os testes e fechar devolve os deste computador como estavam', () => {
  const original = add('Entrar')
  const before = store.tests()
  const { dir } = create()
  const [copy] = store.tests()
  expect(copy).toMatchObject({ name: 'Entrar', lastRun: null })
  expect(copy!.id).not.toBe(original.id)
  expect(copy!.steps[2]).toMatchObject({ value: '<SENHA_DE_TESTE>', secret: true })
  expect(store.settings().data).toEqual([{ name: 'SENHA_DE_TESTE', value: password, secret: true }])
  expect(files(dir)).not.toContain(password)
  store.updateTest(copy!.id, { name: 'Outro nome' })
  projects.close()
  expect(store.tests()).toEqual(before)
  expect(store.settings()).toMatchObject({ project: '', data: [] })
})

it('o número e o resultado do teste continuam os mesmos ao reabrir', () => {
  add('Entrar')
  const { dir } = create()
  const { id } = store.tests()[0]!
  store.updateTest(id, { lastRun: passed })
  projects.close()
  projects.open(dir)
  expect(store.test(id).lastRun).toEqual(passed)
  store.close()
  store = new Store(join(base, 'dados'))
  expect(new Projects(store, { ...projects['options'], secrets: () => ({ get: () => '', set: () => {} }) }).start()).toBeNull()
  expect(store.test(id)).toMatchObject({ name: 'Entrar', lastRun: passed })
})

it('uma mudança feita na pasta entra na lista e apaga o resultado dos passos anteriores', () => {
  add('Entrar')
  const { dir } = create()
  const { id } = store.tests()[0]!
  store.updateTest(id, { lastRun: passed })
  const file = join(dir, '.sentinelqa/testes', readdirSync(join(dir, '.sentinelqa/testes'))[0]!)
  const saved = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify({ ...saved, nome: 'Entrar na loja' }))
  projects.refresh()
  expect(store.test(id)).toMatchObject({ name: 'Entrar na loja', lastRun: passed })
  writeFileSync(file, JSON.stringify({ ...saved, passos: saved.passos.slice(0, 2) }))
  projects.refresh()
  expect(store.test(id)).toMatchObject({ lastRun: null })
  expect(store.test(id).steps).toHaveLength(2)
  const changes = seen.length
  projects.refresh()
  expect(seen).toHaveLength(changes)
})

it('criar, renomear e desfazer um fluxo muda os testes do projeto de uma vez', () => {
  create()
  store.addMethod(createMethod('Entrar', login, { usuario: 'ana' }, []))
  const { id } = store.addTest(
    {
      feature: 'Acesso',
      name: 'Painel',
      viewport: null,
      steps: [{ action: 'usar', method: 'Entrar', values: { usuario: 'ana', senha: password }, secret: ['senha'] }],
    },
    passed,
  )
  automation.saveMethod('Entrar', { name: 'Entrar na loja', steps: store.methods()[0]!.steps })
  expect(store.test(id).steps[0]).toMatchObject({ method: 'Entrar na loja' })
  automation.dissolveMethod('Entrar na loja')
  expect(store.methods()).toEqual([])
  expect(store.test(id).steps.map(({ action }) => action)).toEqual(login.map(({ action }) => action))
  expect(store.test(id).lastRun).toEqual(passed)
  store.deleteTest(id)
  expect(store.tests()).toEqual([])
})

it('a conferência de um elemento fica só neste computador', () => {
  add('Entrar')
  const { dir } = create()
  const before = files(dir)
  const [screen] = store.siteScreens()
  automation.screens.checked(
    screen!.id,
    screen!.elements.map(() => 'estavel'),
  )
  expect(store.siteScreens()[0]!.elements.every(({ status, checkedAt }) => status === 'estavel' && checkedAt)).toBe(true)
  expect(files(dir)).toBe(before)
})

it('um código alterado à mão impede salvar aquele teste, e nada muda no aplicativo', () => {
  add('Entrar')
  add('Sair')
  const { dir } = create()
  const code = join(dir, 'tests/acesso/entrar.spec.ts')
  writeFileSync(code, `${readFileSync(code, 'utf8')}// ajuste\n`)
  projects.refresh()
  const find = (name: string) => store.tests().find((test) => test.name === name)!
  expect(projects.view!.edited).toMatchObject([{ kind: 'teste', test: find('Entrar').id }])
  expect(() => store.updateTest(find('Entrar').id, { tags: ['fumaca'] })).toThrow('foi alterado fora do SentinelQA')
  expect(find('Entrar').tags).toEqual([])
  store.updateTest(find('Sair').id, { tags: ['fumaca'] })
  projects.regenerate('teste', projects.view!.edited[0]!.id)
  expect(projects.view!.edited).toEqual([])
  store.updateTest(find('Entrar').id, { tags: ['fumaca'] })
  projects.keepCode('teste', store.project!.uidOf(find('Sair').id)!)
  expect(projects.view!.manual).toMatchObject([{ name: 'Sair' }])
})

it('não troca de projeto com um teste em execução', () => {
  busy = 'Há testes em execução.'
  expect(() => create()).toThrow(busy)
  expect(store.project).toBeNull()
})

it('abrir um projeto de uma versão anterior atualiza o código gerado e mantém o que foi alterado à mão', () => {
  add('Entrar')
  const { dir } = create()
  projects.close()
  const common = join(dir, 'pages/navegador.ts')
  const now = readFileSync(common, 'utf8')
  // O mesmo arquivo como outra versão o geraria, com a assinatura dela em dia.
  const [line, ...body] = now.replace('base.verTexto', 'base.textoDeAntes').split('\n')
  const mark = createHash('sha256').update(body.join('\n')).digest('hex').slice(0, 16)
  writeFileSync(common, [line!.replace(/[0-9a-f]{16}$/, mark), ...body].join('\n'))
  const data = join(dir, 'data/dados.ts')
  writeFileSync(data, `${readFileSync(data, 'utf8')}// meu\n`)
  projects.open(dir)
  expect(readFileSync(common, 'utf8')).toBe(now)
  expect(readFileSync(data, 'utf8')).toMatch(/\/\/ meu\n$/)
})

it('uma mudança feita por fora entre duas gravações não é desfeita pela segunda', () => {
  add('Entrar')
  const { dir } = create()
  const [test] = store.tests()
  store.updateTest(test!.id, { tags: ['antes-daqui'] })
  const folder = join(dir, '.sentinelqa', 'testes')
  const file = join(folder, readdirSync(folder)[0]!)
  writeFileSync(file, readFileSync(file, 'utf8').replace('antes-daqui', 'por-fora'))
  store.updateTest(test!.id, { folder: 'Conta' })
  expect(store.tests()[0]).toMatchObject({ tags: ['por-fora'], folder: 'Conta' })
  expect(files(dir)).not.toContain('antes-daqui')
})
