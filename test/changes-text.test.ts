import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { compareContents, merge, needsOf, suggestMessage, type ItemChange } from '../src/shared/changes'
import type { ProjectContent, ProjectTest } from '../src/shared/project'
import type { ScreenElement } from '../src/shared/screens'
import type { Step } from '../src/shared/steps'

const element = (id: string, name: string, ...selectors: string[]): ScreenElement => ({ id, name, kind: 'textbox', selectors, status: null, checkedAt: null })
const COUPON = element('el-cupom', 'Cupom', 'rotulo=Cupom')
const APPLY = element('el-aplicar', 'Aplicar', 'papel=button|Aplicar')
const on = ({ id, name, selectors }: ScreenElement) => ({ label: name, selectors, element: id })
const open: Step = { action: 'abrir', url: 'http://127.0.0.1:1/loja' }
const fill = (value: string, target: Omit<ReturnType<typeof on>, 'element'> & { element?: string } = on(COUPON)): Step => ({ action: 'preencher', target, value })
const see = (value: string): Step => ({ action: 'ver-texto', value })

const test = (steps: Step[] = [open, fill('A'), see('ok')], more: Partial<ProjectTest> = {}): ProjectTest => ({
  uid: 't1',
  feature: 'Loja',
  name: 'Aplica cupom',
  steps,
  examples: null,
  tags: [],
  covers: [],
  viewport: null,
  folder: '',
  createdAt: '2026-12-23T10:00:00.000Z',
  ...more,
})
const content = (more: Partial<ProjectContent> = {}): ProjectContent => ({
  id: 'p',
  name: 'Loja',
  tests: [test()],
  screens: [{ id: 's1', name: 'Carrinho', url: '/loja', elements: [COUPON, APPLY] }],
  methods: [],
  suites: [],
  environments: [],
  data: [],
  login: null,
  ...more,
})
const only = (changes: ItemChange[], kind: string) => {
  const found = changes.filter((change) => change.kind === kind)
  expect(found).toHaveLength(1)
  return found[0]!
}
const compareSteps = (before: Step[], after: Step[]) => only(compareContents(content({ tests: [test(before)] }), content({ tests: [test(after)] })), 'teste')

it('conteúdos iguais não têm mudança', () => {
  expect(compareContents(content(), structuredClone(content()))).toEqual([])
})

it('um passo alterado aparece como mudança daquele passo, com antes e depois', () => {
  const change = compareSteps([open, fill('A'), see('ok')], [open, fill('B'), see('ok')])
  expect(change).toMatchObject({ how: 'alterado', name: 'Aplica cupom' })
  expect(change.lines).toHaveLength(1)
  expect(change.lines[0]).toMatch(/Passo 2/)
  expect(change.lines[0]).toContain('com "A"')
  expect(change.lines[0]).toContain('com "B"')
  const moved = change.rows.filter((row) => row.changed)
  expect(moved).toHaveLength(1)
  expect(moved[0]!.before).toContain('preencho "Cupom" com "A"')
  expect(moved[0]!.after).toContain('preencho "Cupom" com "B"')
})

it('um passo novo e um removido não arrastam os vizinhos', () => {
  const added = compareSteps([open, fill('A'), see('ok')], [open, fill('A'), { action: 'clicar', target: on(APPLY) }, see('ok')])
  expect(added.lines).toHaveLength(1)
  expect(added.lines[0]).toContain('clico em "Aplicar"')
  expect(added.rows.filter((row) => row.changed)).toMatchObject([{ before: null }])

  const removed = compareSteps([open, fill('A'), see('ok')], [open, see('ok')])
  expect(removed.lines).toHaveLength(1)
  expect(removed.lines[0]).toContain('preencho "Cupom" com "A"')
  expect(removed.rows.filter((row) => row.changed)).toMatchObject([{ after: null }])
})

it('o localizador de um elemento de tela muda na tela, e não no teste', () => {
  const after = [open, fill('A', { ...on(COUPON), selectors: ['#outro'] }), see('ok')]
  expect(compareContents(content({ tests: [test([open, fill('A'), see('ok')])] }), content({ tests: [test(after)] }))).toEqual([])
})

it('uma mudança só no localizador aparece, mesmo com o texto igual', () => {
  const loose = (selector: string) => ({ label: 'Cupom', selectors: [selector] })
  const change = compareSteps([open, fill('A', loose('#cupom')), see('ok')], [open, fill('A', loose('#outro')), see('ok')])
  expect(change.lines.length).toBeGreaterThan(0)
  const moved = change.rows.filter((row) => row.changed)
  expect(moved).toHaveLength(1)
  expect(moved[0]!.before).toBe(moved[0]!.after)
})

it('renomear um elemento aparece na tela com o nome antigo e o novo', () => {
  const renamed = { ...COUPON, name: 'Código do cupom' }
  const before = content()
  const after = content({ screens: [{ ...before.screens[0]!, elements: [renamed, APPLY] }], tests: [test([open, fill('A', on(renamed)), see('ok')])] })
  const screen = only(compareContents(before, after), 'tela')
  expect(screen).toMatchObject({ how: 'alterado', id: 's1' })
  const text = screen.lines.join('\n')
  expect(text).toContain('Cupom')
  expect(text).toContain('Código do cupom')
})

it('mudar só a tabela de exemplos aparece no teste', () => {
  const rows = (value: string) => content({ tests: [test([open, fill('<codigo>')], { examples: { columns: ['codigo'], rows: [['A'], [value]] } })] })
  const change = only(compareContents(rows('B'), rows('C')), 'teste')
  expect(change.how).toBe('alterado')
  expect(change.lines.join('\n') + JSON.stringify(change.rows)).toContain('C')
  expect(change.rows.some((row) => row.changed)).toBe(true)
})

it('um dado secreto muda sem que o valor apareça em frase nenhuma', () => {
  const [old, next] = [`zq${randomUUID().slice(0, 8)}`, `zk${randomUUID().slice(0, 8)}`]
  const data = (value: string) => content({ data: [{ name: 'SENHA_DE_TESTE', value, secret: true }], environments: [{ name: 'Um', site: 'http://127.0.0.1:1', api: '', data: [{ name: 'CHAVE', value, secret: true }] }] })
  for (const [before, after] of [[content(), data(next)], [data(old), data(next)], [data(old), content()]] as const) {
    const text = JSON.stringify(compareContents(before, after))
    expect(text).not.toContain(old)
    expect(text).not.toContain(next)
  }
  expect(JSON.stringify(compareContents(content(), data(next)))).toContain('SENHA_DE_TESTE')
})

const needs = (before: ProjectContent, after: ProjectContent) => needsOf(compareContents(before, after), before, after)

it('um teste que passou a usar uma tela nova precisa dela', () => {
  const other = element('el-x', 'Frete', 'rotulo=Frete')
  const after = content({ screens: [...content().screens, { id: 's2', name: 'Frete', url: '/frete', elements: [other] }], tests: [test([open, fill('A', on(other))])] })
  expect(needs(content(), after).get('teste:t1')).toContain('tela:s2')
})

it('uma tela só pode sair junto com o teste que deixou de usá-la', () => {
  const after = content({ screens: [], tests: [test([open, see('ok')])] })
  expect(needs(content(), after).get('tela:s1')).toContain('teste:t1')
})

it('a mensagem sugerida cita o que mudou e cabe em uma linha', () => {
  const one = suggestMessage([{ kind: 'teste', name: 'Aplica cupom', how: 'alterado' }])
  expect(one).toContain('Aplica cupom')
  const many = suggestMessage(Array.from({ length: 30 }, (_, index) => ({ kind: 'teste' as const, name: `Teste número ${index}`, how: 'novo' as const })))
  for (const text of [one, many]) {
    expect(text.trim().length).toBeGreaterThan(3)
    expect(text).not.toContain('\n')
    expect(text.length).toBeLessThanOrEqual(120)
  }
})

const base = { name: 'n', folder: '', tags: ['x'] }

it('campos diferentes se juntam, e a mesma mudança dos dois lados não é conflito', () => {
  expect(merge(base, { ...base, name: 'meu' }, { ...base, folder: 'dele' })).toEqual({ value: { name: 'meu', folder: 'dele', tags: ['x'] }, conflict: false })
  expect(merge(base, { ...base, name: 'z' }, { ...base, name: 'z' })).toEqual({ value: { ...base, name: 'z' }, conflict: false })
  expect(merge(base, base, { ...base, name: 'dele' })).toEqual({ value: { ...base, name: 'dele' }, conflict: false })
  expect(merge(base, { ...base, name: 'meu' }, base)).toEqual({ value: { ...base, name: 'meu' }, conflict: false })
})

it('a mesma parte conflita, vale o lado pedido e o resto continua junto', () => {
  const mine = { ...base, name: 'meu', folder: 'minha pasta' }
  const theirs = { ...base, name: 'dele', tags: ['x', 'y'] }
  for (const [side, name] of [['minha', 'meu'], ['outra', 'dele']] as const)
    expect(merge(base, mine, theirs, side)).toEqual({ value: { name, folder: 'minha pasta', tags: ['x', 'y'] }, conflict: true })
})

const item = (id: string, value: string) => ({ id, value })

it('listas com identidade se juntam item a item', () => {
  const list = [item('a', '1'), item('b', '2')]
  const found = merge(list, [item('a', 'meu'), item('b', '2'), item('c', '3')], [item('a', '1'), item('b', 'dele'), item('d', '4')])
  expect(found.conflict).toBe(false)
  expect((found.value as { id: string }[]).map(({ id }) => id).sort()).toEqual(['a', 'b', 'c', 'd'])
  expect(found.value).toEqual(expect.arrayContaining([item('a', 'meu'), item('b', 'dele')]))
  // Um apagou o que o outro não tocou: continua apagado.
  expect(merge(list, [item('a', '1')], list)).toEqual({ value: [item('a', '1')], conflict: false })
})

it('apagar contra mudar é conflito, nos dois sentidos', () => {
  const list = [item('a', '1'), item('b', '2')]
  const kept = [item('a', '1')]
  const changed = [item('a', '1'), item('b', 'novo')]
  for (const [mine, theirs] of [[kept, changed], [changed, kept]] as const) {
    const results = (['minha', 'outra'] as const).map((side) => merge(list, mine, theirs, side))
    expect(results.map(({ conflict }) => conflict)).toEqual([true, true])
    expect(results[0]!.value).toEqual(mine)
    expect(results[1]!.value).toEqual(theirs)
  }
  expect(merge({ value: '1' }, undefined, { value: '2' }).conflict).toBe(true)
})

it('etiquetas acrescentadas dos dois lados não somem sem aviso', () => {
  const found = merge(['x'], ['x', 'minha'], ['x', 'dele'])
  if (!found.conflict) expect([...(found.value as string[])].sort()).toEqual(['dele', 'minha', 'x'])
})

it('passos diferentes mudados em cada lado não somem sem aviso', () => {
  const steps = [open, fill('A'), see('ok')]
  const found = merge(steps, [open, fill('B'), see('ok')], [open, fill('A'), see('certo')])
  if (!found.conflict) expect(found.value).toEqual([open, fill('B'), see('certo')])
})
