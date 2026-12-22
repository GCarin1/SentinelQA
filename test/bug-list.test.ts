import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Store } from '../src/main/store'
import { filterBugs, markedBox, originText, PENDING, placeOf, rangeOf, sortBugs, type BugFilter } from '../src/shared/bug-list'
import { matchesResult, resultOf, sortTests } from '../src/shared/test-list'
import type { TestCase } from '../src/shared/steps'
import type { Bug } from '../src/shared/types'
import { bug, evidence } from './fixtures'

const element = { selector: '#pagar', tag: 'button', text: 'Pagar', html: '<button>', box: { x: 0, y: 0, width: 1, height: 1 }, styles: {} } as NonNullable<Bug['evidence']['element']>
const screen = { ...evidence, request: null, pageUrl: 'https://app.test/pedidos?cpf=52998224725#topo' }
const api = { ...evidence, element: null, request: { ...evidence.request!, method: 'POST', url: 'https://app.test/api/pagar?token=abc' } }
const make = (id: number, patch: Partial<Bug>): Bug => ({ ...bug, evidence: screen, id, createdAt: `2026-12-2${id}T10:00:00.000Z`, ...patch })
const none: BugFilter = { search: '', status: '', severity: '', origin: '', kind: '', run: null }
const ids = (list: { id: number }[]) => list.map(({ id }) => id)

it('mudar o status de vários bugs de uma vez muda só os selecionados', () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'lista-')))
  for (let index = 0; index < 4; index++) store.addBug({ evidence, images: [] }, { title: `Bug ${index}`, description: 'd', severity: 'media' })
  store.changeBugs([1, 3], { status: 'corrigido' })
  store.changeBugs([3, 4], { severity: 'critica' })
  expect(store.bugs().map(({ id, status, severity }) => [id, status, severity])).toEqual([
    [4, 'aberto', 'critica'],
    [3, 'corrigido', 'critica'],
    [2, 'aberto', 'media'],
    [1, 'corrigido', 'media'],
  ])
  store.close()
})

it('ordena do mais grave ao menos grave e do mais novo ao mais antigo', () => {
  const list = [make(1, { severity: 'alta' }), make(2, { severity: 'baixa' }), make(3, { severity: 'alta' }), make(4, { severity: 'critica' })]
  expect(ids(sortBugs(list))).toEqual([4, 3, 1, 2])
})

it('filtra por status, origem, tipo e execução, sem tirar o bug aberto da lista', () => {
  const list = [
    make(1, { status: 'validado' }),
    make(2, { evidence: api, origin: { run: 'a', name: 'Explore' } }),
    make(3, { origin: { run: 'b', name: 'Explore' } }),
    // Um elemento apontado na tela vale mais que a chamada que o acompanha.
    make(4, { evidence: { ...api, element }, status: 'corrigido' }),
  ]
  const found = (patch: Partial<BugFilter>, kept?: number) => ids(filterBugs(list, { ...none, ...patch }, kept))
  expect(found({ status: PENDING })).toEqual([2, 3, 4])
  expect(found({ status: PENDING }, 1)).toEqual([1, 2, 3, 4])
  expect(found({ status: PENDING, severity: 'baixa' }, 1)).toEqual([])
  expect(found({ origin: 'agente' })).toEqual([2, 3])
  expect(found({ kind: 'api' })).toEqual([2])
  expect(found({ kind: 'tela' })).toEqual([1, 3, 4])
  expect(found({ run: 'b' })).toEqual([3])
  expect(found({ search: '/API/pagar' })).toEqual([2])
})

it('a lista não mostra os parâmetros do endereço', () => {
  expect(placeOf(make(1, {}))).toBe('/pedidos')
  expect(placeOf(make(1, { evidence: api }))).toBe('POST /api/pagar')
  expect(placeOf(make(1, { evidence: { ...screen, pageUrl: '' } }))).toBe('Sem página')
  expect(originText(make(1, { origin: { run: 'a', name: 'Explore https://app.test/x?token=abc agora' } }))).toBe('Agente: Explore https://app.test/x agora')
})

it('a miniatura só usa a posição do elemento quando a captura é a da página inteira', () => {
  const images = (name: string) => [{ name, label: name }]
  expect(markedBox({ evidence: { ...screen, element }, images: images('pagina.png') })).toEqual(element.box)
  expect(markedBox({ evidence: { ...screen, element }, images: images('elemento.png') })).toBeNull()
})

it('com Shift, marca do último clicado até o atual, nos dois sentidos', () => {
  expect(rangeOf([9, 7, 5, 3], 7, 3)).toEqual([7, 5, 3])
  expect(rangeOf([9, 7, 5, 3], 5, 9)).toEqual([9, 7, 5])
  expect(rangeOf([9, 7], null, 7)).toEqual([7])
  expect(rangeOf([9, 7], 1, 9)).toEqual([9])
})

it('os testes que pedem atenção vêm primeiro', () => {
  const run = (ok: boolean, day: number) => ({ ok, startedAt: `2026-12-0${day}T10:00:00.000Z` })
  const test = (id: number, lastRun: ReturnType<typeof run> | null) => ({ id, lastRun }) as unknown as TestCase
  const list = [test(1, run(true, 1)), test(2, null), test(3, run(false, 2)), test(4, run(true, 3)), test(5, run(true, 4))]
  const past = [true, false, true, false, true].map((ok, index) => run(ok, 5 - index))
  const history = { 4: past } as never
  expect(ids(sortTests(list, history))).toEqual([3, 4, 2, 5, 1])
  expect(resultOf(list[3]!, past as never)).toBe('instavel')
  // O que falhou e oscila aparece nos dois filtros.
  const failed = test(6, run(false, 6))
  expect(['falhou', 'instavel', 'passou'].map((result) => matchesResult(failed, past as never, result as never))).toEqual([true, true, false])
})
