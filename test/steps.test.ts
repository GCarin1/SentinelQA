import { withoutSecrets } from '../src/shared/data'
import { describe, expect, it } from 'vitest'
import { buildAgentPrompt, NO_REFERENCES, parseTurn, toStep } from '../src/main/agents/protocol'
import { pick } from '../src/shared/budget'
import { knowledgeItems, TESTING_KNOWLEDGE } from '../src/shared/knowledge'
import { toGherkin, toPlaywright, type Step } from '../src/shared/steps'

const target = (label: string, ...selectors: string[]) => ({ label, selectors })
const steps: Step[] = [
  { action: 'abrir', url: 'https://loja.test' },
  { action: 'preencher', target: target('Senha', '#senha'), value: 'abc', secret: true },
  { action: 'clicar', target: target('Dizer "oi"\nagora', "texto=button|D'água") },
  { action: 'ver-texto', value: 'Olá' },
  { action: 'nao-ver-texto', value: 'Erro' },
]
const test = { feature: 'Loja', name: 'Compra\nsimples', steps, viewport: { width: 390, height: 844 } }

describe('passos', () => {
  it('gera Gherkin em português, uma linha por passo', () => {
    expect(toGherkin(test)).toBe(`# language: pt
Funcionalidade: Loja

  Cenário: Compra simples
    Dado que abro "https://loja.test"
    Quando preencho "Senha" com a senha de teste
    E clico em "Dizer 'oi' agora"
    Então vejo o texto "Olá"
    E não vejo o texto "Erro"
`)
  })
  it('gera Playwright válido, com o viewport e sem a senha', () => {
    const code = toPlaywright(test)
    expect(code).toContain('width: 390, height: 844')
    expect(code).toContain(`page.locator("button").filter({ hasText: "D'água" }).first().click()`)
    expect(code).toContain('process.env.SENHA_DE_TESTE')
    expect(code).not.toContain('"abc"')
    const body = code.replace(/^import.*$/gm, '')
    expect(() => new Function('test', 'expect', body)).not.toThrow()
  })
  it('retira só o valor da senha', () => {
    expect(withoutSecrets({ steps: steps }).steps[1]).toMatchObject({ value: '', secret: true })
    expect(withoutSecrets({ steps: steps }).steps[0]).toEqual(steps[0])
  })
})

describe('protocolo do agente', () => {
  const elements = [{ kind: 'input password', label: 'Senha', value: '', options: [], disabled: false, selectors: ['#s'] }]
  it('converte ações válidas e marca senha', () => {
    expect(toStep({ acao: 'preencher', ref: 0, valor: 'x' }, elements)).toMatchObject({ secret: true, target: { selectors: ['#s'] } })
    expect(toStep({ acao: 'requisicao', metodo: 'post', url: '/a', corpo: { b: 1 }, status: 201 }, [])).toEqual({
      action: 'requisicao', method: 'POST', url: '/a', body: '{"b":1}', status: 201,
    })
  })
  it('explica por que uma ação não vale', () => {
    expect(() => toStep({ acao: 'clicar', ref: 9 }, elements)).toThrow('não está na lista')
    expect(() => toStep({ acao: 'clicar' }, elements)).toThrow('não está na lista')
    expect(() => toStep({ acao: 'apagar-tudo' }, elements)).toThrow('desconhecida')
    expect(() => toStep(null, elements)).toThrow('desconhecida')
  })
  it('lê a tabela de exemplos e ignora uma malformada', () => {
    const answer = (exemplos: unknown) => parseTurn(JSON.stringify({ concluido: true, teste: { funcionalidade: 'F', cenario: 'C', exemplos } })).test
    expect(answer({ colunas: ['idade'], linhas: [[17], ['18']] })).toEqual({ feature: 'F', name: 'C', examples: { columns: ['idade'], rows: [['17'], ['18']] } })
    for (const bad of [null, 'x', { colunas: ['a'] }, { colunas: ['a'], linhas: ['b'] }]) expect(answer(bad)).toEqual({ feature: 'F', name: 'C' })
  })
  it('recusa resposta vazia', () => {
    expect(() => parseTurn('oi')).toThrow('JSON')
    expect(() => parseTurn('{"acoes":[]}')).toThrow('sem ações')
    expect(parseTurn('{"concluido":true}').done).toBe(true)
  })
})

it('sem especificação cadastrada, a IA ainda recebe a base de testes', () => {
  const prompt = buildAgentPrompt({
    mode: 'teste', goal: 'ana@empresa.com entra', context: '', site: null, ...NO_REFERENCES, limit: 15_000, base: TESTING_KNOWLEDGE, history: ['Feito: preencho com ana@empresa.com'],
    page: null, failures: [], consoleErrors: [], turnsLeft: 5, mask: true,
  }).text
  expect(prompt).toContain('409 para conflito')
  // O pedido vai como o usuário escreveu; o que veio da execução vai mascarado.
  expect(prompt).toContain('ana@empresa.com entra')
  expect(prompt).not.toContain('com ana@empresa.com')
})

it('conhecimento grande mantém os trechos ligados ao pedido', () => {
  const filler = Array.from({ length: 60 }, (_, n) => `Parágrafo ${n} sobre logística. ${'texto '.repeat(200)}`).join('\n\n')
  const docs = [{ id: 1, title: 'Regras', content: `${filler}\n\nO desconto do cupom vale uma vez.\n\n${filler}` }]
  const kept = pick(knowledgeItems(docs), 'validar desconto com cupom', 5000).text
  expect(kept).toContain('cupom vale uma vez')
  expect(kept.length).toBeLessThan(5100)
})
