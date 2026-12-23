import { Bug as BugIcon, ChevronRight, FlaskConical, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { levelLabel } from '../../shared/problems'
import { plainUrl, type SecurityReport } from '../../shared/security'
import type { SecurityFinding, SecurityLevel } from '../../shared/security-rules'
import type { Draft } from '../../shared/types'
import { sentinel } from './bridge'
import { Badge } from './ui/Badge'

/** O resultado com o endereço em que foi pedido, só para saber se a página ainda é a mesma. */
export type OpenReport = SecurityReport & { at: string }

interface Props {
  url: string
  report: OpenReport | null
  setReport: (report: OpenReport) => void
  canReport: boolean
  onDraft: (draft: Draft) => void
  onTest: (finding: SecurityFinding) => void
  act: (work: Promise<unknown>) => Promise<unknown>
}

const grave = (level: SecurityLevel) => level === 'critico' || level === 'serio'
export const SecurityBadge = ({ level }: { level: SecurityLevel }) => (
  <Badge tone={grave(level) ? 'erro' : 'aviso'} icon={grave(level) ? X : TriangleAlert}>
    {levelLabel('seguranca', level)}
  </Badge>
)

const month = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const baseDate = (date: string) => month.format(new Date(date)).replaceAll('.', '').replaceAll(' de ', ' ')

/** O que a página aberta deixa à vista. A análise só lê: quem ataca o sistema é outro tipo de teste. */
export function SecurityPanel({ url, report, setReport, canReport, onDraft, onTest, act }: Props) {
  const [checking, setChecking] = useState(false)
  const moved = report !== null && report.at !== plainUrl(url)
  const analyze = () => {
    setChecking(true)
    void act(sentinel.checkSecurity().then((next) => setReport({ ...next, at: plainUrl(url) }))).finally(() => setChecking(false))
  }
  return (
    <div className="accessibility scroll">
      <div className="row wrap">
        <button disabled={!url || checking} onClick={analyze}>
          <ShieldCheck size={14} className={checking ? 'pulse' : undefined} aria-hidden />{' '}
          {checking ? 'Analisando' : report ? 'Analisar de novo' : 'Analisar esta página'}
        </button>
        {report && (
          <span className={report.findings.length ? undefined : 'ok-text'} role="status">
            {report.findings.length === 0
              ? 'Nenhum problema visível nesta página.'
              : report.findings.length === 1
                ? '1 problema'
                : `${report.findings.length} problemas`}
          </span>
        )}
      </div>
      <p className="hint">
        Só lê o que a página já enviou, sem atacar o site. Corrigir tudo aqui não prova que o site é seguro. Valores de cookies, senhas e tokens
        aparecem ocultos.
        {report && ` Base de bibliotecas de ${baseDate(report.base)}.`}
      </p>
      {moved && <p className="warning-text">Este resultado é de {report.url}. Analise de novo para esta página.</p>}
      {report?.findings.map((finding) => (
        <details key={finding.rule} className="issue">
          <summary>
            <ChevronRight size={14} aria-hidden />
            <SecurityBadge level={finding.level} />
            <span>{finding.title}</span>
          </summary>
          <p>{finding.why}</p>
          <ul>
            {finding.elements.map(({ place, evidence, fix }) => (
              <li key={place}>
                <code>{evidence}</code>
                <p>
                  <strong>Como corrigir:</strong> {fix}
                </p>
              </li>
            ))}
          </ul>
          <small>Referência: {finding.standard}</small>
          <div className="row wrap">
            <button
              disabled={!canReport || moved}
              title={moved ? 'Analise de novo para relatar' : canReport ? undefined : 'Salve ou descarte o relato aberto antes de começar outro'}
              aria-label={`Relatar bug: ${finding.title}`}
              onClick={() => void act(sentinel.reportSecurity(finding).then(onDraft))}
            >
              <BugIcon size={14} aria-hidden /> Relatar bug
            </button>
            <button
              disabled={moved}
              title={`Salva um teste que abre esta página e falha com problema de gravidade ${levelLabel('seguranca', finding.level).toLowerCase()} ou pior`}
              aria-label={`Criar teste: ${finding.title}`}
              onClick={() => onTest(finding)}
            >
              <FlaskConical size={14} aria-hidden /> Criar teste
            </button>
          </div>
        </details>
      ))}
    </div>
  )
}
