import { randomUUID } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { branchTree } from '../src/shared/versions'
import { bare, changeTest, diverge, edit, fill, git, ID, open, person, saveAll, see, SITE, starter, team } from './git-people'

vi.setConfig({ testTimeout: 60_000 })

const identity = ['-c', 'user.name=Fora', '-c', 'user.email=fora@exemplo.invalid']
const commit = (dir: string, file: string, text: string | Buffer, message = file) => {
  writeFileSync(join(dir, file), text)
  git(dir, 'add', '-f', file)
  git(dir, ...identity, 'commit', '-q', '-m', message)
}
/** Tem a forma de um token, sem ser de ninguém. */
const token = `ghp_${randomUUID().replaceAll('-', '')}Abcd`
const both = (value: string) => ({ steps: [open, fill(value), see('ok')] })

it('uma versão salva fora daqui com senha ou token não é enviada', async () => {
  const cases: [string, string | Buffer][] = [
    ['.env', 'A=1\n'],
    ['nota.txt', `x\n${token}\n`],
    ['utf16.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(token, 'utf16le')])],
  ]
  for (const [file, text] of cases) {
    const ana = await starter()
    const remote = bare()
    commit(ana.dir, file, text)
    // Apagar depois não tira o valor do histórico.
    git(ana.dir, 'rm', '-q', '--cached', file)
    git(ana.dir, ...identity, 'commit', '-q', '-m', 'Tira')
    await expect(ana.versions.publish(remote)).rejects.toThrow(/Nada foi enviado/)
    expect(git(remote, 'for-each-ref')).toBe('')
    expect(git(ana.dir, 'remote')).toBe('')
  }
  const { ana } = await team()
  git(ana.dir, ...identity, 'commit', '-q', '--allow-empty', '-m', `Usa ${token}`)
  await expect(ana.versions.sync()).rejects.toThrow(/mensagem da versão/)
})

it('um segredo do projeto é reconhecido mesmo escrito com aspas e barras', async () => {
  const ana = await starter()
  const value = `a"b\\c${randomUUID().slice(0, 8)}`
  edit(ana, (all) => ({ ...all, data: [{ name: 'CHAVE', value, secret: true }] }))
  await saveAll(ana, 'Dado')
  writeFileSync(join(ana.dir, 'solto.json'), JSON.stringify({ value }))
  await expect(saveAll(ana)).rejects.toThrow(/valor de CHAVE/)
})

it('a configuração do repositório não executa um programa', async () => {
  const cases = ['filter.x.clean', 'filter.x.smudge', 'core.sshCommand', 'remote.origin.uploadpack', 'merge.x.driver', 'credential.helper']
  const { ana } = await team()
  const proof = join(ana.home, 'executou')
  const script = join(ana.home, 'programa.sh')
  writeFileSync(script, `#!/bin/sh\ntouch '${proof}'\ncat\n`)
  chmodSync(script, 0o755)
  writeFileSync(join(ana.dir, '.git', 'info', 'attributes'), '* filter=x\n')
  for (const key of cases) {
    git(ana.dir, 'config', '--local', key, script)
    expect(await ana.versions.refresh()).toMatchObject({ state: 'fora', reason: expect.stringContaining(key.toLowerCase()) })
    await expect(ana.versions.sync()).rejects.toThrow(/executar um programa/)
    git(ana.dir, 'config', '--local', '--unset', key)
  }
  // Por um arquivo incluído, também.
  writeFileSync(join(ana.home, 'outra'), `[core]\n\tsshCommand = ${script}\n`)
  git(ana.dir, 'config', '--local', 'include.path', join(ana.home, 'outra'))
  expect((await ana.versions.refresh())!.state).toBe('fora')
  git(ana.dir, 'config', '--local', '--unset', 'include.path')

  for (const hook of ['post-checkout', 'pre-commit', 'post-commit', 'pre-push', 'post-merge']) writeFileSync(join(ana.dir, '.git', 'hooks', hook), readFileSync(script), { mode: 0o755 })
  await ana.versions.createBranch('outra')
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['x'] }))
  await saveAll(ana)
  await ana.versions.sync()
  expect(existsSync(proof)).toBe(false)
})

it('o que chega não passa por cima de um arquivo que só existe aqui', async () => {
  const { ana, bia } = await team()
  commit(bia.dir, '.env', 'DE=bia\n')
  git(bia.dir, 'push', '-q')
  git(bia.dir, 'switch', '-q', '-c', 'lateral')
  git(bia.dir, 'push', '-q', '-u', 'origin', 'lateral')
  writeFileSync(join(ana.dir, '.env'), 'DE=ana\n')
  await expect(ana.versions.sync()).rejects.toThrow(/\.env existe só neste computador/)
  await expect(ana.versions.switchTo('lateral', true)).rejects.toThrow(/\.env existe só neste computador/)
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['x'] }))
  await saveAll(ana)
  await expect(ana.versions.sync()).rejects.toThrow(/\.env existe só neste computador/)
  expect(readFileSync(join(ana.dir, '.env'), 'utf8')).toBe('DE=ana\n')
  expect(existsSync(join(ana.dir, '.git', 'MERGE_HEAD'))).toBe(false)
})

it('um atalho para fora do projeto não é recebido', async () => {
  const { ana, bia } = await team()
  mkdirSync(join(bia.dir, 'tests'), { recursive: true })
  symlinkSync(bia.home, join(bia.dir, 'tests', 'fora'))
  git(bia.dir, 'add', 'tests/fora')
  git(bia.dir, 'commit', '-q', '-m', 'Atalho')
  git(bia.dir, 'push', '-q')
  await expect(ana.versions.sync()).rejects.toThrow(/atalho/)
  expect(existsSync(join(ana.dir, 'tests', 'fora'))).toBe(false)
})

it('descartar não acaba com um projeto que ainda não tem versão', async () => {
  const ana = person('ana')
  ana.projects.create({ name: 'Loja', dir: ana.dir, site: SITE, copy: false, login: null, workflow: false })
  await ana.versions.refresh()
  await ana.versions.start()
  const keys = (await ana.versions.changes()).map(({ key }) => key)
  await expect(ana.versions.discard(keys)).rejects.toThrow(/Ainda não há uma versão/)
  expect(existsSync(join(ana.dir, '.sentinelqa', 'projeto.json'))).toBe(true)
})

it('depois de uma queda no meio da junção, o que a pessoa mexeu tem cópia e volta', async () => {
  const { ana, bia } = await team()
  commit(ana.dir, 'notas.md', 'antes\n')
  await diverge(
    ana,
    bia,
    () => changeTest(ana, ID.apply, (item) => ({ ...item, ...both('ANA') })),
    () => changeTest(bia, ID.total, (item) => ({ ...item, ...both('BIA') })),
  )
  git(ana.dir, 'fetch', '-q')
  const [mine, theirs] = [git(ana.dir, 'rev-parse', 'HEAD'), git(ana.dir, 'rev-parse', 'origin/main')]
  writeFileSync(join(ana.dir, '.git', 'sentinelqa-juncao'), JSON.stringify({ mine, theirs, before: [] }))
  git(ana.dir, 'merge', '--no-commit', '--no-ff', '-q', 'origin/main')
  writeFileSync(join(ana.dir, 'novo.txt'), 'da pessoa\n')
  writeFileSync(join(ana.dir, 'notas.md'), 'editada\n')

  // Outro programa segura a pasta: a marca fica, e a tela não culpa quem está de fora.
  writeFileSync(join(ana.dir, '.git', 'index.lock'), '')
  expect(await ana.versions.refresh()).toMatchObject({ state: 'ocupado', reason: expect.stringContaining('ainda não pôde ser desfeita') })
  rmSync(join(ana.dir, '.git', 'index.lock'))

  const view = (await ana.versions.refresh())!
  expect(view.state).toBe('pronto')
  expect(git(ana.dir, 'rev-parse', 'HEAD')).toBe(mine)
  expect(existsSync(join(ana.dir, '.git', 'MERGE_HEAD'))).toBe(false)
  expect(readFileSync(join(ana.dir, 'novo.txt'), 'utf8')).toBe('da pessoa\n')
  const kept = ana.versions.discarded()
  expect(kept[0]!.names).toEqual(['Junção interrompida'])
  const copy = join(ana.home, 'descartes')
  const [project] = readdirSync(copy)
  expect(readFileSync(join(copy, project!, kept[0]!.id, 'arquivos', 'notas.md'), 'utf8')).toBe('editada\n')
})

it('um teste que começa durante a busca impede a junção', async () => {
  const { ana, bia } = await team()
  changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['x'] }))
  await saveAll(bia)
  await bia.versions.sync()
  const head = git(ana.dir, 'rev-parse', 'HEAD')
  const running = ana.versions.sync()
  await vi.waitFor(() => expect(ana.versions.active).toBe(true), { timeout: 5000, interval: 1 })
  ana.busy.reason = 'Espere o teste terminar.'
  await expect(running).rejects.toThrow('Espere o teste terminar.')
  expect(git(ana.dir, 'rev-parse', 'HEAD')).toBe(head)
})

it('trocar por uma versão antiga guarda a mudança que não foi salva', async () => {
  const ana = await starter()
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['pendente'] }))
  const id = ana.store.project!.tests().find((item) => ana.store.project!.uidOf(item.id) === ID.apply)!.id
  await ana.versions.keepTest(id)
  expect(ana.versions.discarded()).toMatchObject([{ names: ['Aplica cupom'], branch: 'main' }])
})

it('centenas de branches são organizadas sem travar', () => {
  const commits = Array.from({ length: 20_000 }, (_, index) => ({ sha: `c${index}`, at: 1_000_000 - index, parents: index < 19_999 ? [`c${index + 1}`] : [] }))
  const branches = Array.from({ length: 300 }, (_, index) => ({ name: index ? `b${index}` : 'main', tip: `c${index * 7}` }))
  const start = performance.now()
  const tree = branchTree(commits, branches, new Map(), new Set())
  expect(performance.now() - start).toBeLessThan(1500)
  expect(tree.find(({ name }) => name === 'b1')).toMatchObject({ parent: 'main', behind: 7, ahead: 0 })
})
