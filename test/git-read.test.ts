import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { findGit } from '../src/main/git'
import { addTests, bare, changeTest, content, fill, git, ID, open, person, root, saveAll, see, snapshot, starter, team, test } from './git-people'

vi.setConfig({ testTimeout: 90_000 })
const real = process.env['SENTINELQA_GIT']
afterEach(() => {
  if (real === undefined) delete process.env['SENTINELQA_GIT']
  else process.env['SENTINELQA_GIT'] = real
})

const commit = (dir: string, file: string, message = file) => {
  writeFileSync(join(dir, file), `${message}\n`)
  git(dir, 'add', file)
  git(dir, '-c', 'user.name=Fora', '-c', 'user.email=fora@exemplo.invalid', 'commit', '-q', '-m', message)
}
const count = (dir: string, range: string) => Number(git(dir, 'rev-list', '--count', range))

it('branch, origem, destino, a enviar e a receber conferem com o repositório', async () => {
  const { ana, bia } = await team()
  await ana.versions.createBranch('cupom frete')
  expect(git(ana.dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('cupom-frete')
  expect(ana.versions.view).toMatchObject({ state: 'pronto', branch: 'cupom-frete', parent: 'main', sure: true, target: 'main', published: false })
  await ana.versions.switchTo('main', false)

  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['a'] }))
  await saveAll(ana, 'Um')
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['b'] }))
  await saveAll(ana, 'Dois')
  addTests(bia, test('44444444-4444-4444-8444-444444444444', 'Da Bia', [open, see('x')]))
  await saveAll(bia, 'Da Bia')
  await bia.versions.sync()
  changeTest(ana, ID.total, (item) => ({ ...item, tags: ['solto'] }))
  await ana.versions.check(true)
  const view = (await ana.versions.refresh())!
  expect(view).toMatchObject({ branch: git(ana.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), changes: 1 })
  expect(view.ahead).toBe(count(ana.dir, 'origin/main..HEAD'))
  expect(view.behind).toBe(count(ana.dir, 'HEAD..origin/main'))
  expect([view.ahead, view.behind]).toEqual([2, 1])
  expect((await ana.versions.outgoing()).map(({ message }) => message).sort()).toEqual(['Dois', 'Um'])
})

it('as novidades aparecem antes de receber, sem mudar nada aqui', async () => {
  const { ana, bia } = await team()
  changeTest(bia, ID.apply, (item) => ({ ...item, steps: [open, fill('NOVO'), see('ok')] }))
  await saveAll(bia, 'Muda o cupom')
  await bia.versions.sync()
  const before = snapshot(ana.dir)
  await ana.versions.check(true)
  const incoming = await ana.versions.incoming()
  expect(incoming.versions).toMatchObject([{ author: 'Bia', mine: false, message: 'Muda o cupom' }])
  expect(incoming.changes).toMatchObject([{ kind: 'teste', id: ID.apply, how: 'alterado' }])
  expect(incoming.changes[0]!.lines.join()).toContain('NOVO')
  expect(snapshot(ana.dir)).toEqual(before)
  expect(ana.versions.view).toMatchObject({ ahead: 0, behind: 1 })
})

it('as mudanças de uma versão salva são as dela', async () => {
  const who = await starter()
  changeTest(who, ID.apply, (item) => ({ ...item, steps: [open, fill('B'), see('ok')] }))
  await saveAll(who, 'Troca')
  const changes = await who.versions.versionChanges(git(who.dir, 'rev-parse', 'HEAD'))
  expect(changes).toMatchObject([{ key: `teste:${ID.apply}`, how: 'alterado' }])
  expect(changes[0]!.lines.join()).toContain('"B"')
  // A primeira versão não tem anterior.
  const first = await who.versions.versionChanges(git(who.dir, 'rev-list', '--max-parents=0', 'HEAD'))
  expect(first.filter(({ kind }) => kind === 'teste').map(({ how }) => how)).toEqual(['novo', 'novo'])
})

it('uma branch criada fora mostra a origem provável, inclusive filha de filha e com main e develop iguais', async () => {
  const who = await starter()
  git(who.dir, 'branch', 'develop')
  git(who.dir, 'switch', '-q', 'develop')
  git(who.dir, 'switch', '-qc', 'filha')
  commit(who.dir, 'filha.txt')
  git(who.dir, 'switch', '-qc', 'neta')
  commit(who.dir, 'neta.txt')
  const all = Object.fromEntries((await who.versions.branches()).map((branch) => [branch.name, branch]))
  expect(all['neta']).toMatchObject({ parent: 'filha', sure: false, ahead: 1, behind: 0, current: true })
  expect(['main', 'develop']).toContain(all['filha']!.parent)
  expect(all['filha']).toMatchObject({ sure: false, ahead: 1 })
  expect(all['main']!.parent).toBeNull()
  expect(all['develop']!.parent).toBe('main')
  await who.versions.refresh()
  expect(who.versions.view).toMatchObject({ branch: 'neta', parent: 'filha', sure: false })
})

it('a origem corrigida permanece depois de reabrir, e um ciclo é recusado', async () => {
  const who = await starter()
  git(who.dir, 'switch', '-qc', 'filha')
  commit(who.dir, 'filha.txt')
  git(who.dir, 'switch', '-qc', 'neta')
  commit(who.dir, 'neta.txt')
  await who.versions.refresh()
  await who.versions.setLink('neta', 'origem', 'main')
  await who.versions.setLink('neta', 'destino', 'filha')
  await expect(who.versions.setLink('neta', 'origem', 'neta')).rejects.toThrow()
  await who.versions.setLink('filha', 'origem', 'main')
  await expect(who.versions.setLink('main', 'origem', 'neta')).rejects.toThrow()
  await who.versions.setLink('filha', 'origem', 'neta')
  await expect(who.versions.setLink('neta', 'origem', 'filha')).rejects.toThrow()
  await who.versions.setLink('filha', 'origem', 'main')

  const again = who.reopen()
  again.projects.start()
  await again.versions.refresh()
  expect(again.versions.view).toMatchObject({ branch: 'neta', parent: 'main', sure: true, target: 'filha' })
  expect((await again.versions.branches()).find(({ name }) => name === 'neta')).toMatchObject({ parent: 'main', sure: true, target: 'filha' })
})

it('sem Git, o projeto continua e as ações são recusadas', async () => {
  const who = await starter()
  process.env['SENTINELQA_GIT'] = ''
  expect(findGit()).toBeNull()
  const view = (await who.versions.refresh())!
  expect(view.state).toBe('sem-git')
  expect(view.reason).toBeTruthy()
  await expect(who.versions.save([`teste:${ID.apply}`], 'x')).rejects.toThrow()
  await expect(who.versions.sync()).rejects.toThrow()
  expect(content(who).content.tests).toHaveLength(2)
})

it('sem repositório e dentro de outro repositório', async () => {
  const who = person('solo')
  who.projects.create({ name: 'Loja', dir: who.dir, site: 'http://127.0.0.1:1', copy: false, login: null, workflow: false })
  expect((await who.versions.refresh())!.state).toBe('sem-repositorio')

  const outer = join(root, 'de-fora')
  mkdirSync(outer)
  git(outer, 'init', '-q', '-b', 'main')
  commit(outer, 'leia.txt')
  const inside = person('dentro')
  const dir = join(outer, 'testes')
  inside.projects.create({ name: 'Loja', dir, site: 'http://127.0.0.1:1', copy: false, login: null, workflow: false })
  const head = git(outer, 'rev-parse', 'HEAD')
  expect((await inside.versions.refresh())!.state).toBe('fora')
  await expect(inside.versions.save(['arquivo:base'], 'x')).rejects.toThrow()
  await expect(inside.versions.createBranch('outra')).rejects.toThrow()
  expect(git(outer, 'rev-parse', 'HEAD')).toBe(head)
  expect(git(outer, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
})

it('com o HEAD solto, nada é salvo nem recebido', async () => {
  const { ana } = await team()
  git(ana.dir, 'switch', '-q', '--detach')
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['solto'] }))
  const view = (await ana.versions.refresh())!
  expect(view.branch).toBeNull()
  expect(view.reason).toBeTruthy()
  const before = snapshot(ana.dir)
  await expect(saveAll(ana)).rejects.toThrow()
  await expect(ana.versions.sync()).rejects.toThrow()
  await expect(ana.versions.send()).rejects.toThrow()
  expect(snapshot(ana.dir)).toEqual(before)
})

it('com um rebase em andamento, o aplicativo não mexe', async () => {
  const who = await starter()
  git(who.dir, 'switch', '-qc', 'lado')
  commit(who.dir, 'conflito.txt', 'lado')
  git(who.dir, 'switch', '-q', 'main')
  commit(who.dir, 'conflito.txt', 'principal')
  expect(() => execFileSync('git', ['-c', 'user.name=F', '-c', 'user.email=f@exemplo.invalid', 'rebase', 'lado'], { cwd: who.dir, stdio: 'ignore' })).toThrow()
  const view = (await who.versions.refresh())!
  expect(view.state).toBe('ocupado')
  expect(view.reason).toBeTruthy()
  const before = snapshot(who.dir)
  await expect(who.versions.save(['arquivo:conflito.txt'], 'x')).rejects.toThrow()
  await expect(who.versions.switchTo('lado', true)).rejects.toThrow()
  await expect(who.versions.discard(['arquivo:conflito.txt'])).rejects.toThrow()
  expect(snapshot(who.dir)).toEqual(before)
})

it('a linhagem do teste mostra versões, autores, cópia e as branches em que difere', async () => {
  const { ana, bia } = await team()
  await ana.versions.createBranch('igual')
  await ana.versions.switchTo('main', false)
  git(ana.dir, 'branch', 'sem-o-teste', git(ana.dir, 'rev-list', '--max-parents=0', 'HEAD'))
  changeTest(bia, ID.apply, (item) => ({ ...item, steps: [open, fill('DA-BIA'), see('ok')] }))
  await saveAll(bia, 'Cupom da Bia')
  await bia.versions.sync()
  await ana.versions.sync()
  await ana.versions.createBranch('outra')
  changeTest(ana, ID.apply, (item) => ({ ...item, steps: [open, fill('OUTRA'), see('ok')] }))
  await saveAll(ana, 'Na outra')
  await ana.versions.switchTo('main', false)
  const original = content(ana).content.tests.find((item) => item.uid === ID.apply)!
  addTests(ana, { ...original, uid: '55555555-5555-4555-8555-555555555555', name: 'Cópia', copyOf: ID.apply, createdAt: new Date().toISOString() })
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['solta'] }))

  const local = ana.store.tests().find((item) => item.name === 'Aplica cupom')!.id
  const lineage = await ana.versions.lineage(local)
  expect(lineage.unsaved.join()).toContain('solta')
  expect(lineage.versions.map(({ author, message }) => [author, message])).toEqual([['Bia', 'Cupom da Bia'], ['Ana', 'Base']])
  expect(lineage.versions[0]!.lines.join()).toContain('DA-BIA')
  expect(lineage.copies).toMatchObject([{ name: 'Cópia' }])
  const branches = Object.fromEntries(lineage.branches.map(({ name, state }) => [name, state]))
  expect(branches['outra']).toBe('diferente')
  const copy = ana.store.tests().find((item) => item.name === 'Cópia')!.id
  expect((await ana.versions.lineage(copy)).origin).toEqual({ id: local, name: 'Aplica cupom' })

  const old = await ana.versions.testAt(local, git(ana.dir, 'rev-list', '--max-parents=0', 'HEAD'))
  expect(old).toMatchObject({ name: 'Aplica cupom', steps: [{ action: 'abrir' }, { value: 'A' }, { value: 'ok' }] })
  // Ler uma versão antiga não muda a de agora.
  expect(content(ana).content.tests.find((item) => item.uid === ID.apply)!.tags).toEqual(['solta'])
})

it('um repositório remoto vazio aparece como destino do que será publicado', async () => {
  const who = await starter()
  const remote = bare()
  expect(await who.versions.publishPreview(remote)).toMatchObject({ branch: 'main', versions: 1, tests: ['Aplica cupom', 'Vê o total'], flows: ['Aplicar cupom'], screens: ['Carrinho'], others: [], unsaved: 0 })
  expect(git(remote, 'for-each-ref')).toBe('')
})
