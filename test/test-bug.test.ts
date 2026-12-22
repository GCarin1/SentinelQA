import { expect, it } from 'vitest'
import { buildPrompt } from '../src/main/agents/organize'
import { BROWSER_LABEL } from '../src/shared/browsers'
import { bugToMarkdown } from '../src/shared/markdown'
import type { Environment } from '../src/shared/environments'
import type { TestCase } from '../src/shared/steps'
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
