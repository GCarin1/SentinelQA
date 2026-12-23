import { ChevronRight, ScanEye } from 'lucide-react'
import { useState } from 'react'
import { IMPACT_LABEL, type AccessibilityIssue, type AccessibilityNode, type Impact } from '../../shared/accessibility'
import type { Draft } from '../../shared/types'
import { sentinel } from './bridge'
import { Badge, type Tone } from './ui/Badge'

const TONE: Record<Impact, Tone> = { critical: 'erro', serious: 'erro', moderate: 'aviso', minor: 'neutro' }

/** Resultado da última verificação e a página em que ela foi feita. */
export interface Checked {
  url: string
  issues: AccessibilityIssue[]
  /** Nome do elemento, quando só ele foi verificado. */
  element?: string
}

interface Props {
  url: string
  checked: Checked | null
  setChecked: (checked: Checked) => void
  canReport: boolean
  onDraft: (draft: Draft) => void
  act: (work: Promise<unknown>) => Promise<unknown>
}

export function AccessibilityPanel({ url, checked, setChecked, canReport, onDraft, act }: Props) {
  const [checking, setChecking] = useState(false)
  const verify = () => {
    setChecking(true)
    void act(sentinel.checkAccessibility().then((issues) => setChecked({ url, issues }))).finally(() => setChecking(false))
  }
  return (
    <div className="accessibility scroll">
      <div className="row wrap">
        <button disabled={!url || checking} onClick={verify}>
          <ScanEye size={14} className={checking ? 'pulse' : undefined} aria-hidden />{' '}
          {checking
            ? 'Verificando'
            : !checked
              ? 'Verificar esta página'
              : checked.element
                ? 'Verificar a página inteira'
                : 'Verificar de novo'}
        </button>
        {checked && (
          <IssueCount issues={checked.issues} />
        )}
      </div>
      {checked?.element && (
        <p>
          Só o elemento <strong>{checked.element}</strong> e o que está dentro dele.
        </p>
      )}
      {!checked && (
        <p className="hint">
          Procura contraste baixo, campos sem nome, imagens sem descrição e outros problemas para quem usa teclado ou leitor de tela. A
          verificação automática encontra só parte deles: percorra a página pelo teclado e com um leitor de tela também.
        </p>
      )}
      {checked && checked.url !== url && (
        <p className="warning-text">Este resultado é de {checked.url}. Verifique de novo para esta página.</p>
      )}
      {checked && (
        <IssueList
          issues={checked.issues}
          place="na página"
          show={(node) => void act(sentinel.highlight(node.selector))}
          report={canReport ? (issue, index) => void act(sentinel.reportAccessibility(issue, index).then(onDraft)) : null}
        />
      )}
    </div>
  )
}

export function IssueCount({ issues }: { issues: AccessibilityIssue[] }) {
  const total = issues.reduce((sum, { nodes }) => sum + nodes.length, 0)
  return (
    <span className={issues.length ? undefined : 'ok-text'}>
      {issues.length
        ? `${issues.length} ${issues.length === 1 ? 'problema' : 'problemas'} em ${total} ${total === 1 ? 'elemento' : 'elementos'}`
        : 'Nenhum problema encontrado pela verificação automática.'}
    </span>
  )
}

interface ListProps {
  issues: AccessibilityIssue[]
  /** Onde o elemento aparece: "na página" ou "na tela". */
  place: string
  show: (node: AccessibilityNode) => void
  /** Null com um relato aberto. */
  report: ((issue: AccessibilityIssue, index: number) => void) | null
}

export const IssueList = ({ issues, place, show, report }: ListProps) =>
  issues.map((issue) => (
    <details key={issue.id} className="issue">
      <summary>
        <ChevronRight size={14} aria-hidden />
        <Badge tone={TONE[issue.impact]}>{IMPACT_LABEL[issue.impact]}</Badge>
        <span>{issue.title}</span>
        <small>{issue.nodes.length === 1 ? '1 elemento' : `${issue.nodes.length} elementos`}</small>
      </summary>
      <p className="hint">{issue.description}</p>
      <ul>
        {issue.nodes.map((node, index) => (
          <li key={index}>
            <code>{node.html}</code>
            {node.summary && <p>{node.summary}</p>}
            <div className="row wrap">
              <button onClick={() => show(node)}>Mostrar {place}</button>
              <button
                disabled={!report}
                title={report ? undefined : 'Salve ou descarte o relato aberto antes de começar outro'}
                onClick={() => report?.(issue, index)}
              >
                Relatar bug
              </button>
            </div>
          </li>
        ))}
      </ul>
    </details>
  ))
