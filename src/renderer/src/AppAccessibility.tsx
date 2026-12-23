import { ScanEye, X } from 'lucide-react'
import type { AccessibilityIssue, AccessibilityNode } from '../../shared/accessibility'
import type { AppCheck } from '../../shared/app-accessibility'
import { IssueCount, IssueList } from './AccessibilityPanel'

interface Props {
  check: AppCheck | null
  checking: boolean
  ready: boolean
  verify: () => void
  show: (node: AccessibilityNode) => void
  report: ((issue: AccessibilityIssue, index: number) => void) | null
  close: () => void
}

/** Problemas de acessibilidade da tela aberta no celular, com a imagem parada ao lado. */
export function AppAccessibility({ check, checking, ready, verify, show, report, close }: Props) {
  return (
    <aside className="report scroll api-panel" aria-label="Acessibilidade da tela">
      <header className="row">
        <h2>Acessibilidade</h2>
        <button className="icon" aria-label="Fechar a acessibilidade" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="accessibility">
        <div className="row wrap">
          <button className={check ? undefined : 'primary'} disabled={!ready || checking} onClick={verify}>
            <ScanEye size={14} className={checking ? 'pulse' : undefined} aria-hidden />{' '}
            {checking ? 'Verificando' : check ? 'Verificar de novo' : 'Verificar esta tela'}
          </button>
          {check && <IssueCount issues={check.issues} />}
        </div>
        {!check && (
          <p className="hint">
            Procura botões e campos sem nome, área de toque pequena, texto com pouco contraste e outros problemas na tela aberta. A
            verificação automática encontra só parte deles: percorra o aplicativo com o TalkBack também.
          </p>
        )}
        {check && !check.contrast && <p className="warning-text">O contraste não foi medido, porque a imagem desta tela não pôde ser lida.</p>}
        {check?.screen.webview && <p className="hint">Parte desta tela é uma página web, que fica fora desta verificação.</p>}
        {check && <IssueList issues={check.issues} place="na tela" show={show} report={report} />}
      </div>
    </aside>
  )
}
