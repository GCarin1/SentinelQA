import { expect, it } from 'vitest'
import { searchAll, type Findable } from '../src/shared/search'

const items: Findable[] = [
  { kind: 'pagina', id: 'bugs', label: 'Bugs', detail: 'Página' },
  { kind: 'teste', id: '1', label: 'Finalizar o pedido', detail: 'Teste 1, Carrinho', number: 1 },
  { kind: 'teste', id: '12', label: 'Validação do cupom', detail: 'Teste 12, Carrinho', number: 12 },
  { kind: 'bug', id: '12', label: 'Total errado no carrinho', detail: 'Bug 12, novo', number: 12 },
  { kind: 'configuracao', id: 'tema', label: 'Tema', detail: 'Aparência', words: 'cor escuro' },
]
const found = (text: string) => searchAll(text, items).map(({ kind, items: list }) => [kind, ...list.map(({ id }) => id)])

it('acha por qualquer palavra, sem acento nem ordem, com o nome antes do detalhe', () => {
  expect(found('validacao')).toEqual([['teste', '12']])
  expect(found('cupom VALIDAÇÃO')).toEqual([['teste', '12']])
  expect(found('carrinho')).toEqual([['bug', '12'], ['teste', '1', '12']])
  expect(found('escuro')).toEqual([['configuracao', 'tema']])
  expect([found('  '), found('inexistente')]).toEqual([[], []])
})

it('o número exato vem antes de quem só o contém', () => {
  expect(found('12')).toEqual([['teste', '12'], ['bug', '12']])
  expect(found('#1')).toEqual([['teste', '1']])
  expect(found('1')[0]).toEqual(['teste', '1', '12'])
})

it('mostra seis de cada tipo e diz quantos ficaram de fora', () => {
  const many = Array.from({ length: 9 }, (_, index): Findable => ({ kind: 'teste', id: String(index), label: `Pedido ${index}`, detail: '' }))
  expect(searchAll('pedido', many)).toMatchObject([{ items: { length: 6 }, more: 3 }])
})
