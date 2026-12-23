import { randomUUID } from 'node:crypto'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { findGit } from '../src/main/git'
import type { ProjectContent } from '../src/shared/project'
import type { LeafStep } from '../src/shared/steps'
import type { Choice } from '../src/shared/versions'
import {
  addTests, APPLY, bare, changeTest, content, COUPON, diverge, edit, element, files, fill, git, ID, on, open, person, removeTest, root, saveAll, see,
  snapshot, sound, starter, team, test, testOf, type Person,
} from './git-people'

vi.setConfig({ testTimeout: 90_000 })
const real = process.env['SENTINELQA_GIT']
const restore = () => {
  if (real === undefined) delete process.env['SENTINELQA_GIT']
  else process.env['SENTINELQA_GIT'] = real
}
afterEach(() => {
  vi.useRealTimers()
  restore()
})

const uid = () => randomUUID()
const conflicts = (who: Person) => who.versions.view!.joining!.conflicts
/** A mesma escolha em todos os conflitos. */
const all = (who: Person, choice: Choice) => Object.fromEntries(conflicts(who).map(({ key }) => [key, choice]))
const steps = (who: Person, id: string) => testOf(who, id)!.steps
const inHead = (dir: string) => git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean)
const staged = (dir: string) => git(dir, 'diff', '--cached', '--name-only')
const remoteRefs = (remote: string) => git(remote, 'for-each-ref', '--format=%(refname) %(objectname)')

// ---- salvar uma versão

it('salva só o escolhido, mesmo com outra coisa já no índice', async () => {
  const who = await starter()
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['escolhido'] }))
  changeTest(who, ID.total, (item) => ({ ...item, tags: ['fica'] }))
  writeFileSync(join(who.dir, 'nota.txt'), 'preparada por fora')
  writeFileSync(join(who.dir, 'chave.txt'), `ghp_${'a'.repeat(36)}`)
  git(who.dir, 'add', 'nota.txt', 'chave.txt')
  const other = files(who.dir)

  await who.versions.save([`teste:${ID.apply}`], 'Só um')
  const saved = inHead(who.dir)
  expect(saved.length).toBeGreaterThan(0)
  expect(saved.filter((path) => !/aplica-cupom|1111/.test(path))).toEqual([])
  expect(git(who.dir, 'log', '-1', '--format=%s')).toBe('Só um')
  expect(files(who.dir)).toEqual(other)
  expect((await who.versions.changes()).map(({ key }) => key).sort()).toEqual(['arquivo:chave.txt', 'arquivo:nota.txt', `teste:${ID.total}`])
})

it('não deixa salvar um item sem aquilo de que ele depende', async () => {
  const who = await starter()
  const freight = element('el-frete', 'Frete', 'textbox', 'rotulo=Frete')
  const id = uid()
  edit(who, (old) => ({
    ...old,
    screens: [...old.screens, { id: 'tela-frete', name: 'Frete', url: '/frete', elements: [freight] }],
    tests: [...old.tests, test(id, 'Calcula o frete', [open, fill('1', on(freight))])],
  }))
  const changes = await who.versions.changes()
  expect(changes.find(({ key }) => key === `teste:${id}`)!.needs).toContain('tela:tela-frete')
  const before = snapshot(who.dir)
  await expect(who.versions.save([`teste:${id}`], 'sem a tela')).rejects.toThrow()
  expect(snapshot(who.dir)).toEqual(before)
  await expect(who.versions.save([], 'vazia')).rejects.toThrow()
  await expect(who.versions.save(changes.map(({ key }) => key), '   ')).rejects.toThrow()
  expect(snapshot(who.dir)).toEqual(before)
})

// ---- segredos

const shapes = {
  'token do GitHub': { file: 'nota.txt', text: `ghp_${'a'.repeat(36)}` },
  'arquivo de ambiente': { file: 'ambiente/.env.local', text: `VALOR=${'x'.repeat(20)}` },
  'chave privada': { file: 'chave.pem', text: `-----BEGIN ${'RSA PRIVATE'} KEY-----\n${'A'.repeat(64)}\n-----END ${'RSA PRIVATE'} KEY-----` },
}

for (const [label, { file, text }] of Object.entries(shapes))
  it(`recusa salvar um arquivo com segredo (${label}), dizendo qual, sem sujar o índice`, async () => {
    const who = await starter()
    mkdirSync(join(who.dir, 'ambiente'), { recursive: true })
    writeFileSync(join(who.dir, file), text)
    changeTest(who, ID.apply, (item) => ({ ...item, tags: ['junto'] }))
    const before = snapshot(who.dir)
    const error = await saveAll(who).then(() => null, (caught: Error) => caught)
    expect(error?.message).toContain(file.split('/').at(-1)!)
    expect(error?.message).not.toContain(text)
    expect(snapshot(who.dir)).toEqual(before)
    expect(staged(who.dir)).toBe('')
  })

it('não publica em um repositório com conteúdo', async () => {
  const who = await starter()
  const full = bare()
  const seed = join(root, `semente-${uid().slice(0, 8)}`)
  git(root, 'clone', '-q', full, seed)
  git(seed, '-c', 'user.name=a', '-c', 'user.email=a@exemplo.invalid', 'commit', '-q', '--allow-empty', '-m', 'já existe')
  git(seed, 'push', '-q', 'origin', 'HEAD:main')
  const refs = remoteRefs(full)
  await expect(who.versions.publishPreview(full)).rejects.toThrow()
  await expect(who.versions.publish(full)).rejects.toThrow()
  expect(remoteRefs(full)).toBe(refs)
  expect(git(who.dir, 'remote')).toBe('')
})

it('recusa um endereço com senha e não o guarda', async () => {
  const who = await starter()
  const hidden = `zq${uid().slice(0, 8)}`
  const url = new URL('https://git.exemplo.invalid/loja.git')
  url.username = 'ana'
  url.password = hidden
  const error = await who.versions.publish(url.href).then(() => null, (caught: Error) => caught)
  expect(error).not.toBeNull()
  expect(error!.message).not.toContain(hidden)
  await expect(who.versions.publishPreview(url.href)).rejects.toThrow()
  expect(readFileSync(join(who.dir, '.git', 'config'), 'utf8')).not.toContain(hidden)
})

// ---- enviar e receber

it('um envio recusado por haver novidades não força nada', async () => {
  const { ana, bia, remote } = await team()
  addTests(bia, test(uid(), 'Da Bia', [open, see('x')]))
  await saveAll(bia)
  await bia.versions.sync()
  addTests(ana, test(uid(), 'Da Ana', [open, see('x')]))
  await saveAll(ana)
  const [refs, head] = [remoteRefs(remote), git(ana.dir, 'rev-parse', 'HEAD')]
  await expect(ana.versions.send()).rejects.toThrow(/novidades|receb/i)
  expect(remoteRefs(remote)).toBe(refs)
  expect(git(ana.dir, 'rev-parse', 'HEAD')).toBe(head)

  expect(await ana.versions.sync()).toBe('pronto')
  sound(ana)
  expect(content(ana).content.tests.map(({ name }) => name).sort()).toEqual(['Aplica cupom', 'Da Ana', 'Da Bia', 'Vê o total'])
  expect(git(remote, 'rev-parse', 'main')).toBe(git(ana.dir, 'rev-parse', 'HEAD'))
})

it('receber e enviar para no conflito sem enviar, e desistir deixa tudo idêntico', async () => {
  const { ana, bia, remote } = await team()
  await diverge(ana, bia, () => changeTest(ana, ID.apply, (item) => ({ ...item, steps: [open, fill('ANA'), see('ok')] })), () => changeTest(bia, ID.apply, (item) => ({ ...item, steps: [open, fill('BIA'), see('ok')] })))
  const [before, refs] = [snapshot(ana.dir), remoteRefs(remote)]
  expect(await ana.versions.sync()).toBe('conflito')
  expect(remoteRefs(remote)).toBe(refs)
  expect(conflicts(ana)).toMatchObject([{ key: `teste:${ID.apply}`, both: true }])
  // Sem todas as escolhas, nada se conclui.
  await expect(ana.versions.conclude({})).rejects.toThrow()
  await ana.versions.giveUp()
  expect(snapshot(ana.dir)).toEqual(before)
  expect(ana.versions.view!.joining).toBeNull()
  expect(await ana.versions.sync()).toBe('conflito')
  await ana.versions.giveUp()
  expect(snapshot(ana.dir)).toEqual(before)
})

it('com mudanças a salvar no mesmo teste, receber e enviar não as perde', async () => {
  const { ana, bia } = await team()
  changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['bia'] }))
  await saveAll(bia)
  await bia.versions.sync()
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['nao-salvo'] }))
  const before = snapshot(ana.dir)
  await expect(ana.versions.sync()).rejects.toThrow()
  expect(snapshot(ana.dir)).toEqual(before)
  await expect(ana.versions.receive()).rejects.toThrow()
  expect(snapshot(ana.dir)).toEqual(before)
})

// ---- conflitos

const value = (text: string) => ({ action: 'preencher', value: text })

for (const choice of ['minha', 'outra', 'duas'] as const)
  it(`teste em conflito, ficando com ${choice}: o que cada um mudou nas outras partes continua`, async () => {
    const { ana, bia } = await team()
    await diverge(
      ana,
      bia,
      () => changeTest(ana, ID.apply, (item) => ({ ...item, folder: 'Da Ana', steps: [open, fill('ANA'), see('ok')] })),
      () => changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['da-bia'], steps: [open, fill('BIA'), see('ok')] })),
    )
    expect(await ana.versions.sync()).toBe('conflito')
    await ana.versions.conclude(all(ana, choice))
    sound(ana)
    const tests = content(ana).content.tests
    const kept = testOf(ana, ID.apply)!
    if (choice === 'duas') {
      expect(kept).toMatchObject({ name: 'Aplica cupom', tags: ['da-bia'], steps: [{}, value('BIA'), {}] })
      expect(tests).toHaveLength(3)
      const copy = tests.find((item) => ![ID.apply, ID.total].includes(item.uid))!
      expect(copy).toMatchObject({ folder: 'Da Ana', steps: [{}, value('ANA'), {}] })
      expect(copy.name).not.toBe('Aplica cupom')
    } else {
      expect(tests).toHaveLength(2)
      expect(kept).toMatchObject({ folder: 'Da Ana', tags: ['da-bia'], steps: [{}, value(choice === 'minha' ? 'ANA' : 'BIA'), {}] })
    }
    // O que chega ao outro computador é o mesmo.
    expect(await ana.versions.sync()).toBe('pronto')
    expect(await bia.versions.sync()).toBe('pronto')
    sound(bia)
    expect(content(bia).content.tests).toEqual(tests)
  })

it('mudanças em partes diferentes do mesmo teste se juntam sozinhas', async () => {
  const { ana, bia } = await team()
  await diverge(ana, bia, () => changeTest(ana, ID.apply, (item) => ({ ...item, name: 'Cupom da Ana', folder: 'P' })), () => changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['b'], steps: [open, fill('BIA'), see('ok')] })))
  expect(await ana.versions.sync()).toBe('pronto')
  sound(ana)
  expect(testOf(ana, ID.apply)).toMatchObject({ name: 'Cupom da Ana', folder: 'P', tags: ['b'], steps: [{}, value('BIA'), {}] })
})

it('passos diferentes do mesmo teste não somem sem aviso', async () => {
  const { ana, bia } = await team()
  await diverge(ana, bia, () => changeTest(ana, ID.apply, (item) => ({ ...item, steps: [open, fill('ANA'), see('ok')] })), () => changeTest(bia, ID.apply, (item) => ({ ...item, steps: [open, fill('A'), see('BIA')] })))
  if ((await ana.versions.sync()) === 'conflito') await ana.versions.conclude(all(ana, 'duas'))
  sound(ana)
  const text = JSON.stringify(content(ana).content.tests)
  expect(text).toContain('ANA')
  expect(text).toContain('BIA')
})

const flowStep = (text: string) => (old: ProjectContent): ProjectContent => ({ ...old, methods: old.methods.map((method) => ({ ...method, steps: [fill(text), { action: 'clicar', target: on(APPLY) }] })) })

for (const choice of ['minha', 'outra', 'duas'] as const)
  it(`fluxo em conflito, ficando com ${choice}`, async () => {
    const { ana, bia } = await team()
    const uses = uid()
    addTests(ana, test(uses, 'Usa o fluxo', [open, { action: 'usar', method: 'Aplicar cupom', values: { codigo: 'X' } }]))
    await saveAll(ana)
    await ana.versions.sync()
    await bia.versions.sync()
    await diverge(ana, bia, () => edit(ana, flowStep('<codigo>-ana')), () => edit(bia, flowStep('<codigo>-bia')))
    expect(await ana.versions.sync()).toBe('conflito')
    expect(conflicts(ana)).toMatchObject([{ kind: 'fluxo', both: true }])
    await ana.versions.conclude(all(ana, choice))
    sound(ana)
    const { methods } = content(ana).content
    const used = (steps(ana, uses)[1] as { method: string }).method
    const text = JSON.stringify(methods)
    expect(methods.map(({ name }) => name)).toContain(used)
    expect(methods).toHaveLength(choice === 'duas' ? 2 : 1)
    expect(text.includes('<codigo>-ana')).toBe(choice !== 'outra')
    expect(text.includes('<codigo>-bia')).toBe(choice !== 'minha')
  })

const selector = (text: string) => (old: ProjectContent): ProjectContent => ({ ...old, screens: old.screens.map((screen) => ({ ...screen, elements: screen.elements.map((item) => (item.id === COUPON.id ? { ...item, selectors: [text] } : item)) })) })

for (const choice of ['minha', 'outra'] as const)
  it(`tela em conflito, ficando com ${choice}: o elemento que o outro criou continua`, async () => {
    const { ana, bia } = await team()
    const extra = element('el-extra', 'Extra', 'button', '#extra')
    await diverge(ana, bia, () => edit(ana, selector('#ana')), () => edit(bia, (old) => selector('#bia')({ ...old, screens: [{ ...old.screens[0]!, elements: [...old.screens[0]!.elements, extra] }] })))
    expect(await ana.versions.sync()).toBe('conflito')
    expect(conflicts(ana)).toMatchObject([{ kind: 'tela' }])
    await ana.versions.conclude(all(ana, choice))
    sound(ana)
    const [screen] = content(ana).content.screens
    expect(screen!.elements.find(({ id }) => id === COUPON.id)!.selectors).toEqual([choice === 'minha' ? '#ana' : '#bia'])
    expect(screen!.elements.map(({ id }) => id).sort()).toEqual(['el-aplicar', 'el-cupom', 'el-extra'])
  })

for (const choice of ['minha', 'outra', 'duas'] as const)
  it(`arquivo comum em conflito, ficando com ${choice}`, async () => {
    const { ana, bia } = await team()
    await diverge(ana, bia, () => writeFileSync(join(ana.dir, 'nota.txt'), 'texto da ana\n'), () => writeFileSync(join(bia.dir, 'nota.txt'), 'texto da bia\n'))
    expect(await ana.versions.sync()).toBe('conflito')
    expect(conflicts(ana)).toMatchObject([{ kind: 'arquivo' }])
    const before = snapshot(ana.dir)
    if (choice === 'duas' && !conflicts(ana)[0]!.both) {
      await expect(ana.versions.conclude(all(ana, 'duas'))).rejects.toThrow()
      expect(snapshot(ana.dir)).toEqual(before)
      return
    }
    await ana.versions.conclude(all(ana, choice))
    sound(ana)
    const texts = Object.values(files(ana.dir)).join('')
    expect(texts.includes('texto da ana')).toBe(choice !== 'outra')
    expect(texts.includes('texto da bia')).toBe(choice !== 'minha')
  })

for (const [who, label] of [['ana', 'eu apago e o outro muda'], ['bia', 'o outro apaga e eu mudo']] as const)
  for (const choice of ['minha', 'outra'] as const)
    it(`${label}, ficando com ${choice}`, async () => {
      const { ana, bia } = await team()
      const drop = (one: Person) => () => removeTest(one, ID.apply)
      const change = (one: Person) => () => changeTest(one, ID.apply, (item) => ({ ...item, steps: [open, fill('MUDADO'), see('ok')] }))
      await diverge(ana, bia, who === 'ana' ? drop(ana) : change(ana), who === 'bia' ? drop(bia) : change(bia))
      expect(await ana.versions.sync()).toBe('conflito')
      expect(conflicts(ana)).toMatchObject([{ key: `teste:${ID.apply}`, mine: { gone: who === 'ana' }, theirs: { gone: who === 'bia' } }])
      await ana.versions.conclude(all(ana, choice))
      sound(ana)
      const gone = (choice === 'minha') === (who === 'ana')
      expect(testOf(ana, ID.apply) === undefined).toBe(gone)
      if (!gone) expect(steps(ana, ID.apply)[1]).toMatchObject({ value: 'MUDADO' })
      expect(testOf(ana, ID.total)).toBeDefined()
    })

const extraScreen = { id: 'tela-extra', name: 'Extra', url: '/extra', elements: [element('el-so', 'Só', 'button', '#so')] }
const usesExtra = (id: string) => test(id, 'Usa a tela extra', [open, { action: 'clicar', target: on(extraScreen.elements[0]!) }])

for (const side of ['ana', 'bia'] as const)
  it(`${side === 'ana' ? 'eu apago' : 'o outro apaga'} a tela que o outro passou a usar: o teste continua abrindo`, async () => {
    const { ana, bia } = await team()
    edit(ana, (old) => ({ ...old, screens: [...old.screens, extraScreen] }))
    await saveAll(ana)
    await ana.versions.sync()
    await bia.versions.sync()
    const id = uid()
    const drop = (one: Person) => () => edit(one, (old) => ({ ...old, screens: old.screens.filter((screen) => screen.id !== extraScreen.id) }))
    const use = (one: Person) => () => addTests(one, usesExtra(id))
    await diverge(ana, bia, side === 'ana' ? drop(ana) : use(ana), side === 'bia' ? drop(bia) : use(bia))
    if ((await ana.versions.sync()) === 'conflito') await ana.versions.conclude(all(ana, 'outra'))
    sound(ana)
    expect(testOf(ana, id)).toBeDefined()
    expect(content(ana).content.screens.flatMap(({ elements }) => elements.map((item) => item.id))).toContain('el-so')
  })

it('o elemento e o fluxo apagados de um lado voltam quando o outro passou a usá-los', async () => {
  const { ana, bia } = await team()
  const id = uid()
  await diverge(
    ana,
    bia,
    () => edit(ana, (old) => ({ ...old, methods: [], screens: [{ ...old.screens[0]!, elements: [COUPON] }] })),
    () => addTests(bia, test(id, 'Passou a usar', [open, { action: 'clicar', target: on(APPLY) }, { action: 'usar', method: 'Aplicar cupom', values: { codigo: 'X' } }])),
  )
  if ((await ana.versions.sync()) === 'conflito') await ana.versions.conclude(all(ana, 'outra'))
  sound(ana)
  expect(testOf(ana, id)).toBeDefined()
  expect(content(ana).content.methods.map(({ name }) => name)).toContain('Aplicar cupom')
})

it('os dois criam teste, tela e fluxo com o mesmo nome: os dois sobrevivem, cada um com o seu', async () => {
  const { ana, bia } = await team()
  const ids = { ana: uid(), bia: uid() }
  const create = (one: Person, who: 'ana' | 'bia') => () => {
    const button = element(`el-${who}`, 'Botão', 'button', `#${who}`)
    edit(one, (old) => ({
      ...old,
      screens: [...old.screens, { id: `tela-${who}`, name: 'Pagamento', url: `/${who}`, elements: [button] }],
      methods: [...old.methods, { uid: uid(), name: 'Pagar', params: [], steps: [{ action: 'clicar' as const, target: on(button) }, see(who) as LeafStep] }],
      tests: [...old.tests, test(ids[who], 'Paga o pedido', [open, { action: 'usar', method: 'Pagar', values: {} }, { action: 'clicar', target: on(button) }])],
    }))
  }
  await diverge(ana, bia, create(ana, 'ana'), create(bia, 'bia'))
  if ((await ana.versions.sync()) === 'conflito') await ana.versions.conclude(all(ana, 'duas'))
  sound(ana)
  const { methods, screens } = content(ana).content
  expect(screens).toHaveLength(3)
  expect(new Set(screens.map(({ name }) => name.toLowerCase())).size).toBe(3)
  expect(new Set(methods.map(({ name }) => name.toLowerCase())).size).toBe(3)
  for (const who of ['ana', 'bia'] as const) {
    const [, use, click] = steps(ana, ids[who])
    expect(JSON.stringify(methods.find(({ name }) => name === (use as { method: string }).method)!.steps)).toContain(`"${who}"`)
    expect(click).toMatchObject({ target: { element: `el-${who}`, selectors: [`#${who}`] } })
  }
})

it('suítes, ambientes e dados acrescentados dos dois lados ficam todos', async () => {
  const { ana, bia } = await team()
  const add = (one: Person, who: string) => () =>
    edit(one, (old) => ({
      ...old,
      suites: [...old.suites, { id: uid(), name: `Suíte ${who}`, goal: 'outro', tags: ['x'] }],
      environments: [...old.environments, { name: `Ambiente ${who}`, site: 'http://127.0.0.1:1', api: '', data: [] }],
      data: [...old.data, { name: `DADO_${who}`, value: who, secret: false }],
    }))
  await diverge(ana, bia, add(ana, 'ANA'), add(bia, 'BIA'))
  // O .env.example é gerado: não é uma escolha da pessoa.
  expect(await ana.versions.sync()).toBe('pronto')
  sound(ana)
  expect(readFileSync(join(ana.dir, '.env.example'), 'utf8')).not.toContain('<<<<')
  const read = content(ana).content
  expect(read.suites.map(({ name }) => name).sort()).toEqual(['Suíte ANA', 'Suíte BIA'])
  expect(read.environments.map(({ name }) => name)).toEqual(expect.arrayContaining(['Ambiente ANA', 'Ambiente BIA']))
  expect(read.data.map(({ name }) => name).sort()).toEqual(['DADO_ANA', 'DADO_BIA'])
})

const incomingRemovals = {
  'apagou um teste': (who: Person) => removeTest(who, ID.apply),
  'renomeou um teste': (who: Person) => changeTest(who, ID.apply, (item) => ({ ...item, name: 'Cupom com outro nome' })),
}

for (const [label, change] of Object.entries(incomingRemovals))
  it(`o outro ${label} e eu mudei outra coisa: a junção se faz sozinha`, async () => {
    const { ana, bia } = await team()
    await diverge(ana, bia, () => changeTest(ana, ID.total, (item) => ({ ...item, tags: ['a'] })), () => change(bia))
    expect(await ana.versions.sync()).toBe('pronto')
    sound(ana)
    expect(testOf(ana, ID.total)!.tags).toEqual(['a'])
    expect(content(ana).content.tests).toEqual(content(bia).content.tests.map((item) => (item.uid === ID.total ? testOf(ana, ID.total) : item)))
  })

const specOf = (who: Person, name: string) => Object.entries(files(who.dir)).find(([path, text]) => path.endsWith('.spec.ts') && text.includes(name))![0]

for (const side of ['meu', 'do outro'] as const)
  for (const choice of ['minha', 'outra'] as const)
    it(`código mantido à mão do lado ${side} não se perde (escolha ${choice})`, async () => {
      const { ana, bia } = await team()
      const hand = (one: Person) => () => {
        appendFileSync(join(one.dir, specOf(one, 'Aplica cupom')), '// trabalho à mão\n')
        one.projects.keepCode('teste', ID.apply)
      }
      const change = (one: Person) => () => changeTest(one, ID.apply, (item) => ({ ...item, steps: [open, fill('BLOCO'), see('ok')] }))
      await diverge(ana, bia, side === 'meu' ? hand(ana) : change(ana), side === 'do outro' ? hand(bia) : change(bia))
      const joined = await ana.versions.sync()
      if (joined === 'conflito') await ana.versions.conclude(all(ana, choice))
      sound(ana)
      const handChosen = (side === 'meu') === (choice === 'minha')
      // Sem escolha a fazer, ou escolhendo o lado do código, ele tem de continuar no arquivo.
      if (joined === 'pronto' || handChosen) expect(Object.values(files(ana.dir)).join('')).toContain('// trabalho à mão')
    })

it('código alterado à mão e salvo sem passar pelo aplicativo não é apagado pela junção', async () => {
  const { ana, bia } = await team()
  await diverge(
    ana,
    bia,
    () => appendFileSync(join(ana.dir, specOf(ana, 'Aplica cupom')), '// trabalho à mão\n'),
    () => changeTest(bia, ID.apply, (item) => ({ ...item, steps: [open, fill('BLOCO'), see('ok')] })),
  )
  const before = snapshot(ana.dir)
  const joined = await ana.versions.sync().catch(() => 'recusado' as const)
  if (joined === 'recusado') return expect(snapshot(ana.dir).files).toEqual(before.files)
  if (joined === 'conflito') await ana.versions.conclude(all(ana, 'minha'))
  expect(Object.values(files(ana.dir)).join('')).toContain('// trabalho à mão')
})

// ---- falhas no meio

/**
 * Um Git que falha ao gravar a versão, até `allow`. O aplicativo não roda hooks, então a falha vem daqui.
 * Trocar o caminho do Git esquece a junção em andamento: chame antes dela.
 */
async function failingCommit(who: Person, before = ':') {
  const wrapper = join(who.home, 'git-que-falha')
  const flag = join(who.home, 'falhar')
  writeFileSync(flag, '')
  writeFileSync(wrapper, `#!/bin/sh\nfor arg in "$@"; do\n  if [ "$arg" = commit ] && [ -f "${flag}" ]; then ${before}; echo "error: recusado" >&2; exit 1; fi\ndone\nexec "${findGit()!}" "$@"\n`)
  chmodSync(wrapper, 0o755)
  await use(who, wrapper)
  return () => rmSync(flag)
}

/** O caminho do Git é lido quando o projeto é conferido. */
async function use(who: Person, path: string) {
  process.env['SENTINELQA_GIT'] = path
  await who.versions.refresh()
}

it('uma falha ao gravar a junção automática devolve tudo como era', async () => {
  const { ana, bia, remote } = await team()
  await diverge(ana, bia, () => changeTest(ana, ID.total, (item) => ({ ...item, tags: ['a'] })), () => changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['b'] })))
  const [before, refs] = [snapshot(ana.dir), remoteRefs(remote)]
  const allow = await failingCommit(ana)
  await expect(ana.versions.sync()).rejects.toThrow('recusado')
  allow()
  expect(snapshot(ana.dir)).toEqual(before)
  expect(remoteRefs(remote)).toBe(refs)
  expect(await ana.versions.sync()).toBe('pronto')
  sound(ana)
})

it('uma falha ao concluir um conflito devolve tudo como era, e dá para tentar de novo', async () => {
  const { ana, bia } = await team()
  await diverge(ana, bia, () => changeTest(ana, ID.apply, (item) => ({ ...item, name: 'Da Ana' })), () => changeTest(bia, ID.apply, (item) => ({ ...item, name: 'Da Bia' })))
  const before = snapshot(ana.dir)
  const allow = await failingCommit(ana)
  expect(await ana.versions.sync()).toBe('conflito')
  await expect(ana.versions.conclude(all(ana, 'duas'))).rejects.toThrow('recusado')
  allow()
  expect(snapshot(ana.dir)).toEqual(before)
  if (!ana.versions.view!.joining) expect(await ana.versions.sync()).toBe('conflito')
  await ana.versions.conclude(all(ana, 'duas'))
  sound(ana)
  expect(content(ana).content.tests.map(({ name }) => name)).toContain('Da Bia')
})

it('uma falha ao salvar não deixa o índice sujo', async () => {
  const who = await starter()
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['x'] }))
  writeFileSync(join(who.dir, 'novo.txt'), 'arquivo novo')
  const before = snapshot(who.dir)
  const allow = await failingCommit(who)
  await expect(saveAll(who)).rejects.toThrow('recusado')
  allow()
  expect(snapshot(who.dir)).toEqual(before)
})

/** A marca que o aplicativo deixa enquanto junta, copiada no meio de uma junção de verdade. */
async function interrupted(): Promise<{ ana: Person; before: ReturnType<typeof snapshot> }> {
  const { ana, bia } = await team()
  await diverge(ana, bia, () => changeTest(ana, ID.total, (item) => ({ ...item, tags: ['a'] })), () => changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['b'] })))
  const before = snapshot(ana.dir)
  const marker = join(ana.dir, '.git', 'sentinelqa-juncao')
  const saved = join(ana.home, 'marca')
  const allow = await failingCommit(ana, `cp "${marker}" "${saved}"`)
  await expect(ana.versions.sync()).rejects.toThrow('recusado')
  allow()
  expect(existsSync(saved)).toBe(true)
  git(ana.dir, 'merge', '--no-commit', '--no-ff', 'origin/main')
  writeFileSync(marker, readFileSync(saved))
  return { ana, before }
}

it('uma junção interrompida pelo fechamento do aplicativo é desfeita ao abrir', async () => {
  const { ana, before } = await interrupted()
  expect(existsSync(join(ana.dir, '.git', 'MERGE_HEAD'))).toBe(true)
  const again = ana.reopen()
  again.projects.start()
  await again.versions.refresh()
  expect(snapshot(ana.dir)).toEqual(before)
  expect(existsSync(join(ana.dir, '.git', 'sentinelqa-juncao'))).toBe(false)
  expect(again.versions.view!.state).toBe('pronto')
})

it('uma junção que a pessoa começou no terminal não é desfeita', async () => {
  const { ana, bia } = await team()
  await diverge(ana, bia, () => changeTest(ana, ID.total, (item) => ({ ...item, tags: ['a'] })), () => changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['b'] })))
  git(ana.dir, 'fetch', '-q')
  git(ana.dir, 'merge', '--no-commit', '--no-ff', 'origin/main')
  const before = snapshot(ana.dir)
  expect((await ana.versions.refresh())!.state).toBe('ocupado')
  await expect(saveAll(ana)).rejects.toThrow()
  expect(snapshot(ana.dir)).toEqual(before)
})

// ---- estados em que o aplicativo não mexe

/** Nomes das ações que foram aceitas quando deviam ser recusadas. */
async function accepted(actions: Record<string, () => unknown>): Promise<string[]> {
  const done: string[] = []
  for (const [name, action] of Object.entries(actions))
    try {
      await action()
      done.push(name)
    } catch {
      // Recusada, como devia.
    }
  return done
}

it('fora de uma branch, nada que escreva histórico ou envie é aceito', async () => {
  const { ana, remote } = await team()
  git(ana.dir, 'switch', '-q', '--detach')
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['solto'] }))
  await ana.versions.refresh()
  const [head, refs] = [git(ana.dir, 'rev-parse', 'HEAD'), remoteRefs(remote)]
  const done = await accepted({
    sync: () => ana.versions.sync(),
    receber: () => ana.versions.receive(),
    enviar: () => ana.versions.send(),
    trazer: () => ana.versions.bring('main'),
    pullRequest: () => ana.versions.pullRequest(),
    salvar: () => saveAll(ana),
  })
  expect(done).toEqual([])
  expect([git(ana.dir, 'rev-parse', 'HEAD'), remoteRefs(remote)]).toEqual([head, refs])
})

it('dentro de outro repositório, nenhuma ação toca no repositório de fora', async () => {
  const outer = join(root, `fora-${uid().slice(0, 8)}`)
  mkdirSync(outer)
  git(outer, 'init', '-q', '-b', 'main')
  git(outer, '-c', 'user.name=a', '-c', 'user.email=a@exemplo.invalid', 'commit', '-q', '--allow-empty', '-m', 'de fora')
  git(outer, 'branch', 'lado')
  const who = person('dentro')
  who.projects.create({ name: 'Loja', dir: join(outer, 'testes'), site: 'http://127.0.0.1:1', copy: false, login: null, workflow: false })
  await who.versions.refresh()
  const look = () => [git(outer, 'for-each-ref'), git(outer, 'rev-parse', '--abbrev-ref', 'HEAD'), git(outer, 'status', '--porcelain'), readFileSync(join(outer, '.git', 'config'), 'utf8')]
  const before = look()
  const done = await accepted({
    autor: () => who.versions.setAuthor('X', 'x@exemplo.invalid'),
    corrigirOrigem: () => who.versions.setLink('lado', 'origem', 'main'),
    salvar: () => who.versions.save(['arquivo:base'], 'x'),
    publicar: () => who.versions.publish(bare()),
    criarBranch: () => who.versions.createBranch('nova'),
    trocar: () => who.versions.switchTo('lado', true),
  })
  expect({ aceitas: done, fora: look() }).toEqual({ aceitas: [], fora: before })
})

it('com um teste em execução, a pasta não muda', async () => {
  const { ana, bia, remote } = await team()
  await ana.versions.createBranch('lado')
  await ana.versions.switchTo('main', false)
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['guardado'] }))
  const id = await ana.versions.discard([`teste:${ID.apply}`])
  changeTest(bia, ID.total, (item) => ({ ...item, tags: ['b'] }))
  await saveAll(bia)
  await bia.versions.sync()
  await ana.versions.check(true)
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['solto'] }))
  const [before, refs] = [snapshot(ana.dir), remoteRefs(remote)]
  ana.busy.reason = 'Há um teste em execução.'
  const done = await accepted({
    trocar: () => ana.versions.switchTo('lado', true),
    sync: () => ana.versions.sync(),
    receber: () => ana.versions.receive(),
    trazer: () => ana.versions.bring('lado'),
    descartar: () => ana.versions.discard([`teste:${ID.apply}`]),
    restaurar: () => ana.versions.restoreDiscarded(id),
  })
  expect(done).toEqual([])
  expect([snapshot(ana.dir), remoteRefs(remote)]).toEqual([before, refs])
})

// ---- descartar

it('descartar guarda uma cópia e restaurar traz o mudado, o novo e o apagado', async () => {
  const who = await starter()
  const added = uid()
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['mudado'] }))
  addTests(who, test(added, 'Novo', [open, see('n')]))
  removeTest(who, ID.total)
  writeFileSync(join(who.dir, 'nota.txt'), 'novo arquivo')
  writeFileSync(join(who.dir, '.env'), 'QA_AMBIENTE=local')
  const dirty = files(who.dir)
  const keys = (await who.versions.changes()).map(({ key }) => key)
  const id = await who.versions.discard(keys)
  sound(who)
  expect(await who.versions.changes()).toEqual([])
  expect(testOf(who, ID.total)).toBeDefined()
  expect(testOf(who, added)).toBeUndefined()
  expect(readFileSync(join(who.dir, '.env'), 'utf8')).toBe('QA_AMBIENTE=local')
  expect(who.versions.discarded()).toMatchObject([{ id, branch: 'main' }])
  await who.versions.restoreDiscarded(id)
  expect(files(who.dir)).toEqual(dirty)
})

it('descartar um item não toca nos outros', async () => {
  const who = await starter()
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['sai'] }))
  changeTest(who, ID.total, (item) => ({ ...item, tags: ['fica'] }))
  await who.versions.discard([`teste:${ID.apply}`])
  expect(testOf(who, ID.apply)!.tags).toEqual([])
  expect(testOf(who, ID.total)!.tags).toEqual(['fica'])
})

it('restaurar não passa por cima de uma mudança mais nova sem guardar o que cobre', async () => {
  const who = await starter()
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['antiga'] }))
  writeFileSync(join(who.dir, 'nota.txt'), 'texto-antigo')
  const id = await who.versions.discard((await who.versions.changes()).map(({ key }) => key))
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['mais-nova'] }))
  writeFileSync(join(who.dir, 'nota.txt'), 'texto-mais-novo')
  await who.versions.restoreDiscarded(id).catch(() => {})
  // O que estava na pasta continua nela ou em uma cópia recuperável.
  const kept = Object.values(files(who.dir)).join('') + Object.values(files(join(who.home, 'descartes'))).join('')
  expect(kept).toContain('mais-nova')
  expect(kept).toContain('texto-mais-novo')
})

it('a cópia vale por 30 dias e depois é apagada', async () => {
  const who = await starter()
  const mark = `marca-${uid().slice(0, 8)}`
  writeFileSync(join(who.dir, 'nota.txt'), mark)
  await who.versions.discard(['arquivo:nota.txt'])
  const kept = () => Object.values(files(join(who.home, 'descartes'))).join('').includes(mark)
  const now = Date.now()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now + 29 * 86_400_000)
  expect(who.versions.discarded()).toHaveLength(1)
  expect(kept()).toBe(true)
  vi.setSystemTime(now + 31 * 86_400_000)
  expect(who.versions.discarded()).toEqual([])
  expect(kept()).toBe(false)
})

// ---- trocar de branch

it('trocar com mudança pede a escolha, e levar junto não a perde', async () => {
  const who = await starter()
  await who.versions.createBranch('lado')
  await who.versions.switchTo('main', false)
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['solta'] }))
  const before = snapshot(who.dir)
  await expect(who.versions.switchTo('lado', false)).rejects.toThrow()
  expect(snapshot(who.dir)).toEqual(before)
  await who.versions.switchTo('lado', true)
  expect(git(who.dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('lado')
  expect(testOf(who, ID.apply)!.tags).toEqual(['solta'])
})

it('levar uma mudança para uma branch que mudou o mesmo arquivo não perde nenhuma das duas', async () => {
  const who = await starter()
  await who.versions.createBranch('lado')
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['do-lado'] }))
  await saveAll(who, 'No lado')
  await who.versions.switchTo('main', false)
  changeTest(who, ID.apply, (item) => ({ ...item, tags: ['solta'] }))
  await who.versions.switchTo('lado', true).catch(() => {})
  const everywhere = Object.values(files(who.dir)).join('') + git(who.dir, 'log', '--all', '-p') + git(who.dir, 'stash', 'list', '-p')
  expect(everywhere).toContain('solta')
  expect(everywhere).toContain('do-lado')
  expect(content(who).damaged).toEqual([])
  expect(git(who.dir, 'ls-files', '-u')).toBe('')
})

it('cada branch mostra os próprios testes e resultados', async () => {
  const who = await starter()
  const run = (ok: boolean) => {
    const id = who.store.tests().find((item) => item.name === 'Aplica cupom')!.id
    who.store.updateTest(id, { lastRun: { startedAt: '2026-12-23T00:00:00.000Z', durationMs: 1, ok, failedStep: null, message: null, browser: 'chrome' } })
  }
  const result = () => who.store.tests().find((item) => item.name === 'Aplica cupom')!.lastRun?.ok
  run(true)
  await who.versions.createBranch('lado')
  addTests(who, test(uid(), 'Só no lado', [open, see('x')]))
  changeTest(who, ID.apply, (item) => ({ ...item, steps: [open, fill('LADO'), see('ok')] }))
  await saveAll(who)
  run(false)
  await who.versions.switchTo('main', false)
  expect(who.store.tests().map(({ name }) => name)).not.toContain('Só no lado')
  expect(result()).toBe(true)
  await who.versions.switchTo('lado', false)
  expect(who.store.tests().map(({ name }) => name)).toContain('Só no lado')
  expect(result()).toBe(false)
})

// ---- o que é pedido ao Git

/** Um Git que anota o que recebeu antes de chamar o de verdade. */
async function spy(who: Person) {
  const { home } = who
  const log = join(home, 'git.log')
  const wrapper = join(home, 'git-espiao')
  const line = (name: string) => `echo "${name}=\${${name}-ausente}"`
  writeFileSync(wrapper, `#!/bin/sh\n{ echo "ARGS $*"; ${['GCM_INTERACTIVE', 'GIT_TERMINAL_PROMPT', 'GIT_ASKPASS', 'SSH_ASKPASS'].map(line).join('; ')}; echo FIM; } >> "${log}"\nexec "${findGit()!}" "$@"\n`)
  chmodSync(wrapper, 0o755)
  await use(who, wrapper)
  const calls = () => readFileSync(log, 'utf8').split('FIM\n').filter(Boolean)
  return { calls, args: () => calls().map((call) => call.split('\n')[0]!), clear: () => rmSync(log) }
}

it('a conferência automática não pede login, e a pedida pela pessoa permite', async () => {
  const { ana, remote } = await team()
  process.env['GIT_ASKPASS'] = '/bin/false'
  process.env['SSH_ASKPASS'] = '/bin/false'
  const spied = await spy(ana)
  spied.clear()
  const fetches = () => spied.calls().filter((call) => /^ARGS .*\b(fetch|ls-remote|pull)\b/.test(call))
  const refs = remoteRefs(remote)
  try {
    await ana.versions.check(false)
    const automatic = fetches()
    expect(automatic.length).toBeGreaterThan(0)
    for (const call of automatic) {
      expect(call).toContain('GCM_INTERACTIVE=0\n')
      expect(call).toContain('GIT_TERMINAL_PROMPT=0\n')
      expect(call).toMatch(/GIT_ASKPASS=(ausente)?\n/)
      expect(call).toMatch(/SSH_ASKPASS=(ausente)?\n/)
    }
    spied.clear()
    await ana.versions.check(true)
    expect(fetches().length).toBeGreaterThan(0)
    for (const call of fetches()) expect(call).not.toContain('GCM_INTERACTIVE=0\n')
    // Conferir não envia nada.
    expect(spied.args().filter((args) => /\bpush\b/.test(args))).toEqual([])
    expect(remoteRefs(remote)).toBe(refs)
  } finally {
    delete process.env['GIT_ASKPASS']
    delete process.env['SSH_ASKPASS']
  }
})

it('nenhum envio usa força', async () => {
  const { ana, remote } = await team()
  const spied = await spy(ana)
  changeTest(ana, ID.apply, (item) => ({ ...item, tags: ['z'] }))
  await saveAll(ana)
  await ana.versions.sync()
  const pushes = spied.args().filter((args) => /\bpush\b/.test(args))
  expect(pushes.length).toBeGreaterThan(0)
  expect(pushes.filter((args) => /--force|--mirror|--delete| \+| :/.test(args))).toEqual([])
  expect(git(remote, 'rev-parse', 'main')).toBe(git(ana.dir, 'rev-parse', 'HEAD'))
})
