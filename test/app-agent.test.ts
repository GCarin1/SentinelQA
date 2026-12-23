import { describe, expect, it } from 'vitest'
import { describeApp } from '../src/main/android/agent'
import { buildAgentPrompt, describePage, NO_REFERENCES, toStep } from '../src/main/agents/protocol'
import { readScreen } from '../src/shared/android'
import { openedHost, relatedPaths, savedPassword, type SavedPath } from '../src/shared/reuse'
import type { LeafStep } from '../src/shared/steps'
import { tree } from './fake-android'

const APP = 'exemplo.loja'
const box = (y: number): [number, number, number, number] => [0, y, 300, 40]
const read = (views: Parameters<typeof tree>[0], name?: string) => describeApp(readScreen(tree(views, name), true), APP)
const cart: Parameters<typeof tree>[0] = [
  { tag: 'android.widget.TextView', at: { text: 'Carrinho' }, box: box(0) },
  { tag: 'android.widget.EditText', at: { 'resource-id': 'exemplo.loja:id/cupom', text: 'QA10', hint: 'Cupom', clickable: 'true' }, box: box(50) },
  { tag: 'android.widget.EditText', at: { 'resource-id': 'exemplo.loja:id/senha', text: 'abc123', hint: 'Senha', password: 'true', clickable: 'true' }, box: box(100) },
  { tag: 'android.widget.Button', at: { text: 'Pagar', enabled: 'false', clickable: 'true' }, box: box(150) },
  { tag: 'android.widget.ImageView', at: { clickable: 'true' }, box: box(200) },
]
const prompt = (app: string | null) =>
  buildAgentPrompt({ ...NO_REFERENCES, app, mode: 'teste', goal: 'confira o cupom', context: '', site: null, base: '', history: [], page: app ? read(cart) : null, failures: [], consoleErrors: [], turnsLeft: 5, limit: 30_000, mask: true })

describe('tela do aplicativo para a IA', () => {
  it('lista os elementos com o valor dos campos, sem a senha', () => {
    const text = describePage(read(cart))
    expect(text).toContain('[0] texto "Carrinho"')
    expect(text).toContain('[1] campo "Cupom", valor: QA10')
    expect(text).toContain('[2] input password "Senha"')
    expect(text).toContain('[3] botão "Pagar", desabilitado')
    expect(text).toContain('[4] imagem "Imagem", só a posição o distingue')
    expect(text).not.toContain('abc123')
  })

  it('não leva o que é de outro aplicativo do celular', () => {
    const page = read([{ tag: 'android.widget.TextView', at: { text: 'Mensagem de Ana' }, box: box(0) }], 'exemplo.mensagens')
    expect(page.elements).toEqual([])
    expect(JSON.stringify(page)).not.toContain('Ana')
    expect(page.text).toContain('não está na frente')
  })

  it('mostra as permissões do Android e o aviso de erro', () => {
    expect(read([{ tag: 'android.widget.Button', at: { text: 'Permitir', clickable: 'true' }, box: box(0) }], 'com.android.permissioncontroller').elements).toHaveLength(1)
    expect(read([{ tag: 'android.widget.Button', at: { 'resource-id': 'android:id/aerr_close', text: 'Fechar', clickable: 'true' }, box: box(0) }], 'android').text).toContain('fechou por um erro')
  })
})

describe('pedido e ações', () => {
  it('o pedido de um aplicativo só oferece o que o celular faz', () => {
    const { text } = prompt(APP)
    expect(text).toContain('celular Android')
    expect(text).toContain(`Aplicativo em teste: ${APP}`)
    expect(text).toContain('"acao":"rolar"')
    for (const word of ['"requisicao","metodo"', '"simular"', 'ver-url', '"acao":"clicar"', 'opera um navegador']) expect(text).not.toContain(word)
  })

  it('o pedido de um site continua sem as ações do celular', () => {
    const { text } = prompt(null)
    expect(text).toContain('"acao":"clicar"')
    for (const word of ['abrir-app', '"tocar"', '"rolar"', 'celular']) expect(text).not.toContain(word)
  })

  it('aceita os nomes de ação de um site e protege a senha', () => {
    const { elements } = read(cart)
    expect(toStep({ acao: 'abrir' }, elements, [], [], APP)).toEqual({ action: 'abrir-app', app: APP })
    expect(toStep({ acao: 'clicar', ref: 3 }, elements, [], [], APP)).toMatchObject({ action: 'tocar', target: { label: 'Pagar' } })
    expect(toStep({ acao: 'voltar' }, elements, [], [], APP)).toEqual({ action: 'voltar-tela' })
    expect(toStep({ acao: 'preencher', ref: 2, valor: 'x' }, elements, [], [], APP)).toMatchObject({ secret: true })
    expect(() => toStep({ acao: 'abrir-app' }, elements)).toThrow('Ação desconhecida')
  })
})

it('reaproveita o caminho e a senha dos testes do mesmo aplicativo', () => {
  const password = { label: 'Senha', selectors: ['app-id=exemplo.loja:id/senha'] }
  const steps = (app: string, value: string): LeafStep[] => [{ action: 'abrir-app', app }, { action: 'preencher', target: password, value, secret: true }]
  const paths: SavedPath[] = [
    { id: 1, name: 'Compra: Entra', ok: true, steps: steps(APP, 'um') },
    { id: 2, name: 'Banco: Entra', ok: true, steps: steps('exemplo.banco', 'dois') },
  ]
  expect(openedHost(paths[0]!.steps)).toBe(APP)
  expect(relatedPaths(paths, 'entra', new Set([APP])).map(({ id }) => id)).toEqual([1])
  expect(savedPassword(paths, password, [], APP)).toBe('um')
})
