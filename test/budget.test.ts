import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Automation } from '../src/main/automation'
import { buildPrompt } from '../src/main/agents/organize'
import { buildAgentPrompt, NO_REFERENCES, type PromptInput } from '../src/main/agents/protocol'
import { Store } from '../src/main/store'
import { checkLimits, DEFAULT_LIMITS, estimateTokens, limitFor, pick, share } from '../src/shared/budget'
import { TESTING_KNOWLEDGE } from '../src/shared/knowledge'
import { bug } from './fixtures'

const many = <T>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => make(index))
const steps = (about: string) => many(12, (index) => ({ action: 'ver-texto' as const, value: `${about}, conferência ${index}` }))
const page = (elements: number, text: number) => ({
  url: 'https://a.test/x', title: 'Tela', text: 'texto da tela '.repeat(text / 14),
  elements: many(elements, (index) => ({ kind: 'button', label: `Botão de número ${index}`, value: '', options: [], disabled: false, selectors: ['x'] })),
})
/** Um aplicativo com anos de uso, em que só um item de cada tipo interessa ao pedido. */
const full: PromptInput = {
  mode: 'teste', goal: 'Teste a segunda via da fatura', context: '', site: null, base: TESTING_KNOWLEDGE, mask: true, limit: 15_000, turnsLeft: 9,
  docs: [{ id: 1, title: 'Regras', content: many(300, (index) => (index === 170 ? 'A segunda via da fatura só vale por doze meses.' : `Regra ${index} de logística e transporte. ${'carga e descarga '.repeat(30)}`)).join('\n\n') }],
  doubts: many(80, (index) => ({ id: index, title: `Prazo da carga ${index}?`, document: '', expected: 'um dia', actual: 'dois dias', pageUrl: '', createdAt: '', answer: index % 2 ? null : 'Vale o documento.' })),
  methods: many(90, (index) => ({ name: index === 60 ? 'Pedir fatura' : `Despachar carga ${index}`, params: [], steps: steps(index === 60 ? 'segunda via da fatura' : 'carga') })),
  tests: many(400, (index) => (index === 333 ? '333. Financeiro: Emite a segunda via da fatura' : `${index}. Logística: Despacha a carga ${index}`)),
  related: many(6, (index) => ({ text: `Teste ${index}. Carga\n${'  passo da carga\n'.repeat(60)}`, short: `Teste ${index}. Carga` })),
  lessons: many(60, (index) => ({ file: `${index}.md`, title: index === 40 ? 'Fatura fica em Financeiro' : `Carga ${index}`, content: 'Um fato sobre o sistema. '.repeat(12), origin: 'agente' as const, place: '' })),
  history: many(300, (index) => (index === 3 ? 'Nova orientação do usuário, que vale mais que o pedido inicial: use o perfil gerente' : index === 5 ? 'Defeito relatado: Total errado' : `Feito: clico em Avançar pela vez ${index} [passo ${index}]`)),
  page: page(80, 6000), failures: [], consoleErrors: many(10, () => 'erro '.repeat(800)),
}

it('o pedido cabe no teto com o aplicativo cheio, e o que tem a ver com o pedido fica', () => {
  for (const limit of [10_000, 15_000, 40_000]) {
    const { text, left, parts } = buildAgentPrompt({ ...full, limit })
    expect(estimateTokens(text)).toBeLessThanOrEqual(limit)
    // Usa o espaço que tem. A folga é a parte da tela e do histórico, reservada para o começo do pedido não mudar entre rodadas.
    expect(estimateTokens(text)).toBeGreaterThan(limit * 0.75)
    for (const kept of ['só vale por doze meses', '333. Financeiro', limit > 10_000 ? 'Pedir fatura: 1.' : 'Pedir fatura', 'Fatura fica em Financeiro', 'use o perfil gerente', 'Defeito relatado: Total errado', '[passo 299]', '[79] button', 'Restam 9 rodadas'])
      expect(text).toContain(kept)
    if (limit < 40_000) expect(left.join()).toMatch(/trechos das especificações.*métodos sem os passos.*nomes de testes.*histórico/)
    expect(parts['Especificações']).toBeGreaterThan(500)
  }
})

it('sem nada a cortar, tudo vai inteiro e nada é avisado', () => {
  const { text, left } = buildAgentPrompt({ ...full, ...NO_REFERENCES, tests: ['1. A: B'], history: ['Feito: x [passo 1]'], page: page(3, 140), consoleErrors: [] })
  expect(left).toEqual([])
  expect(text).not.toContain('ficou de fora')
  expect(text).toContain('<testes_existentes>\n1. A: B\n</testes_existentes>')
})

it('entre rodadas, só muda o fim do pedido', () => {
  const start = (patch: Partial<PromptInput>) => {
    const { text, fixed } = buildAgentPrompt({ ...full, ...patch })
    expect(text.slice(fixed)).toMatch(/^\n\n<historico>/)
    return text.slice(0, fixed)
  }
  expect(start({ history: [], page: null, turnsLeft: 2 })).toBe(start({}))
})

it('uma tela carregada toma espaço das referências, e o que a pessoa escreveu nunca é cortado', () => {
  const heavy = buildAgentPrompt({ ...full, page: page(450, 6000) })
  expect(heavy.text).toContain('[449] button')
  expect(estimateTokens(heavy.text)).toBeLessThanOrEqual(15_000)
  expect(() => buildAgentPrompt({ ...full, page: page(1500, 6000) })).toThrow('Os elementos desta tela não cabem no limite de 15.000 tokens')
  expect(() => buildAgentPrompt({ ...full, context: 'x'.repeat(40_000) })).toThrow('guarde a parte longa em Conhecimento')
  expect(buildAgentPrompt({ ...full, context: 'x'.repeat(40_000), limit: 30_000 }).text).toContain('x'.repeat(40_000))
})

it('um pedido que não cabe é recusado antes de abrir o navegador', () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'teto-')))
  const automation = new Automation({ url: 'https://a.test', viewport: { width: 1, height: 1 } } as never, store, () => {}, () => ({ connector: { id: 'claude', name: 'Claude' }, model: '' }) as never)
  const start = (context: string) => automation.startAgent({ mode: 'teste', goal: 'x', context, docs: [], browser: 'embutido', viewport: null, displayId: null, showWindow: false, useLogin: false } as never, null)
  expect(() => start('y'.repeat(60_000))).toThrow('não cabem no limite')
  expect(automation.agents).toEqual([])
  store.close()
})

it('o texto de um bug também respeita o teto, sem cortar a nota', () => {
  const evidence = { ...bug.evidence, consoleErrors: many(10, () => 'e'.repeat(4000)), request: { ...bug.evidence.request!, requestBody: 'b'.repeat(60_000), responseBody: 'c'.repeat(60_000) } }
  const note = 'n'.repeat(15_000)
  const text = buildPrompt(note, evidence, false, 10_000)
  expect(text).toContain(note)
  expect(estimateTokens(text)).toBeLessThanOrEqual(10_000)
  expect(() => buildPrompt('n'.repeat(30_000), evidence, false, 10_000)).toThrow('A nota não cabe')
})

it('reparte o espaço, e o que sobra de um bloco vai para os outros', () => {
  expect(share([10, 1000, 1000], [1, 1, 2], 310)).toEqual([10, 100, 200])
  expect(share([10, 20], [1, 9], 100)).toEqual([10, 20])
  expect(share([10, 20], [1, 1], 0)).toEqual([0, 0])
  expect(share([0, 0], [1, 1], 0)).toEqual([0, 0])
})

it('palavra no plural conta, e a comum a todos não decide', () => {
  const items = ['sistema de cargas', 'sistema de faturas', 'sistema de rotas'].map((text) => ({ text }))
  expect(pick(items, 'fatura do sistema', 25)).toEqual({ text: 'sistema de faturas', left: 2 })
})

it('o limite muda com a conexão e tem mínimo e máximo', () => {
  expect([limitFor(DEFAULT_LIMITS, 'ollama'), limitFor(DEFAULT_LIMITS, 'lmstudio'), limitFor(DEFAULT_LIMITS, 'ide')]).toEqual([10_000, 10_000, 15_000])
  for (const bad of [0, 9_999, 150_001, NaN, 12_000.5]) expect(() => checkLimits({ remote: bad, local: 10_000 })).toThrow('de 10.000 a 150.000')
})
