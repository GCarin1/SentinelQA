import { expect, it } from 'vitest'
import { buildPrompt } from '../src/main/agents/organize'
import { BROWSER_LABEL } from '../src/shared/browsers'
import { bugToMarkdown } from '../src/shared/markdown'
import type { Environment } from '../src/shared/environments'
import type { TestCase } from '../src/shared/steps'
import { redact } from '../src/shared/data'
import { bugFromFailure } from '../src/shared/test-bug'
import { bug } from './fixtures'

const viewport = { width: 1280, height: 720 }
const target = (label: string) => ({ label, selectors: ['#x'] })
const environments: Environment[] = [
  { name: 'Produção', site: 'https://loja.test', api: '' },
  { name: 'Homologação', site: 'https://hml.loja.test', api: '', data: [{ name: 'token', value: 'hml&9 9', secret: true }] },
]
const failing: TestCase = {
  id: 4,
  feature: 'Acesso',
  name: 'Perfil entra',
  steps: [
    { action: 'abrir', url: 'https://loja.test/login' },
    { action: 'preencher', target: target('Senha'), value: '<chave>', secret: true },
    { action: 'preencher', target: target('PIN'), value: 'pin-escrito', secret: true },
    { action: 'ver-texto', value: 'Olá, <perfil>' },
    { action: 'clicar', target: target('Sair') },
  ],
  examples: { columns: ['perfil', 'chave'], rows: [['Gerente', 'chave-boa'], ['Cliente', 'chave-ruim']] },
  viewport: null,
  createdAt: '',
  lastRun: {
    startedAt: '2026-12-22T10:00:00.000Z', durationMs: 1, ok: false, failedStep: 3, browser: 'chrome', environment: 'Homologação', failedExamples: [1],
    message: 'Exemplo 2: O texto "Olá, Cliente" não apareceu. chave-ruim pin-escrito hml&9 9',
    failedPage: { url: 'https://hml.loja.test/painel?t=hml%269%209', viewport: { width: 390, height: 844 } },
  },
}

it('preenche o relato com o que aconteceu até a falha', () => {
  const { title, description, evidence } = bugFromFailure(failing, environments, viewport)
  expect(title).toBe('Falha no teste Perfil entra')
  expect(description).toContain('O texto "Olá, Cliente" não apareceu')
  expect(description).toContain('Resultado esperado: Então vejo o texto "Olá, Cliente"')
  expect(evidence).toMatchObject({ viewport: { width: 390, height: 844 }, userAgent: BROWSER_LABEL.chrome, capturedAt: failing.lastRun!.startedAt })
  expect(evidence.pageUrl).toMatch(/^https:\/\/hml\.loja\.test\/painel/)
  expect(evidence.test).toMatchObject({ id: 4, environment: 'Homologação', example: '2 (perfil: Cliente, chave: (senha))' })
  // Só os passos até a falha, no endereço em que o teste rodou.
  expect(evidence.test!.steps).toHaveLength(4)
  expect(evidence.test!.steps[0]).toBe('Dado que abro "https://hml.loja.test/login"')
})

it('não leva senhas ao relato, ao Markdown nem à IA, mesmo sem mascaramento', () => {
  const draft = bugFromFailure(failing, environments, viewport)
  const markdown = bugToMarkdown({ ...bug, ...draft }, false)
  expect(markdown).toContain('## Teste que falhou')
  expect(markdown).toContain('- Ambiente: Homologação')
  for (const output of [JSON.stringify(draft), markdown, buildPrompt(draft.description, draft.evidence, false)]) {
    for (const secret of ['chave-ruim', 'chave-boa', 'pin-escrito', 'hml&9 9', 'hml%269%209']) expect(output).not.toContain(secret)
  }
})

it('aceita execuções antigas e ambientes excluídos, e recusa o que não falhou', () => {
  const { failedPage: _, ...old } = failing.lastRun!
  const { evidence } = bugFromFailure({ ...failing, lastRun: old }, [], viewport)
  expect(evidence).toMatchObject({ pageUrl: 'https://loja.test/login', viewport })
  expect(() => bugFromFailure({ ...failing, lastRun: null }, [], viewport)).toThrow('não falhou')
  expect(() => bugFromFailure({ ...failing, lastRun: { ...old, ok: true, failedStep: null } }, [], viewport)).toThrow('não falhou')
})

it('reconhece a senha em cada forma em que ela pode aparecer', () => {
  const withPassword = (value: string, extra: Partial<TestCase> = {}): TestCase => ({
    ...failing,
    name: `Entra com ${value}`,
    feature: `Acesso ${value}`,
    steps: [{ action: 'preencher', target: target('Senha'), value, secret: true }, { action: 'ver-texto', value }],
    examples: undefined,
    lastRun: { ...failing.lastRun!, failedStep: 1, failedExamples: undefined, message: 'm', failedPage: undefined },
    ...extra,
  })
  const output = (test: TestCase) => {
    const draft = bugFromFailure(test, environments, viewport)
    return JSON.stringify(draft) + bugToMarkdown({ ...bug, ...draft }, false)
  }
  const form = 'Minha senha@1'
  expect(redact(`https://a.test/?${new URLSearchParams({ q: form })}`, withPassword(form), [])).toBe('https://a.test/?q=a senha de teste')
  const typed = 'ab@cd ef$1ç'
  expect(redact(new URL(`https://a.test/?k=${typed}`).href, withPassword(typed), [])).toBe('https://a.test/?k=a senha de teste')
  // O passo troca aspas e espaços; o JSON acrescenta barras.
  expect(output(withPassword('Ab"cd  12345'))).not.toContain('cd 12345')
  const json = 'ab\\cd"ef123'
  const steps: TestCase['steps'] = [
    { action: 'preencher', target: target('Senha'), value: json, secret: true },
    { action: 'requisicao', method: 'POST', url: 'https://a.test', body: JSON.stringify({ p: json }), status: 200 },
  ]
  expect(output(withPassword(json, { steps }))).not.toContain('ef123')
  expect(output(withPassword('Exemplo-Forte!'))).not.toContain('Exemplo-Forte!')
  // Curta: some quando está sozinha, sem estragar as outras palavras.
  expect(redact('senha x9 errada em ex9to', withPassword('x9'), [])).toBe('senha a senha de teste errada em ex9to')
  // O texto que entra no lugar não é trocado de novo.
  expect(redact('usou senha', withPassword('senha'), [])).toBe('usou a senha de teste')
})

it('protege a coluna de senha usada só em requisição e o segredo de um ambiente renomeado', () => {
  const steps: TestCase['steps'] = [{ action: 'requisicao', method: 'POST', url: 'https://a.test/?k=hml%269+9', body: '{"senha":"<senha>"}', status: 200 }]
  const lastRun = { ...failing.lastRun!, failedStep: 0, failedExamples: [0], environment: 'Nome antigo', message: 'Abc12345' }
  const test: TestCase = { ...failing, steps, examples: { columns: ['senha'], rows: [['Abc12345']] }, lastRun }
  const text = JSON.stringify(bugFromFailure(test, environments, viewport))
  expect(text).not.toContain('Abc12345')
  expect(text).not.toContain('hml%26')
})
