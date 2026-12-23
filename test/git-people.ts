import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect } from 'vitest'
import { ProjectFolder } from '../src/main/project-files'
import { Projects } from '../src/main/projects'
import { Store } from '../src/main/store'
import { Versions } from '../src/main/versions'
import type { ProjectContent, ProjectTest } from '../src/shared/project'
import type { ScreenElement } from '../src/shared/screens'
import type { LeafStep, Step } from '../src/shared/steps'

export const root = mkdtempSync(join(tmpdir(), 'git-'))
// Só o Git dos testes: a configuração da máquina não entra.
writeFileSync(join(root, 'gitconfig'), '')
process.env['GIT_CONFIG_GLOBAL'] = join(root, 'gitconfig')
process.env['GIT_CONFIG_NOSYSTEM'] = '1'

export const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim()

export interface Person {
  home: string
  dir: string
  store: Store
  projects: Projects
  versions: Versions
  secrets: { get(key: string): string; set(key: string, value: string): void }
  values: Map<string, string>
  /** O que impede mudar a pasta, como um teste em execução. */
  busy: { reason: string | null }
  /** O aplicativo aberto de novo, com os mesmos dados. */
  reopen(): Person
}

function build(name: string, home: string, values = new Map<string, string>()): Person {
  mkdirSync(home, { recursive: true })
  const busy = { reason: null as string | null }
  const store = new Store(join(home, 'dados'))
  const secrets = { get: (key: string) => values.get(key) ?? '', set: (key: string, value: string) => void values.set(key, value) }
  const projects = new Projects(store, { secrets: () => secrets, copies: join(home, 'copias'), busy: () => busy.reason, onChange: () => {}, onProblem: () => {} })
  const versions = new Versions({ project: () => store.project, copies: join(home, 'descartes'), busy: () => busy.reason, reload: () => projects.refresh(), onChange: () => {} })
  return { home, dir: join(home, 'loja'), store, projects, versions, secrets, values, busy, reopen: () => (store.close(), build(name, home, values)) }
}
export const person = (name: string) => build(name, mkdtempSync(join(root, `${name}-`)))

export const element = (id: string, name: string, kind: string, ...selectors: string[]): ScreenElement => ({ id, name, kind, selectors, status: null, checkedAt: null })
export const COUPON = element('el-cupom', 'Cupom', 'textbox', 'rotulo=Cupom')
export const APPLY = element('el-aplicar', 'Aplicar', 'button', 'papel=button|Aplicar')
export const on = ({ id, name, selectors }: ScreenElement) => ({ label: name, selectors, element: id })

export const SITE = 'http://127.0.0.1:4010'
export const open: Step = { action: 'abrir', url: `${SITE}/loja` }
export const fill = (value: string, target: Omit<ReturnType<typeof on>, 'element'> & { element?: string } = on(COUPON)): LeafStep => ({ action: 'preencher', target, value })
export const see = (value: string): Step => ({ action: 'ver-texto', value })

export const ID = { apply: '11111111-1111-4111-8111-111111111111', total: '22222222-2222-4222-8222-222222222222', flow: '33333333-3333-4333-8333-333333333333', screen: 'tela-loja' }

let minute = 0
export const test = (uid: string, name: string, steps: Step[], more: Partial<ProjectTest> = {}): ProjectTest => ({
  uid,
  feature: 'Carrinho',
  name,
  steps,
  examples: null,
  tags: [],
  covers: [],
  viewport: null,
  folder: '',
  createdAt: new Date(Date.UTC(2026, 11, 20, 10, minute++)).toISOString(),
  ...more,
})

/** O que o aplicativo faria ao salvar: grava na pasta e lê de novo. */
export function edit(who: Person, change: (content: ProjectContent) => ProjectContent): void {
  new ProjectFolder(who.dir, { secrets: who.secrets, copies: join(who.home, 'copias') }).update(change)
  who.projects.refresh()
}
export const content = (who: Person) => new ProjectFolder(who.dir, { secrets: who.secrets, copies: join(who.home, 'copias') }).read()
export const changeTest = (who: Person, uid: string, change: (test: ProjectTest) => ProjectTest) =>
  edit(who, (all) => ({ ...all, tests: all.tests.map((item) => (item.uid === uid ? change(item) : item)) }))
export const addTests = (who: Person, ...tests: ProjectTest[]) => edit(who, (all) => ({ ...all, tests: [...all.tests, ...tests] }))
export const removeTest = (who: Person, uid: string) => edit(who, (all) => ({ ...all, tests: all.tests.filter((item) => item.uid !== uid) }))
export const testOf = (who: Person, uid: string) => content(who).content.tests.find((item) => item.uid === uid)

export async function saveAll(who: Person, message = 'Versão'): Promise<void> {
  const changes = await who.versions.changes()
  await who.versions.save(changes.map(({ key }) => key), message)
}

/** Projeto com dois testes, uma tela e um fluxo, já em uma versão. */
export async function starter(name = 'ana'): Promise<Person> {
  const who = person(name)
  who.projects.create({ name: 'Loja', dir: who.dir, site: SITE, copy: false, login: null, workflow: false })
  await who.versions.refresh()
  await who.versions.start()
  await who.versions.setAuthor('Ana', 'ana@exemplo.invalid')
  edit(who, (all) => ({
    ...all,
    screens: [{ id: ID.screen, name: 'Carrinho', url: '/loja', elements: [COUPON, APPLY] }],
    methods: [{ uid: ID.flow, name: 'Aplicar cupom', params: ['codigo'], steps: [fill('<codigo>'), { action: 'clicar', target: on(APPLY) }] }],
    tests: [test(ID.apply, 'Aplica cupom', [open, fill('A'), see('ok')]), test(ID.total, 'Vê o total', [open, see('Total')])],
  }))
  await saveAll(who, 'Base')
  return who
}

export function bare(): string {
  const path = join(root, `remoto-${randomUUID().slice(0, 8)}.git`)
  git(root, 'init', '-q', '--bare', '-b', 'main', path)
  return path
}

export async function clone(remote: string, name = 'bia'): Promise<Person> {
  const who = person(name)
  git(root, 'clone', '-q', remote, who.dir)
  who.projects.open(who.dir)
  await who.versions.refresh()
  await who.versions.setAuthor('Bia', 'bia@exemplo.invalid')
  return who
}

/** Duas pessoas com o mesmo projeto e o mesmo repositório remoto. */
export async function team(): Promise<{ ana: Person; bia: Person; remote: string }> {
  const ana = await starter()
  const remote = bare()
  await ana.versions.publish(remote)
  const bia = await clone(remote)
  return { ana, bia, remote }
}

/** Bia salva e envia, Ana salva: o próximo `sync` de Ana junta os dois. */
export async function diverge(ana: Person, bia: Person, mine: () => void, theirs: () => void): Promise<void> {
  theirs()
  await saveAll(bia, 'Da Bia')
  expect(await bia.versions.sync()).toBe('pronto')
  mine()
  await saveAll(ana, 'Da Ana')
}

export function files(dir: string, base = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of readdirSync(join(dir, base)).sort()) {
    const path = base ? `${base}/${name}` : name
    if (path === '.git') continue
    if (lstatSync(join(dir, path)).isDirectory()) Object.assign(out, files(dir, path))
    else out[path] = readFileSync(join(dir, path), 'utf8')
  }
  return out
}

/** Tudo o que desistir de uma ação precisa deixar igual. */
export const snapshot = (dir: string) => ({
  head: git(dir, 'rev-parse', 'HEAD'),
  branch: git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'),
  branches: git(dir, 'for-each-ref', 'refs/heads', '--format=%(refname) %(objectname)'),
  status: git(dir, 'status', '--porcelain'),
  index: git(dir, 'ls-files', '--stage'),
  merging: existsSync(join(dir, '.git', 'MERGE_HEAD')),
  files: files(dir),
})

/** Junção concluída: projeto inteiro legível e nada solto. */
export function sound(who: Person): void {
  const read = content(who)
  expect(read.damaged).toEqual([])
  expect(read.edited).toEqual([])
  expect(git(who.dir, 'status', '--porcelain')).toBe('')
  expect(existsSync(join(who.dir, '.git', 'MERGE_HEAD'))).toBe(false)
  expect(Object.entries(files(who.dir)).filter(([, text]) => /^(<{7}|>{7}) /m.test(text)).map(([path]) => path)).toEqual([])
}

export function hook(dir: string, name: string, script: string): () => void {
  const file = join(dir, '.git', 'hooks', name)
  mkdirSync(join(dir, '.git', 'hooks'), { recursive: true })
  writeFileSync(file, `#!/bin/sh\n${script}\n`)
  chmodSync(file, 0o755)
  return () => rmSync(file)
}
