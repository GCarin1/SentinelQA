/** Linguagens e ferramentas em que os testes saem, além do Playwright com TypeScript. */
export const AUTOMATION_TARGETS = ['playwright-python', 'selenium-python', 'selenium-ruby', 'cypress', 'robot'] as const
export type AutomationTarget = (typeof AUTOMATION_TARGETS)[number]

export const AUTOMATION_LABEL: Record<AutomationTarget, string> = {
  'playwright-python': 'Python com Playwright',
  'selenium-python': 'Python com Selenium',
  'selenium-ruby': 'Ruby com Selenium',
  cypress: 'JavaScript com Cypress',
  robot: 'Robot Framework',
}

export interface AutomationExport {
  dir: string
  exported: number
  /** Saíram marcados para pular, com o motivo. */
  skipped: { name: string; reason: string }[]
  /** Testes de aplicativo Android, que não existem nestas ferramentas. */
  left: string[]
}
