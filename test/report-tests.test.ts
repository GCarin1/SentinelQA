import { expect, it } from 'vitest'
import { testReport } from '../src/shared/report'
import type { TestCase } from '../src/shared/steps'

const base: TestCase = {
  id: 1, feature: 'Acesso', name: 'Entra <b>com</b> senha', viewport: { width: 390, height: 844 }, createdAt: '', lastRun: null,
  steps: [
    { action: 'abrir', url: 'https://app.test/' },
    { action: 'preencher', target: { label: 'Senha', selectors: ['#s'] }, value: 's3nh4-secreta', secret: true },
    { action: 'ver-texto', value: 'Olá, ana@empresa.com' },
  ],
}
const run = { startedAt: '2026-12-22T12:00:00Z', durationMs: 1234, ok: true, failedStep: null, message: null, browser: 'chrome' as const }
const tests: TestCase[] = [
  { ...base, lastRun: run },
  { ...base, id: 2, name: 'Quebra', lastRun: { ...run, ok: false, failedStep: 2, message: 'O texto <script>alert(1)</script> não apareceu.' } },
  { ...base, id: 3, feature: 'Outra', name: 'Nunca rodou' },
]

it('mostra totais, resultado de cada teste e o motivo no passo que falhou', () => {
  const html = testReport(tests, false)
  expect(html).toMatch(/Passaram<\/dt><dd>1<[\s\S]*Falharam<\/dt><dd>1<[\s\S]*Não executados<\/dt><dd>1</)
  expect(html).toContain('Chrome, 1,2 s, 390 x 844, teste 1')
  expect(html).toMatch(/<li class="broken">Então vejo o texto [^<]*<p>O texto/)
  expect(html.match(/class="broken"/g)).toHaveLength(1)
  expect(html.indexOf('<h2>Acesso')).toBeLessThan(html.indexOf('<h2>Outra'))
})

it('não executa nada do site testado nem busca recurso externo', () => {
  const html = testReport(tests, false)
  expect(html).not.toMatch(/<script|<b>com<\/b>|<link|<img|src=/)
})

it('nunca leva a senha, e mascara os dados quando a opção está ligada', () => {
  expect(testReport(tests, false)).not.toContain('s3nh4-secreta')
  expect(testReport(tests, false)).toContain('ana@empresa.com')
  expect(testReport(tests, true)).not.toContain('ana@empresa.com')
})
