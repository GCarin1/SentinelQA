import { markOf, placeOf } from './accepted'
import type { Found, ProblemLevel } from './problems'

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
  tags?: string[]
  nodes: { target: (string | string[])[]; html: string; failureSummary?: string }[]
}

/** O que corrigir, sem a frase que abre a lista. */
const fixes = (summary: string): string =>
  summary
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')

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
        summary: fixes(failureSummary),
      })),
    }))
    .sort((a, b) => IMPACTS.indexOf(a.impact) - IMPACTS.indexOf(b.impact))

export const issueText = ({ title, description, impact }: AccessibilityIssue, { summary }: AccessibilityNode): string =>
  [`### Resumo`, `${description}`, '', `Impacto para quem usa leitor de tela, teclado ou tem baixa visão: ${IMPACT_LABEL[impact].toLowerCase()}.`, '', '### O que corrigir', summary || title].join('\n')

export const WCAG_LEVELS = ['A', 'AA'] as const
export type WcagLevel = (typeof WCAG_LEVELS)[number]
const VERSIONS = ['2', '21', '22']
/** Etiquetas do axe para o nível. O AA inclui o A. */
export const wcagTags = (level: WcagLevel): string[] => VERSIONS.flatMap((version) => (level === 'AA' ? [`wcag${version}a`, `wcag${version}aa`] : [`wcag${version}a`]))

const LEVEL_OF: Record<Impact, ProblemLevel> = { critical: 'critico', serious: 'serio', moderate: 'moderado', minor: 'leve' }
export const IMPACT_OF = Object.fromEntries(Object.entries(LEVEL_OF).map(([impact, level]) => [level, impact])) as Record<ProblemLevel, Impact>

/** Critério e nível, como "WCAG 1.4.3, nível AA". */
export function standardOf(tags: string[]): string {
  const criteria = tags.flatMap((tag) => /^wcag(\d)(\d)(\d+)$/.exec(tag)?.slice(1).join('.') ?? [])
  const level = tags.map((tag) => /^wcag\d+(a+)$/.exec(tag)?.[1]?.toUpperCase()).find(Boolean)
  return criteria.length ? `WCAG ${criteria.join(' e ')}${level ? `, nível ${level}` : ''}` : ''
}

export const toFound = (raw: RawIssue[]): Found[] =>
  raw.map(({ id, impact, help, description, tags = [], nodes }) => ({
    kind: 'acessibilidade',
    rule: id,
    standard: standardOf(tags),
    level: LEVEL_OF[IMPACTS.find((item) => item === impact) ?? 'minor'],
    title: help,
    why: description,
    elements: nodes.map(({ target, html, failureSummary = '' }) => ({ place: placeOf(target), evidence: html.slice(0, 300), fix: fixes(failureSummary), mark: markOf(html) })),
  }))
