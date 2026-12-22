export const IMPACTS = ['critical', 'serious', 'moderate', 'minor'] as const
export type Impact = (typeof IMPACTS)[number]
export const IMPACT_LABEL: Record<Impact, string> = { critical: 'Crítico', serious: 'Sério', moderate: 'Moderado', minor: 'Leve' }

export interface AccessibilityNode {
  selector: string
  html: string
  /** O que corrigir, uma linha por motivo. */
  summary: string
}

export interface AccessibilityIssue {
  id: string
  impact: Impact
  title: string
  description: string
  nodes: AccessibilityNode[]
}

/** O que a verificação devolve de dentro da página. */
export interface RawIssue {
  id: string
  impact: string | null
  help: string
  description: string
  nodes: { target: (string | string[])[]; html: string; failureSummary?: string }[]
}

export const toIssues = (raw: RawIssue[]): AccessibilityIssue[] =>
  raw
    .map(({ id, impact, help, description, nodes }) => ({
      id,
      impact: IMPACTS.find((item) => item === impact) ?? 'minor',
      title: help,
      description,
      nodes: nodes.slice(0, 50).map(({ target, html, failureSummary = '' }) => ({
        // Um componente com shadow DOM vem em partes, e só a primeira existe na página.
        selector: String([target[0] ?? ''].flat()[0] ?? ''),
        html: html.slice(0, 500),
        summary: failureSummary
          .split('\n')
          .slice(1)
          .map((line) => line.trim())
          .filter(Boolean)
          .join('\n'),
      })),
    }))
    .sort((a, b) => IMPACTS.indexOf(a.impact) - IMPACTS.indexOf(b.impact))

export const issueText = ({ title, description, impact }: AccessibilityIssue, { summary }: AccessibilityNode): string =>
  [`### Resumo`, `${description}`, '', `Impacto para quem usa leitor de tela, teclado ou tem baixa visão: ${IMPACT_LABEL[impact].toLowerCase()}.`, '', '### O que corrigir', summary || title].join('\n')
