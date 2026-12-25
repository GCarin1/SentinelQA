import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { exportAutomation, SUPPORT } from '../src/main/exporter'
import { Store } from '../src/main/store'
import { AUTOMATION_TARGETS, type AutomationExport, type AutomationTarget } from '../src/shared/automation'
import { automationFiles } from '../src/shared/automation-code'
import { protect } from '../src/shared/project'
import { fillShop, PASSWORD, shopWithLogin } from './automation-sample'

let dir: string
let store: Store
const results = new Map<AutomationTarget, AutomationExport>()
beforeAll(() => {
  dir = process.env['AUTOMACAO_EM'] ?? mkdtempSync(join(tmpdir(), 'automacao-'))
  store = new Store(mkdtempSync(join(tmpdir(), 'loja-')))
  fillShop(store)
  for (const target of AUTOMATION_TARGETS) results.set(target, exportAutomation(store, target, null, dir))
})
afterAll(() => {
  store.close()
  if (!process.env['AUTOMACAO_EM']) rmSync(dir, { recursive: true, force: true })
})

const filesOf = (target: AutomationTarget) => {
  const root = results.get(target)!.dir
  const names = readdirSync(root, { recursive: true, withFileTypes: true }).filter((item) => item.isFile()).map((item) => join(item.parentPath, item.name))
  return new Map(names.map((name) => [name.slice(root.length + 1).replaceAll('\\', '/'), readFileSync(name, 'utf8')]))
}
const has = (command: string) => {
  try {
    execFileSync(command, ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

describe.each(AUTOMATION_TARGETS)('exportação para %s', (target) => {
  it('leva os testes de site, sem senha nem dado que ninguém usa', () => {
    const files = filesOf(target)
    const all = [...files.values()].join('\n')
    for (const name of ['README.md', '.env.example', '.gitignore', 'dados/ambientes.json']) expect(files.has(name), name).toBe(true)
    expect(files.get('.env.example')).toContain('QA_SENHA=')
    for (const secret of [PASSWORD, JSON.stringify(PASSWORD).slice(1, -1), 'nao-usada-91', 'SENHA_ANTIGA']) expect(all).not.toContain(secret)
    expect(results.get(target)).toMatchObject({ exported: 14, left: ['Abre o aplicativo'] })
  })

  it('marca para pular o que a ferramenta não faz, com o motivo', () => {
    const names = results.get(target)!.skipped.map(({ name }) => name)
    expect(names).toEqual(expect.arrayContaining(['Compara a tela']))
    expect(names.includes('Mostra a falta de conexão')).toBe(target !== 'playwright-python' && target !== 'cypress')
    expect(filesOf(target).get('README.md')).toContain('**Compara a tela:**')
  })

  it('gera arquivos que a linguagem aceita', () => {
    for (const [name] of filesOf(target)) {
      const file = join(results.get(target)!.dir, name)
      if (/\.m?js$/.test(name) && !name.startsWith('apoio/')) execFileSync(process.execPath, ['--check', file])
      if (name.endsWith('.py') && has('python3')) execFileSync('python3', ['-c', 'import ast,sys; ast.parse(open(sys.argv[1], encoding="utf-8").read())', file])
      if (name.endsWith('.rb') && has('ruby')) execFileSync('ruby', ['-c', file], { stdio: 'ignore' })
    }
  }, 30_000)
})

it.each(AUTOMATION_TARGETS)('em %s, o projeto entra no sistema e espera a resposta antes do teste', (target) => {
  const { files } = automationFiles(protect(shopWithLogin()), target, SUPPORT)
  const [, code] = [...files].find(([name]) => name.includes('pede_com_a_sessao'))!
  expect(code).toMatch(/entrar[\s\S]*esperar_?\s?entrada[\s\S]*(?:abrir|goto)[\s\S]*201/i)
  expect([...files.values()].join('')).not.toContain('Fecho')
  if (process.env['AUTOMACAO_EM'])
    for (const [name, text] of files) {
      const file = join(dir, `login-${target}`, name)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
})

it('exporta só os testes escolhidos, com os fluxos deles, em uma pasta nova', () => {
  const [first] = store.tests().filter(({ name }) => name === 'Busca por produto')
  const result = exportAutomation(store, 'selenium-python', [first!.id], dir)
  expect(result).toMatchObject({ exported: 1, dir: join(dir, 'automacao-selenium-python-2') })
  expect(readdirSync(join(result.dir, 'testes'))).toEqual(['test_busca_por_produto.py'])
  expect(existsSync(join(result.dir, 'fluxos.py'))).toBe(false)
  rmSync(result.dir, { recursive: true })
})

it('avisa quando só há testes de aplicativo, sem criar a pasta', () => {
  const app = store.tests().find(({ name }) => name === 'Abre o aplicativo')!
  const before = readdirSync(dir).length
  expect(() => exportAutomation(store, 'cypress', [app.id], dir)).toThrow('Android')
  expect(readdirSync(dir)).toHaveLength(before)
})
