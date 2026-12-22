import type { BrowserId } from './browsers'
import type { Examples } from './data'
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
  /** Uma execução por linha. Ausente ou null executa uma vez. */
  examples?: Examples | null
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
  /** Índices das linhas de exemplo que falharam. */
  failedExamples?: number[]
  /** Página aberta no momento da falha. Ausente em execuções de versões anteriores. */
  failedPage?: { url: string; viewport: Viewport }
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

type Scenario = Pick<TestCase, 'feature' | 'name' | 'steps' | 'viewport' | 'examples'>
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

export const scenarioKeyword = ({ examples }: Pick<TestCase, 'examples'>): string => (examples ? 'Esquema do Cenário' : 'Cenário')

function table({ columns, rows }: Examples): string[] {
  const lines = [columns, ...rows].map((row) => row.map((cell) => oneLine(cell).replace(/\\/g, '\\\\').replace(/\|/g, '\\|')))
  const widths = columns.map((_, index) => Math.max(...lines.map((row) => row[index]!.length)))
  return lines.map((row) => `      | ${row.map((cell, index) => cell.padEnd(widths[index]!)).join(' | ')} |`)
}

export function toGherkin(test: Scenario): string {
  return [
    '# language: pt',
    `Funcionalidade: ${oneLine(test.feature)}`,
    '',
    `  ${scenarioKeyword(test)}: ${oneLine(test.name)}`,
    ...gherkinLines(test.steps).map((line) => `    ${line}`),
    ...(test.examples ? ['', '    Exemplos:', ...table(test.examples)] : []),
    '',
  ].join('\n')
}

function locator(target: Target): string {
  const selector = target.selectors[0] ?? 'body'
  const text = /^texto=([^|]*)\|([\s\S]*)$/.exec(selector)
  if (!text) return `page.locator(${JSON.stringify(selector)})`
  return `page.locator(${JSON.stringify(text[1])}).filter({ hasText: ${JSON.stringify(text[2])} }).first()`
}

/** `data` são os nomes de dados dos ambientes: no código exportado, eles vêm de variáveis de ambiente. */
export function toPlaywright(test: Scenario, data: string[] = []): string {
  const columns = test.examples?.columns ?? []
  const hasData = (text: string) => [...columns, ...data].some((name) => text.includes(`<${name}>`))
  /** Texto do passo como expressão, com os dados no lugar dos nomes. */
  const js = (text: string, json = false): string => {
    if (!hasData(text)) return JSON.stringify(text)
    const parts = text.split(/<([^<>]+)>/).map((part, index) => {
      if (index % 2 === 0) return part && JSON.stringify(part)
      const value = columns.includes(part) ? `exemplo[${JSON.stringify(part)}]` : data.includes(part) ? `(process.env[${JSON.stringify(part)}] ?? '')` : null
      if (value === null) return JSON.stringify(`<${part}>`)
      return json ? `JSON.stringify(${value}).slice(1, -1)` : value
    })
    return parts.filter(Boolean).join(' + ')
  }
  const lines = test.steps.flatMap((step): string[] => {
    switch (step.action) {
      case 'abrir':
        return [`await page.goto(${js(step.url)})`]
      case 'clicar':
        return [`await ${locator(step.target)}.click()`]
      case 'preencher':
        return [`await ${locator(step.target)}.fill(${step.secret && !hasData(step.value) ? "process.env.SENHA_DE_TESTE ?? ''" : js(step.value)})`]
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
        if (step.body) options.push(`headers: { 'Content-Type': 'application/json' }`, `data: ${js(step.body, true)}`)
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
  const body = (title: string) => [`test(${title}, async ({ page }) => {`, ...lines.map((line) => `  ${line}`), '})']
  return [
    "import { expect, test } from '@playwright/test'",
    '',
    ...(test.viewport ? [`test.use({ viewport: { width: ${test.viewport.width}, height: ${test.viewport.height} } })`, ''] : []),
    ...(test.examples ? rowsAsCode(test.examples) : []),
    ...(test.examples
      ? ['for (const [indice, exemplo] of exemplos.entries()) {', ...body(`${JSON.stringify(`${oneLine(test.name)}, exemplo `)} + (indice + 1)`).map((line) => `  ${line}`), '}']
      : body(JSON.stringify(oneLine(test.name)))),
    '',
  ].join('\n')
}

function rowsAsCode({ columns, rows }: Examples): string[] {
  const row = (cells: string[]) => `  ${JSON.stringify(Object.fromEntries(columns.map((name, index) => [name, cells[index] ?? ''])))},`
  return ['const exemplos = [', ...rows.map(row), ']', '']
}
