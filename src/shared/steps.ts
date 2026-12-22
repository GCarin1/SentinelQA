import type { BrowserId } from './browsers'
import type { Viewport } from './types'

/** Elemento alvo: um nome para pessoas e seletores em ordem de preferência para o motor. */
export interface Target {
  label: string
  /** CSS, ou `texto=<tag>|<texto exato>`. */
  selectors: string[]
}

export type Step =
  | { action: 'abrir'; url: string }
  | { action: 'clicar'; target: Target }
  | { action: 'preencher'; target: Target; value: string; secret?: boolean }
  | { action: 'selecionar'; target: Target; value: string }
  | { action: 'tecla'; value: string }
  | { action: 'ver-texto'; value: string }
  | { action: 'nao-ver-texto'; value: string }
  | { action: 'ver-elemento'; target: Target }
  | { action: 'ver-url'; value: string }
  | { action: 'requisicao'; method: string; url: string; body?: string; status: number; contains?: string }

export const KEYS = ['Enter', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp'] as const
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const

export interface TestCase {
  id: number
  feature: string
  name: string
  steps: Step[]
  viewport: Viewport | null
  createdAt: string
  lastRun: TestRun | null
}

export interface TestRun {
  startedAt: string
  durationMs: number
  ok: boolean
  /** Índice do passo que falhou. */
  failedStep: number | null
  message: string | null
  browser: BrowserId
  /** Ausente ou vazio quando usou os endereços gravados. */
  environment?: string
}

const quote = (text: string) => `"${text.replace(/\s+/g, ' ').replace(/"/g, "'")}"`

export function describeStep(step: Step): string {
  switch (step.action) {
    case 'abrir':
      return `abro ${quote(step.url)}`
    case 'clicar':
      return `clico em ${quote(step.target.label)}`
    case 'preencher':
      return `preencho ${quote(step.target.label)} com ${step.secret ? 'a senha de teste' : quote(step.value)}`
    case 'selecionar':
      return `seleciono ${quote(step.value)} em ${quote(step.target.label)}`
    case 'tecla':
      return `pressiono a tecla ${quote(step.value)}`
    case 'ver-texto':
      return `vejo o texto ${quote(step.value)}`
    case 'nao-ver-texto':
      return `não vejo o texto ${quote(step.value)}`
    case 'ver-elemento':
      return `vejo o elemento ${quote(step.target.label)}`
    case 'ver-url':
      return `o endereço contém ${quote(step.value)}`
    case 'requisicao':
      return `a requisição ${step.method} ${quote(step.url)}${step.body ? ` com o corpo ${quote(step.body)}` : ''} retorna ${step.status}${
        step.contains ? ` e contém ${quote(step.contains)}` : ''
      }`
  }
}

/** Passo que confere um resultado, em vez de agir. */
export const isCheck = (step: Step): boolean => /^(ver-|nao-ver|requisicao)/.test(step.action)

function keyword(step: Step): string {
  if (step.action === 'abrir') return 'Dado que'
  return isCheck(step) ? 'Então' : 'Quando'
}

/** Uma linha de Gherkin por passo, na mesma ordem dos passos. */
export function gherkinLines(steps: Step[]): string[] {
  let previous = ''
  return steps.map((step) => {
    const word = keyword(step)
    const line = `${word === previous ? 'E' : word} ${describeStep(step)}`
    previous = word
    return line
  })
}

type Scenario = Pick<TestCase, 'feature' | 'name' | 'steps' | 'viewport'>
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

export function toGherkin(test: Scenario): string {
  return [
    '# language: pt',
    `Funcionalidade: ${oneLine(test.feature)}`,
    '',
    `  Cenário: ${oneLine(test.name)}`,
    ...gherkinLines(test.steps).map((line) => `    ${line}`),
    '',
  ].join('\n')
}

function locator(target: Target): string {
  const selector = target.selectors[0] ?? 'body'
  const text = /^texto=([^|]*)\|([\s\S]*)$/.exec(selector)
  if (!text) return `page.locator(${JSON.stringify(selector)})`
  return `page.locator(${JSON.stringify(text[1])}).filter({ hasText: ${JSON.stringify(text[2])} }).first()`
}

export function toPlaywright(test: Scenario): string {
  const lines = test.steps.flatMap((step): string[] => {
    const js = JSON.stringify
    switch (step.action) {
      case 'abrir':
        return [`await page.goto(${js(step.url)})`]
      case 'clicar':
        return [`await ${locator(step.target)}.click()`]
      case 'preencher':
        return [`await ${locator(step.target)}.fill(${step.secret ? "process.env.SENHA_DE_TESTE ?? ''" : js(step.value)})`]
      case 'selecionar':
        return [`await ${locator(step.target)}.selectOption({ label: ${js(step.value)} })`]
      case 'tecla':
        return [`await page.keyboard.press(${js(step.value)})`]
      case 'ver-texto':
        return [`await expect(page.locator('body')).toContainText(${js(step.value)})`]
      case 'nao-ver-texto':
        return [`await expect(page.locator('body')).not.toContainText(${js(step.value)})`]
      case 'ver-elemento':
        return [`await expect(${locator(step.target)}).toBeVisible()`]
      case 'ver-url':
        return [`await expect.poll(() => page.url()).toContain(${js(step.value)})`]
      case 'requisicao': {
        const options = [`method: ${js(step.method)}`]
        if (step.body) options.push(`headers: { 'Content-Type': 'application/json' }`, `data: ${js(step.body)}`)
        return [
          '{',
          `  const response = await page.request.fetch(${js(step.url)}, { ${options.join(', ')} })`,
          `  expect(response.status()).toBe(${step.status})`,
          ...(step.contains ? [`  expect(await response.text()).toContain(${js(step.contains)})`] : []),
          '}',
        ]
      }
    }
  })
  return [
    "import { expect, test } from '@playwright/test'",
    '',
    ...(test.viewport ? [`test.use({ viewport: { width: ${test.viewport.width}, height: ${test.viewport.height} } })`, ''] : []),
    `test(${JSON.stringify(oneLine(test.name))}, async ({ page }) => {`,
    ...lines.map((line) => `  ${line}`),
    '})',
    '',
  ].join('\n')
}

/** Senhas não acompanham um teste que sai do computador. */
export function withoutSecrets(steps: Step[]): Step[] {
  return steps.map((step) => (step.action === 'preencher' && step.secret ? { ...step, value: '' } : step))
}
