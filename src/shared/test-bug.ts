import { appEvidence, cleanApp, NO_IMAGE } from './app-bug'
import { placeOf } from './browsers'
import { allData, redact, secretColumns, type Datum } from './data'
import { inEnvironment, type Environment } from './environments'
import { expandSteps, openMethods, type Method } from './methods'
import { BUG_SEVERITY, problemBugText } from './problems'
import { appOf, gherkinLines, type TestCase, type TestRun } from './steps'
import type { Draft, Evidence, Viewport } from './types'

/** Nome da captura que vem da tela guardada no teste. */
export const FAILURE_IMAGE = 'falha.png'
/** A mesma captura, da primeira tentativa de uma execução que repetiu. */
export const FIRST_FAILURE_IMAGE = 'primeira-falha.png'

/** Relato preenchido com a última falha de um teste. As senhas usadas na execução ficam de fora. */
export function bugFromFailure(test: TestCase, environments: Environment[], defaultViewport: Viewport, general: Datum[] = []): { title: string; description: string; evidence: Evidence } {
  const { lastRun: run } = test
  if (!run || run.ok || run.failedStep === null) throw new Error('A última execução deste teste não falhou.')
  return report(test, run, run.failedStep, run.message ?? 'Falhou.', run.failedPage?.url, environments, defaultViewport, general)
}

/** Relato de um problema que uma verificação do teste encontrou, mesmo que ele não tenha derrubado o teste. */
export function bugFromProblem(test: TestCase, methods: Method[], index: number, environments: Environment[], defaultViewport: Viewport, general: Datum[] = []): Pick<Draft, 'title' | 'description' | 'severity' | 'evidence'> {
  const { lastRun: run } = test
  const problem = run?.problems?.[index]
  if (!run || !problem) throw new Error('Este problema não está mais no resultado. Execute o teste de novo.')
  const same = (item: { step: number; part?: number }) => item.step === problem.step && item.part === problem.part
  const position = expandSteps(test.steps, methods).from.findIndex(same)
  if (position < 0) throw new Error('O passo mudou depois desta execução. Execute o teste de novo.')
  const { evidence } = report(openMethods(test, methods), run, position, problem.title, run.checked?.find(same)?.url, environments, defaultViewport, general)
  return {
    title: problem.title,
    severity: BUG_SEVERITY[problem.level],
    description: problemBugText(problem),
    evidence: { ...evidence, test: { ...evidence.test!, rule: problem.rule } },
  }
}

function report(test: TestCase, run: TestRun, failedStep: number, reason: string, page: string | undefined, environments: Environment[], defaultViewport: Viewport, general: Datum[]): { title: string; description: string; evidence: Evidence } {
  const { examples } = test
  const environment = run.environment ?? ''
  const chosen = environments.find(({ name }) => name === environment)
  // O ambiente pode ter mudado de nome depois da execução: valem os segredos de todos.
  const data = allData({ environments, data: general })
  const clean = (text: string) => redact(text, test, data)
  // Um ambiente excluído depois da execução deixa os endereços gravados no teste.
  const steps = (chosen ? inEnvironment(test.steps, environments, environment) : test.steps).slice(0, failedStep + 1)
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
  const message = clean(reason)

  const failure = {
    id: test.id,
    name: clean(test.name),
    feature: clean(test.feature),
    steps: lines,
    message,
    environment,
    example: row && values ? `${line! + 1} (${values.join(', ')})` : null,
  }
  const app = appOf(test.steps)
  const { viewport: size, ...at } = run.failedApp ?? { package: app ?? '', version: '', activity: '', crash: null, notice: NO_IMAGE.antiga, viewport: { width: 0, height: 0 } }

  return {
    title: `Falha no teste ${clean(test.name)}`,
    description: `Resultado atual: ${message}\n\nResultado esperado: ${expected}`,
    evidence: { ...(run.network && { network: run.network }), ...(app ? { ...appEvidence(cleanApp({ ...at, device: placeOf(run), element: null, steps: [] }, clean), size, run.startedAt), test: failure } : {
      pageUrl: clean(page || (opened?.action === 'abrir' ? opened.url : '')),
      pageTitle: '',
      viewport: run.failedPage?.viewport ?? test.viewport ?? defaultViewport,
      userAgent: placeOf(run),
      capturedAt: run.startedAt,
      element: null,
      request: null,
      consoleErrors: [],
      test: failure,
    }) },
  }
}
