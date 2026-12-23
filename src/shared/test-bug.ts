import { placeOf } from './browsers'
import { allData, redact, secretColumns, type Datum } from './data'
import { inEnvironment, type Environment } from './environments'
import { gherkinLines, type TestCase } from './steps'
import type { Evidence, Viewport } from './types'

/** Nome da captura que vem da tela guardada no teste. */
export const FAILURE_IMAGE = 'falha.png'

/** Relato preenchido com a última falha de um teste. As senhas usadas na execução ficam de fora. */
export function bugFromFailure(test: TestCase, environments: Environment[], defaultViewport: Viewport, general: Datum[] = []): { title: string; description: string; evidence: Evidence } {
  const { lastRun: run, examples } = test
  if (!run || run.ok || run.failedStep === null) throw new Error('A última execução deste teste não falhou.')
  const environment = run.environment ?? ''
  const chosen = environments.find(({ name }) => name === environment)
  // O ambiente pode ter mudado de nome depois da execução: valem os segredos de todos.
  const data = allData({ environments, data: general })
  const clean = (text: string) => redact(text, test, data)
  // Um ambiente excluído depois da execução deixa os endereços gravados no teste.
  const steps = (chosen ? inEnvironment(test.steps, environments, environment) : test.steps).slice(0, run.failedStep + 1)
  const lines = gherkinLines(steps).map(clean)
  const opened = steps.findLast((step) => step.action === 'abrir')

  const hidden = secretColumns(test)
  const line = run.failedExamples?.[0]
  const row = line === undefined ? undefined : examples?.rows[line]
  const values = examples?.columns.map((name, index) => `${name}: ${hidden.includes(name) ? '(senha)' : clean(row?.[index] ?? '')}`)
  // Na frase do resultado esperado, o valor diz mais que o nome da coluna.
  const expected = (examples?.columns ?? []).reduce(
    (text, name, index) => (row && !hidden.includes(name) ? text.replaceAll(`<${name}>`, () => clean(row[index] ?? '')) : text),
    lines.at(-1)!,
  )
  const message = clean(run.message ?? 'Falhou.')

  return {
    title: `Falha no teste ${clean(test.name)}`,
    description: `Resultado atual: ${message}\n\nResultado esperado: ${expected}`,
    evidence: {
      pageUrl: clean(run.failedPage?.url || (opened?.action === 'abrir' ? opened.url : '')),
      pageTitle: '',
      viewport: run.failedPage?.viewport ?? test.viewport ?? defaultViewport,
      userAgent: placeOf(run),
      capturedAt: run.startedAt,
      element: null,
      request: null,
      consoleErrors: [],
      test: {
        id: test.id,
        name: clean(test.name),
        feature: clean(test.feature),
        steps: lines,
        message,
        environment,
        example: row && values ? `${line! + 1} (${values.join(', ')})` : null,
      },
    },
  }
}
