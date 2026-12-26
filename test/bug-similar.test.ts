import { expect, it } from 'vitest'
import { similarBugs } from '../src/shared/bug-similar'
import type { Bug, Evidence, NetworkDetail } from '../src/shared/types'
import { bug, evidence } from './fixtures'

const call = (url: string, status: number | null = 500) => ({ ...evidence.request!, method: 'POST', url, status }) as NetworkDetail
const element = (selector: string) => ({ selector, box: { x: 0, y: 0, width: 1, height: 1 }, tag: 'button', text: '', html: '', styles: {} })
const facts = (change: Partial<Evidence>): Evidence => ({ ...evidence, pageUrl: 'https://loja.exemplo.com/carrinho?t=1', element: null, request: null, apis: undefined, ...change })
const saved = (id: number, title: string, change: Partial<Evidence>, more: Partial<Bug> = {}): Bug => ({ ...bug, id, title, evidence: facts(change), ...more })
const found = (title: string, change: Partial<Evidence>, bugs: Bug[], start?: string) => similarBugs({ title, evidence: facts(change) }, bugs, start).map((item) => [item.bug.id, item.why])

it('avisa da mesma chamada com falha, mesmo com outro número no caminho', () => {
  const bugs = [saved(1, 'Pedido não salva', { request: call('https://loja.exemplo.com/api/pedidos/12?x=1') })]
  expect(found('Outro título', { request: call('https://loja.exemplo.com/api/pedidos/98') }, bugs)).toEqual([[1, 'chamada']])
  expect(found('Outro título', { element: element('#x'), apis: [call('https://loja.exemplo.com/api/pedidos/98')] }, bugs)).toEqual([[1, 'chamada']])
  expect(found('Outro título', { request: call('https://loja.exemplo.com/api/pedidos/98', 404) }, bugs)).toEqual([])
  expect(found('Outro título', { request: call('https://loja.exemplo.com/api/cupons/98') }, bugs)).toEqual([])
})

it('uma chamada que deu certo não liga dois bugs', () => {
  const ok = { apis: [call('https://loja.exemplo.com/api/perfil', 200)] }
  expect(found('Um', ok, [saved(1, 'Dois', ok)])).toEqual([])
})

it('avisa do mesmo elemento da mesma página, e não do mesmo seletor em outra', () => {
  const bugs = [saved(1, 'Botão cortado', { element: element('#comprar') })]
  expect(found('Cor errada', { element: element('#comprar') }, bugs)).toEqual([[1, 'elemento']])
  expect(found('Cor errada', { element: element('#comprar'), pageUrl: 'https://loja.exemplo.com/ajuda' }, bugs)).toEqual([])
  // Em sites que guardam a tela depois do #, ela conta. Uma âncora comum, não.
  const hashed = [saved(2, 'Botão cortado', { element: element('#salvar'), pageUrl: 'https://loja.exemplo.com/#/clientes/7?aba=1' })]
  expect(found('Cor errada', { element: element('#salvar'), pageUrl: 'https://loja.exemplo.com/#/pedidos' }, hashed)).toEqual([])
  expect(found('Cor errada', { element: element('#salvar'), pageUrl: 'https://loja.exemplo.com/#/clientes/9' }, hashed)).toEqual([[2, 'elemento']])
  expect(found('Cor errada', { element: element('#comprar'), pageUrl: 'https://loja.exemplo.com/carrinho#total' }, bugs)).toEqual([[1, 'elemento']])
})

it('avisa do título muito próximo, sem contar o começo que o modelo põe em todos', () => {
  const bugs = [saved(1, '[Homologação] [Carrinho] Total fica negativo com cupom', {})]
  expect(found('[Homologação] [Carrinho] O total fica negativo com o cupom', {}, bugs)).toEqual([[1, 'titulo']])
  expect(found('[Homologação] [Carrinho] Imagem não abre', {}, bugs, '[Homologação] [Carrinho]')).toEqual([])
  expect(found('Total', {}, [saved(2, 'Total', {})])).toEqual([])
})

it('um bug validado, corrigido ou de outro assunto não avisa', () => {
  const same = { request: call('https://loja.exemplo.com/api/pedidos') }
  expect(found('Pedido não salva', same, [saved(1, 'Pedido', same, { status: 'validado' }), saved(2, 'Pedido', same, { status: 'corrigido' }), saved(3, 'Imagem do banner', {})])).toEqual([])
})

it('procura também nos itens reunidos e mostra até três, do motivo mais forte ao mais fraco', () => {
  const same = { request: call('https://loja.exemplo.com/api/pedidos') }
  const item = { ...bug, evidence: facts(same), links: [] }
  const bugs = [saved(1, 'Pedido salvo com erro na compra', {}), saved(2, 'x', same), saved(3, 'y', {}, { items: [item] }), saved(4, 'z', same)]
  expect(found('Pedido salvo com erro na compra', same, bugs)).toEqual([[4, 'chamada'], [3, 'chamada'], [2, 'chamada']])
  expect(similarBugs({ title: '', evidence: facts(same) }, bugs).find(({ bug: { id } }) => id === 3)!.item).toBe(2)
  expect(found('Pedido salvo com erro na compra', same, bugs.slice(0, 2))).toEqual([[2, 'chamada'], [1, 'titulo']])
})
