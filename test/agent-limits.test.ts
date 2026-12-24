import { expect, it } from 'vitest'
import { appTouch, readScreen } from '../src/shared/android'
import { checkSites, checkWords, forbiddenWord, goalWarning, limitsText, siteAllowed, siteOf } from '../src/shared/agent-limits'
import { LimitRefusal, Limiter } from '../src/main/agent-limiter'
import { tree } from './fake-android'

it('a palavra vale inteira, sem diferenciar acento, maiúscula nem sinal invisível', () => {
  for (const name of ['Excluir', 'EXCLUIR conta', 'Não excluir', 'excluir-pedido', 'btn_excluir', 'btnExcluir', 'Ex\u00adcluir', 'Excluir2', 'ｅｘｃｌｕｉｒ']) expect(forbiddenWord(name, ['Pagar', 'Excluir']), name).toBe('Excluir')
  for (const name of ['Exclusivo', 'Excluirá', 'Excluídos', 'Excluir​ão', '']) expect(forbiddenWord(name, ['Excluir']), name).toBeNull()
  expect(forbiddenWord('Finalizar a compra agora', ['finalizar a compra'])).toBe('finalizar a compra')
  expect(forbiddenWord('Finalizar outra compra', ['finalizar a compra'])).toBeNull()
  expect(forbiddenWord('Confirmação', ['CONFIRMACAO'])).toBe('CONFIRMACAO')
})

it('confere as palavras e os endereços antes de salvar', () => {
  expect(checkWords([' Pagar ', 'Pagar', ''])).toEqual(['Pagar'])
  expect(() => checkWords(['Excluir', 'ok'])).toThrow('ok é curta demais e bloquearia botões comuns. Use pelo menos 3 letras.')
  expect(checkSites(['https://Loja.Exemplo.com/pedidos?x=1', '*.exemplo.com', 'localhost:3000', '127.0.0.1:80', 'loja.exemplo.com:443', 'https://*.api.exemplo.com/v1'])).toEqual(['loja.exemplo.com', '*.exemplo.com', 'localhost:3000', '127.0.0.1', '*.api.exemplo.com'])
  for (const bad of ['loja', '*.com', '*', 'a.*.com', 'ftp://loja.com', '12345', 'loja exemplo.com']) expect(() => checkSites([bad]), bad).toThrow(`${bad} é incompleto. Escreva o endereço, como loja.exemplo.com ou *.exemplo.com.`)
})

it('o site vale exato, e o asterisco cobre só os subdomínios', () => {
  const sites = ['loja.exemplo.com', '*.api.exemplo.com']
  for (const host of ['loja.exemplo.com', 'v1.api.exemplo.com', 'a.b.api.exemplo.com']) expect(siteAllowed(host, sites), host).toBe(true)
  for (const host of ['exemplo.com', 'api.exemplo.com', 'loja.exemplo.com:8080', 'loja.exemplo.com.outro.com', 'minhaloja.exemplo.com', 'xapi.exemplo.com']) expect(siteAllowed(host, sites), host).toBe(false)
  expect(siteAllowed('qualquer.com', [])).toBe(true)
  expect(siteOf('blob:https://loja.com/1')).toBe('loja.com')
  expect(siteOf('https://loja.com@outro.com/')).toBe('outro.com')
  expect(siteOf('about:blank')).toBeNull()
})

it('avisa do pedido que cita uma palavra proibida, e sem limites não diz nada à IA', () => {
  expect(goalWarning('Teste como excluir um pedido', ['Excluir', 'Pagar'])).toBe('O pedido fala em Excluir, que o agente não pode acionar.')
  expect(goalWarning('Pagar e excluir', ['Excluir', 'Pagar'])).toContain('Excluir e Pagar')
  expect(goalWarning('Área exclusiva', ['Excluir'])).toBe('')
  expect(limitsText({ words: [], sites: [] })).toBe('')
})

const make = (words: string[], sites: string[] = []) => new Limiter(() => ({ words, sites }), null)
const touch = (name: string, key = 'a') => ({ items: [{ names: [name], key }], field: false, blind: false, urls: [] })
const step = (label: string) => ({ action: 'clicar' as const, target: { label, selectors: ['#x'] } })
const press = (limiter: Limiter, label: string, name: string, key = 'a') => limiter.perform(step(label), () => limiter.touch(touch(name, key))).then(() => 'ok', (error: Error) => (error instanceof LimitRefusal ? error : Promise.reject(error)))

it('vale o nome real e também o rótulo, e a liberação serve uma vez para o mesmo elemento', async () => {
  const limiter = make(['Excluir'])
  const refused = (await press(limiter, 'Continuar', 'Excluir pedido')) as LimitRefusal
  expect(refused.message).toBe('Não acionei "Excluir pedido": Excluir está nos limites do agente.')
  expect(await press(limiter, 'Excluir', 'Continuar')).toBeInstanceOf(LimitRefusal)
  limiter.release(refused.key)
  expect(await press(limiter, 'Continuar', 'Excluir pedido', 'outra linha')).toBeInstanceOf(LimitRefusal)
  expect(await press(limiter, 'Continuar', 'Excluir pedido')).toBe('ok')
  expect(limiter.used).toBe('Excluir pedido')
  expect(await press(limiter, 'Continuar', 'Excluir pedido')).toBeInstanceOf(LimitRefusal)
  expect(await press(make([]), 'Excluir', 'Excluir')).toBe('ok')
})

it('no aplicativo, vale o nome do botão, do que há dentro dele ou só do identificador', () => {
  const screen = readScreen(tree([
    { tag: 'android.widget.Button', at: { text: 'Excluir conta', clickable: 'true' }, box: [0, 0, 100, 50] },
    { tag: 'android.widget.ImageButton', at: { 'resource-id': 'exemplo.loja:id/btn_excluir', clickable: 'true', focused: 'true' }, box: [0, 60, 100, 50] },
    { tag: 'android.widget.EditText', at: { hint: 'Motivo para excluir', clickable: 'true' }, box: [0, 120, 100, 50] },
  ]), true)
  const names = (at: Parameters<typeof appTouch>[1]) => appTouch(screen, at).items.flatMap((item) => item.names)
  expect(names({ x: 50, y: 25 })).toEqual(['Excluir conta'])
  expect(names({ x: 50, y: 85 })).toEqual(['btn_excluir'])
  // Tab leva o foco ao botão, e Enter o aciona.
  expect(names('Enter')).toEqual(['btn_excluir'])
  expect(appTouch(screen, { x: 50, y: 145 })).toMatchObject({ items: [], field: true })
})
