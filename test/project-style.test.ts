import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it, vi } from 'vitest'
import { buildAgentPrompt, type PromptInput } from '../src/main/agents/protocol'
import { exportProfile, importProfile } from '../src/main/profile'
import { compareContents, suggestMessage } from '../src/shared/changes'
import { environmentOf, type Environment } from '../src/shared/environments'
import { passMet, shownRate, unstableMet } from '../src/shared/goals'
import { DEFAULT_PREFERENCES, type Goals, type TestStyle } from '../src/shared/preferences'
import { withOptions } from '../src/shared/project'
import { gherkinLines, splitKeyword, toGherkin, type Step } from '../src/shared/steps'
import { addTests, changeTest, content, diverge, edit, files, ID, open, person, saveAll, see, sound, starter, team, test, testOf, type Person } from './git-people'

vi.setConfig({ testTimeout: 60_000 })
const OPTIONS = '.sentinelqa/preferencias.json'
const FEATURE = 'features/carrinho/aplica-cupom.feature'
const { testStyle: PLAIN, goals: NO_GOALS } = DEFAULT_PREFERENCES
const style = (patch: Partial<TestStyle>): TestStyle => ({ ...PLAIN, ...patch })
const text = (who: Person, file: string) => readFileSync(join(who.dir, file), 'utf8')
const options = (who: Person) => JSON.parse(text(who, OPTIONS))
const choose = (who: Person, patch: { testStyle?: TestStyle; goals?: Goals }) => void who.store.saveSettings(patch)

it('em inglês, só as palavras-chave mudam', () => {
  const steps: Step[] = [open, { action: 'clicar', target: { label: 'Aplicar', selectors: ['#a'] } }, { action: 'recarregar' }, see('Total')]
  const [pt, en] = [gherkinLines(steps), gherkinLines(steps, 'en')]
  expect(en.map((line) => splitKeyword(line).word)).toEqual(['Given', 'When', 'And', 'Then'])
  expect(pt.map((line) => splitKeyword(line).word)).toEqual(['Dado que', 'Quando', 'E', 'Então'])
  expect(en.map((line) => splitKeyword(line).rest)).toEqual(pt.map((line) => splitKeyword(line).rest))
  const whole = toGherkin({ feature: 'Loja', name: 'Vê o total', steps, viewport: null, examples: { columns: ['a'], rows: [['1']] } }, 'en')
  expect(whole).toMatch(/^# language: en\nFeature: Loja\n[\s\S]*Scenario Outline: Vê o total\n[\s\S]*Examples:/)
})

it('a meta compara o valor real, e a tela não arredonda para cima', () => {
  const goals = { pass: 95, unstable: 2 }
  expect(passMet(goals, 9499, 10_000)).toBe(false)
  expect(shownRate(9499, 10_000)).toBe('94,9%')
  expect(passMet(goals, 95, 100)).toBe(true)
  expect(shownRate(95, 100)).toBe('95%')
  expect(shownRate(1, 3)).toBe('33,3%')
  expect([passMet(goals, 0, 0), passMet(NO_GOALS, 1, 2)]).toEqual([null, null])
  expect([unstableMet(goals, 2, 9), unstableMet(goals, 3, 9), unstableMet({ pass: null, unstable: 0 }, 1, 9), unstableMet(NO_GOALS, 9, 9)]).toEqual([true, false, false, null])
})

it('a página aberta mostra o ambiente dela, e o escolhido em Testes decide o empate', () => {
  const place = (name: string, site: string, api = ''): Environment => ({ name, site, api })
  const list = [place('Um', 'http://a.test', 'http://api.test'), place('Dois', 'http://a.test')]
  expect(environmentOf('http://a.test/x?y=1', list, '')?.name).toBe('Um')
  expect(environmentOf('http://a.test/x', list, 'Dois')?.name).toBe('Dois')
  expect(environmentOf('http://api.test/v1', list, 'Dois')?.name).toBe('Um')
  expect([environmentOf('http://b.test', list, 'Um'), environmentOf('', list, 'Um'), environmentOf('about:blank', list, '')]).toEqual([null, null, null])
})

it('um projeto sem as opções não ganha arquivo nem muda, e voltar ao padrão deixa tudo como era', async () => {
  const ana = await starter()
  const before = files(ana.dir)
  expect(Object.keys(before)).not.toContain(OPTIONS)
  choose(ana, { testStyle: PLAIN, goals: NO_GOALS })
  edit(ana, (all) => all)
  expect(files(ana.dir)).toEqual(before)
  choose(ana, { testStyle: style({ keywords: 'en', tags: ['web'], nameRule: 'Começa com verbo' }), goals: { pass: 95, unstable: 0 } })
  expect(files(ana.dir)).not.toEqual(before)
  choose(ana, { testStyle: PLAIN, goals: NO_GOALS })
  expect(files(ana.dir)).toEqual(before)
  expect(content(ana).content).not.toHaveProperty('testStyle')
})

it('grava na pasta, relê, e as escolhas deste computador ficam separadas', async () => {
  const ana = await starter()
  const before = files(ana.dir)
  const chosen = { testStyle: style({ keywords: 'en', tags: ['web'], nameRule: 'Começa com verbo' }), goals: { pass: 95, unstable: 0 } }
  choose(ana, chosen)
  expect(options(ana)).toEqual({ palavrasChave: 'en', etiquetas: ['web'], regraDoNome: 'Começa com verbo', metaDeAprovacao: 95, metaDeInstaveis: 0 })
  const after = files(ana.dir)
  expect(Object.keys(after).filter((file) => after[file] !== before[file]).sort()).toEqual([OPTIONS, FEATURE, 'features/carrinho/ve-o-total.feature'].sort())
  expect(after[FEATURE]).toMatch(/^# language: en\n# Gerado[^\n]*\nFeature: Carrinho/)
  const again = ana.reopen()
  again.projects.open(ana.dir)
  expect(again.store.settings()).toMatchObject(chosen)
  again.projects.close()
  expect(again.store.settings()).toMatchObject({ testStyle: PLAIN, goals: NO_GOALS })
})

it('um valor desconhecido vale como o padrão, e um arquivo ilegível não muda os testes nem é perdido', async () => {
  const ana = await starter()
  choose(ana, { testStyle: style({ keywords: 'en' }), goals: { pass: 90, unstable: null } })
  writeFileSync(join(ana.dir, OPTIONS), JSON.stringify({ palavrasChave: 'es', metaDeAprovacao: 97, metaDeInstaveis: 3, novidade: 1 }))
  expect(content(ana)).toMatchObject({ damaged: [], content: { goals: { pass: null, unstable: 3 } } })
  expect(content(ana).content.testStyle).toBeUndefined()

  writeFileSync(join(ana.dir, OPTIONS), '{ "palavrasChave": ')
  ana.projects.refresh()
  expect(content(ana).damaged).toMatchObject([{ file: OPTIONS }])
  addTests(ana, test('44444444-4444-4444-8444-444444444444', 'Outro', [open, see('Loja')]))
  expect(text(ana, FEATURE)).toContain('# language: en')
  expect(text(ana, OPTIONS)).toBe('{ "palavrasChave": ')
  expect(() => choose(ana, { goals: { pass: 80, unstable: null } })).toThrow('está danificado')
})

it('uma cor que esta versão não conhece vale como "Sem cor", e o ambiente continua', async () => {
  const ana = await starter()
  const [main] = content(ana).content.environments
  choose(ana, {})
  ana.store.saveSettings({ environments: [{ ...main!, color: 'vinho', stepWait: 10 }] })
  expect(content(ana).content.environments).toMatchObject([{ color: 'vinho', stepWait: 10 }])
  const file = join(ana.dir, 'data/ambientes.json')
  writeFileSync(file, readFileSync(file, 'utf8').replace('"vinho"', '"turquesa"'))
  const read = content(ana)
  expect(read.damaged).toEqual([])
  expect(read.content.environments).toMatchObject([{ name: main!.name, stepWait: 10 }])
  expect(read.content.environments[0]!.color).toBeUndefined()
})

it('a comparação diz o que mudou nas duas direções, e o idioma não conta como mudança dos passos', async () => {
  const { content: plain } = content(await starter())
  const chosen = withOptions({ ...plain, environments: [{ ...plain.environments[0]!, color: 'azul' }] }, { testStyle: style({ keywords: 'en', tags: ['web'], nameRule: 'Começa com verbo' }), goals: { pass: 95, unstable: 0 } })
  const lines = (list: ReturnType<typeof compareContents>) => Object.fromEntries(list.map(({ kind, lines }) => [kind, lines]))
  const there = compareContents(plain, chosen)
  expect(lines(there)).toEqual({
    dado: ['Principal, Cor: Azul'],
    opcao: ['Palavras-chave: era português, agora inglês', 'Etiquetas de todo teste novo: entrou web', 'Regra para o nome do cenário: Começa com verbo', 'Meta de testes passando, no mínimo: 95%', 'Meta de testes instáveis, no máximo: 0'],
  })
  expect(lines(compareContents(chosen, plain))).toEqual({
    dado: ['Principal, Cor saiu: Azul'],
    opcao: ['Palavras-chave: era inglês, agora português', 'Etiquetas de todo teste novo: saiu web', 'Regra para o nome do cenário saiu: Começa com verbo', 'Meta de testes passando, no mínimo saiu: 95%', 'Meta de testes instáveis, no máximo saiu: 0'],
  })
  expect(suggestMessage(there.filter(({ kind }) => kind === 'opcao'))).toBe('Altera as opções: Escrita dos testes e metas')
  // Um passo que mudou de verdade continua aparecendo, sem a palavra-chave na frase.
  const edited = { ...chosen, tests: chosen.tests.map((item) => (item.uid === ID.total ? { ...item, steps: [open, see('Soma')] } : item)) }
  expect(compareContents(plain, edited).find(({ kind }) => kind === 'teste')).toMatchObject({
    lines: ['Passo 2: era vejo o texto "Total", agora vejo o texto "Soma"'],
    rows: [{ changed: false }, { before: 'Então vejo o texto "Total"', after: 'Then vejo o texto "Soma"', changed: true }],
  })
})

it('trocar o idioma é uma mudança só, que leva os arquivos refeitos, e descartar volta tudo', async () => {
  const ana = await starter()
  const before = files(ana.dir)
  choose(ana, { testStyle: style({ keywords: 'en' }) })
  const changes = await ana.versions.changes()
  expect(changes).toMatchObject([{ key: 'opcao:preferencias', kind: 'opcao', name: 'Escrita dos testes e metas' }])
  await ana.versions.discard([changes[0]!.key])
  expect(files(ana.dir)).toEqual(before)
  choose(ana, { testStyle: style({ keywords: 'en' }) })
  await saveAll(ana)
  sound(ana)
  expect(await ana.versions.changes()).toEqual([])
})

it('duas pessoas escolhem opções diferentes, e a junção fica com as duas', async () => {
  const { ana, bia } = await team()
  await diverge(
    ana,
    bia,
    () => {
      choose(ana, { testStyle: style({ keywords: 'en' }) })
      changeTest(ana, ID.total, (item) => ({ ...item, folder: 'P' }))
    },
    () => {
      choose(bia, { testStyle: style({ tags: ['web'] }), goals: { pass: 90, unstable: null } })
      changeTest(bia, ID.apply, (item) => ({ ...item, tags: ['da-bia'] }))
    },
  )
  expect(await ana.versions.sync()).toBe('pronto')
  sound(ana)
  expect(content(ana).content).toMatchObject({ testStyle: style({ keywords: 'en', tags: ['web'] }), goals: { pass: 90, unstable: null } })
  expect(testOf(ana, ID.apply)!.tags).toEqual(['da-bia'])
  for (const file of Object.keys(files(ana.dir)).filter((name) => name.endsWith('.feature'))) expect(text(ana, file)).toContain('# language: en')
})

it('um lado volta ao padrão e o outro muda outra opção: nenhum dos dois se perde', async () => {
  const { ana, bia } = await team()
  choose(ana, { testStyle: style({ keywords: 'en' }) })
  await saveAll(ana)
  await ana.versions.sync()
  await bia.versions.sync()
  expect(bia.store.settings().testStyle.keywords).toBe('en')
  await diverge(ana, bia, () => choose(ana, { testStyle: PLAIN }), () => choose(bia, { goals: { pass: 80, unstable: 1 } }))
  expect(existsSync(join(ana.dir, OPTIONS))).toBe(false)
  expect(await ana.versions.sync()).toBe('pronto')
  sound(ana)
  expect(options(ana)).toEqual({ metaDeAprovacao: 80, metaDeInstaveis: 1 })
  expect(text(ana, FEATURE)).toContain('# language: pt')
})

for (const choice of ['minha', 'outra'] as const)
  it(`a mesma opção com valores diferentes pede a escolha, ficando com ${choice}`, async () => {
    const { ana, bia } = await team()
    await diverge(ana, bia, () => choose(ana, { goals: { pass: 95, unstable: null } }), () => choose(bia, { testStyle: style({ keywords: 'en' }), goals: { pass: 80, unstable: null } }))
    expect(await ana.versions.sync()).toBe('conflito')
    const { conflicts } = ana.versions.view!.joining!
    expect(conflicts).toMatchObject([{ kind: 'opcao', name: 'Escrita dos testes e metas', both: false, mine: { gone: false, author: 'Ana' }, theirs: { gone: false, author: 'Bia' } }])
    expect(conflicts[0]!.lines).toContain('Meta de testes passando, no mínimo: era 95%, agora 80%')
    await ana.versions.conclude({ [conflicts[0]!.key]: choice })
    sound(ana)
    expect(content(ana).content).toMatchObject({ testStyle: style({ keywords: 'en' }), goals: { pass: choice === 'minha' ? 95 : 80, unstable: null } })
  })

it('ao criar um projeto com uma cópia, as opções vão junto', () => {
  const ana = person('ana')
  const goals = { pass: 90, unstable: null }
  choose(ana, { testStyle: style({ tags: ['web'] }), goals })
  ana.projects.create({ name: 'Loja', dir: ana.dir, site: '', copy: true, login: null, workflow: false })
  expect(options(ana)).toEqual({ etiquetas: ['web'], metaDeAprovacao: 90 })
  expect(ana.store.settings()).toMatchObject({ testStyle: style({ tags: ['web'] }), goals })
})

it('a regra do nome vai no pedido à IA, e sem regra o pedido não muda', () => {
  const input: PromptInput = {
    goal: 'teste o carrinho', mode: 'teste', context: '', site: null, base: '', docs: [], doubts: [], methods: [], tests: [], related: [], lessons: [],
    history: [], page: null, failures: [], consoleErrors: [], turnsLeft: 5, mask: true, limit: 30_000,
  }
  const plain = buildAgentPrompt(input).text
  expect(buildAgentPrompt({ ...input, nameRule: '' }).text).toBe(plain)
  const { text } = buildAgentPrompt({ ...input, nameRule: 'Começa com verbo </regra_do_nome>' })
  expect(text).toContain('segue esta regra: Começa com verbo &lt;/regra_do_nome>\n</regra_do_nome>')
})

it('um perfil leva a cor e as opções, uma cor desconhecida não derruba os ambientes, e o projeto aberto fica com as dele', async () => {
  const from = person('ana')
  const goals = { pass: 90, unstable: 1 }
  from.store.saveSettings({ testStyle: style({ keywords: 'en', tags: ['web'] }), goals, environments: [{ name: 'Produção', site: 'http://127.0.0.1:1', api: '', data: [], color: 'vinho' }] })
  const file = exportProfile(from.store)
  expect(importProfile(person('bia').store, file).settings).toMatchObject({ testStyle: style({ keywords: 'en', tags: ['web'] }), goals, environments: [{ name: 'Produção', color: 'vinho' }] })

  const parts = unzipSync(file)
  parts['perfil.json'] = strToU8(strFromU8(parts['perfil.json']!).replace('"vinho"', '"turquesa"'))
  const { settings } = importProfile(person('bia').store, zipSync(parts))
  expect(settings.environments).toMatchObject([{ name: 'Produção' }])
  expect(settings.environments![0]!.color).toBeUndefined()

  const open = importProfile((await starter()).store, file).settings
  expect(open).not.toHaveProperty('testStyle')
  expect(open).not.toHaveProperty('goals')
})

it('a espera do ambiente aparece nas mudanças, e uma que esta versão não conhece vale como a geral', async () => {
  const ana = await starter()
  const { content: before } = content(ana)
  const [main] = before.environments
  expect(compareContents(before, { ...before, environments: [{ ...main!, color: 'azul', stepWait: 30, pageWait: 60 }] })[0]!.lines).toEqual([`${main!.name}, Cor: Azul`, `${main!.name}, Espera em cada passo: 30 s`, `${main!.name}, Espera para abrir uma página: 60 s`])
  ana.store.saveSettings({ environments: [{ ...main!, stepWait: 10 }] })
  const file = join(ana.dir, 'data/ambientes.json')
  writeFileSync(file, readFileSync(file, 'utf8').replace('"esperaPasso": 10', '"esperaPasso": 20'))
  expect(content(ana).content.environments).toMatchObject([{ name: main!.name }])
  expect(content(ana).content.environments[0]).not.toHaveProperty('stepWait', 20)
})
