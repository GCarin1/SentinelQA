import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { ProjectContent } from '../src/shared/project'
import type { LeafStep } from '../src/shared/steps'
import type { Choice } from '../src/shared/versions'
import {
  addTests, APPLY, changeTest, content, COUPON, diverge, edit, element, files, fill, ID, on, open, removeTest, saveAll, see,
  snapshot, sound, team, test, testOf, type Person,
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

it('suítes e ambientes que só diferem na escrita ficam os dois, e nenhum arquivo é danificado', async () => {
  const suite = (name: string) => (who: Person) => edit(who, (now) => ({ ...now, suites: [...now.suites, { id: uid(), name, goal: 'fumaca', tags: ['x'] }] }))
  const place = (name: string, site: string) => (who: Person) => edit(who, (now) => ({ ...now, environments: [...now.environments, { name, site, api: '', data: [] }] }))
  const { ana, bia } = await team()
  await diverge(
    ana,
    bia,
    () => (suite('Fumaça  A')(ana), place('Homologação', 'http://a.test')(ana)),
    () => (suite('Fumaca A')(bia), place('homologação', 'http://b.test')(bia)),
  )
  expect(await ana.versions.sync()).not.toBe('conflito')
  const { damaged, content: { suites, environments } } = content(ana)
  expect(damaged).toEqual([])
  expect(suites.filter(({ name }) => /^Fuma/.test(name))).toHaveLength(2)
  expect(environments.filter(({ name }) => /^homologação/i.test(name))).toHaveLength(2)
})

it('um teste novo continua na lista quando o fluxo que ele usa ganhou um parâmetro do outro lado', async () => {
  const { ana, bia } = await team()
  await diverge(
    ana,
    bia,
    () => addTests(ana, test(uid(), 'Usa o fluxo', [open, { action: 'usar', method: 'Aplicar cupom', values: { codigo: 'Z' } }])),
    () => edit(bia, (now) => ({ ...now, methods: now.methods.map((item) => ({ ...item, params: ['codigo', 'loja'], steps: [...item.steps, fill('<loja>')] })) })),
  )
  await ana.versions.sync()
  const kept = content(ana).content.tests.find(({ name }) => name === 'Usa o fluxo')
  expect(kept?.steps[1]).toMatchObject({ values: { codigo: 'Z', loja: '' } })
})
