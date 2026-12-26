import type { ManualWork } from '../shared/manual'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { allImages } from '../shared/bug-merge'
import { bugReport, bugToMarkdown } from '../shared/markdown'
import { dataNames, withoutSecrets } from '../shared/data'
import { withoutDocuments } from '../shared/documents'
import { isAppTest, type Method } from '../shared/methods'
import { TAGS_CODE, TAGS_FILE, usesTags } from '../shared/analytics'
import { GENERATED, SECURITY_CODE, SECURITY_FILE, usesSecurity } from '../shared/security'
import { PAGE_CODE, PAGE_FILE, PAGE_IMPORT } from '../shared/page-code'
import { ACCESSIBILITY_CODE, ACCESSIBILITY_FILE, usesAccessibility, METHODS_FILE, methodsToPlaywright, savedNames, toGherkin, toPlaywright, type TestCase } from '../shared/steps'
import { SEVERITY_LABEL } from '../shared/types'
import type { AutomationExport, AutomationTarget } from '../shared/automation'
import { automationFiles, type Support } from '../shared/automation-code'
import { protect } from '../shared/project'
import { PAGE_SCRIPT } from './driver-scripts'
import type { Store } from './store'
import cypressJs from './support/cypress.js?raw'
import dadosPy from './support/dados.py?raw'
import dadosRb from './support/dados.rb?raw'
import paginaRb from './support/pagina.rb?raw'
import playwrightPy from './support/playwright.py?raw'
import robotPy from './support/robot.py?raw'
import seleniumPy from './support/selenium.py?raw'

export const SUPPORT: Support = { page: PAGE_SCRIPT, cypressJs, dadosPy, dadosRb, paginaRb, playwrightPy, robotPy, seleniumPy }

export function slug(text: string, fallback = 'bug'): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50)
      .replace(/-$/, '') || fallback
  )
}

export const fileBase = (kind: 'bug' | 'teste', id: number, title: string) => `${kind}-${String(id).padStart(4, '0')}-${slug(title)}`

/** Grava uma pasta nova com o Markdown e as capturas. Nunca sobrescreve uma exportação anterior. */
export function exportBug(store: Store, id: number, targetDir: string, mask: boolean): string {
  const bug = store.bug(id)
  // O título vira nome de pasta, então também precisa respeitar o mascaramento.
  const base = fileBase('bug', id, bugReport(bug, mask).title)
  let dir = join(targetDir, base)
  for (let n = 2; existsSync(dir); n++) dir = join(targetDir, `${base}-${n}`)
  // Lê tudo antes de criar a pasta: uma captura que sumiu não deixa uma exportação pela metade.
  const images = allImages(bug).map(({ name }) => ({ name, data: store.image(id, name) }))
  mkdirSync(dir)
  for (const { name, data } of images) writeFileSync(join(dir, name), data)
  const file = join(dir, 'bug.md')
  writeFileSync(file, bugToMarkdown(bug, mask))
  return file
}

/** Resumo de um teste manual ou de uma sessão, com as telas ao lado. */
export function exportManual(store: Store, work: ManualWork, text: string, targetDir: string): string {
  const base = `${work.kind === 'sessao' ? 'sessao' : 'manual'}-${String(work.id).padStart(4, '0')}-${slug(/^# [^:]*: (.*)$/m.exec(text)?.[1] ?? '', 'teste')}`
  let dir = join(targetDir, base)
  for (let n = 2; existsSync(dir); n++) dir = join(targetDir, `${base}-${n}`)
  const names = work.kind === 'sessao' ? work.notes.flatMap(({ image }) => image ?? []) : []
  mkdirSync(dir)
  for (const name of names) {
    const data = store.manual.image(work.id, name)
    if (data) writeFileSync(join(dir, name), data)
  }
  const file = join(dir, 'resumo.md')
  writeFileSync(file, text)
  return file
}

/** O cofre é a pasta que tem `.obsidian`. A pasta escolhida pode estar dentro dele. */
export function insideVault(folder: string): boolean {
  if (existsSync(join(folder, '.obsidian'))) return true
  const parent = dirname(folder)
  return parent !== folder && insideVault(parent)
}

/** Grava uma nota nova na pasta do cofre. Uma nota anterior pode ter anotações da pessoa, então fica como está. */
export function exportToVault(store: Store, id: number, vault: string, mask: boolean): string {
  if (!vault) throw new Error('Escolha a pasta do cofre do Obsidian em Configurações.')
  if (!existsSync(vault) || !insideVault(vault)) throw new Error('A pasta do cofre do Obsidian não existe mais. Escolha de novo em Configurações.')
  const bug = store.bug(id)
  const folder = join(vault, 'SentinelQA')
  const base = fileBase('bug', id, bugReport(bug, mask).title)
  let name = base
  for (let n = 2; existsSync(join(folder, `${name}.md`)) || existsSync(join(folder, 'anexos', name)); n++) name = `${base}-${n}`
  const images = allImages(bug).map((image) => ({ file: image.name, data: store.image(id, image.name) }))
  mkdirSync(join(folder, 'anexos', name), { recursive: true })
  for (const image of images) writeFileSync(join(folder, 'anexos', name, image.file), image.data)
  const properties = ['---', 'tags:', '  - bug', `severidade: ${SEVERITY_LABEL[bug.severity]}`, `criado: ${bug.createdAt}`, '---', '']
  const file = join(folder, `${name}.md`)
  writeFileSync(file, properties.join('\n') + bugToMarkdown(bug, mask, (image) => `anexos/${name}/${image}`))
  return file
}

/** Teste como pode sair do computador, com os nomes que o código lê de variáveis de ambiente. */
export function visibleTest<T extends TestCase>(test: T, methods: Method[], data: string[], mask: boolean): { test: T; methods: Method[]; names: string[] } {
  if (!mask) return { test, methods, names: data }
  const safe = withoutDocuments(test, methods)
  return { ...safe, names: [...data, ...safe.names] }
}

/** Grava o Gherkin e o código Playwright do teste, sem as senhas. Os métodos ficam em um arquivo comum a todos os testes da pasta. */
export function exportTest(store: Store, id: number, targetDir: string): string {
  const test = store.test(id)
  const { environments, mask, data: general, testStyle } = store.settings()
  const data = dataNames(environments, general)
  const { test: safe, methods, names } = visibleTest(withoutSecrets(test, [...data, ...savedNames(store.methods())]), store.methods(), data, mask)
  const base = fileBase('teste', id, safe.name)
  let name = base
  for (let n = 2; existsSync(join(targetDir, `${name}.feature`)) || existsSync(join(targetDir, `${name}.spec.ts`)); n++) {
    name = `${base}-${n}`
  }
  const file = join(targetDir, `${name}.feature`)
  writeFileSync(file, toGherkin(safe, testStyle.keywords))
  // Um teste de aplicativo não tem código Playwright.
  if (isAppTest(safe, methods)) return file
  const code = toPlaywright(safe, names, methods)
  writeFileSync(join(targetDir, `${name}.spec.ts`), code)
  const calls = safe.steps.some(({ action }) => action === 'usar')
  const shared = calls ? methodsToPlaywright(methods, names, savedNames([safe])) : ''
  if (shared) writeGenerated(targetDir, METHODS_FILE, shared)
  if ((code + shared).includes(PAGE_IMPORT)) writeGenerated(targetDir, PAGE_FILE, PAGE_CODE)
  // O arquivo dos métodos leva todos, e não só os que este teste chama.
  if (usesAccessibility(safe.steps, methods) || (calls && methods.some(({ steps }) => usesAccessibility(steps, []))))
    writeGenerated(targetDir, ACCESSIBILITY_FILE, ACCESSIBILITY_CODE)
  if (usesSecurity(safe.steps, methods) || (calls && methods.some(({ steps }) => usesSecurity(steps, [])))) writeGenerated(targetDir, SECURITY_FILE, GENERATED + SECURITY_CODE)
  if (usesTags(safe.steps, methods) || (calls && methods.some(({ steps }) => usesTags(steps, [])))) writeGenerated(targetDir, TAGS_FILE, GENERATED + TAGS_CODE)
  return file
}

/** Só substitui um arquivo que o próprio SentinelQA gerou. */
function writeGenerated(targetDir: string, name: string, code: string): void {
  const file = join(targetDir, name)
  const [mark] = code.split('\n')
  if (existsSync(file) && !readFileSync(file, 'utf8').startsWith(mark!)) {
    throw new Error(`O teste foi exportado, mas a pasta já tem um ${name} que não é do SentinelQA. Escolha outra pasta.`)
  }
  writeFileSync(file, code)
}

/** Grava uma pasta nova, pronta para rodar em outra linguagem. Sem os números, vão todos os testes. */
export function exportAutomation(store: Store, target: AutomationTarget, ids: number[] | null, targetDir: string): AutomationExport {
  const { environments, environment, data, suites } = store.settings()
  const tests = store.tests().filter(({ id }) => !ids || ids.includes(id))
  const content = protect({
    id: '',
    name: store.project?.content.name ?? 'Testes de automação',
    tests: tests.map(({ id, lastRun: _lastRun, ...test }) => ({ ...test, uid: String(id) })),
    methods: store.methods().map((method) => ({ ...method, uid: method.name })),
    screens: store.siteScreens(),
    suites,
    // Sem ninguém escolher, vale o primeiro: o que está em uso no aplicativo.
    environments: [...environments].sort((a, b) => Number(b.name === environment) - Number(a.name === environment)),
    data,
    login: store.project?.content.login ?? null,
  })
  const { files, ...result } = automationFiles(content, target, SUPPORT)
  if (!result.exported) throw new Error('Só há testes de aplicativo Android aqui, e eles não existem nestas ferramentas.')
  const base = `automacao-${target}`
  let name = base
  for (let n = 2; existsSync(join(targetDir, name)); n++) name = `${base}-${n}`
  const dir = join(targetDir, name)
  try {
    for (const [file, text] of files) {
      mkdirSync(dirname(join(dir, file)), { recursive: true })
      writeFileSync(join(dir, file), text)
    }
  } catch (error) {
    rmSync(dir, { recursive: true, force: true })
    throw error
  }
  return { dir, ...result }
}
