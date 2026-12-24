import { useState } from 'react'
import { messageOf, sentinel } from '../bridge'
import { Modal } from '../ui/Dialog'
import type { BlockProps, SearchItem } from './common'

/** Arquivo para o suporte. */
export const diagnosticItems: SearchItem[] = [{ id: 'gerar-diagnostico', label: 'Gerar diagnóstico', words: 'log erro suporte ajuda registro sistema' }]

export function DiagnosticBlock({ notify }: BlockProps) {
  const [text, setText] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  /** Aparece dentro da janela: o aviso comum ficaria atrás dela. */
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const fail = (error: unknown) => setResult({ ok: false, text: messageOf(error) })
  return (
    <>
      <h3>Diagnóstico</h3>
      <p className="hint">Um arquivo de texto para enviar a quem dá suporte. Nada sai deste computador sem você mandar.</p>
      <button
        id="gerar-diagnostico"
        aria-disabled={working || undefined}
        onClick={() => {
          if (working) return
          setWorking(true)
          setResult(null)
          void sentinel
            .diagnostic()
            .then(setText, (error) => notify({ kind: 'erro', text: messageOf(error) }))
            .finally(() => setWorking(false))
        }}
      >
        {working ? 'Gerando diagnóstico' : 'Gerar diagnóstico'}
      </button>
      {text !== null && (
        <Modal title="O que vai no diagnóstico" wide close={() => setText(null)}>
          <pre className="diagnostic" tabIndex={0} aria-label="Texto do diagnóstico">
            {text}
          </pre>
          <p className="hint">Não inclui endereços, nomes de projetos, testes ou bugs, senhas, chaves nem o que foi enviado à IA.</p>
          <p className={result && !result.ok ? 'error-text' : 'ok-text'} role="status">
            {result?.text}
          </p>
          <div className="row end">
            <button
              onClick={() => void sentinel.saveDiagnostic().then((file) => file && setResult({ ok: true, text: `Diagnóstico salvo em ${file}` }), fail)}
            >
              Salvar arquivo
            </button>
            <button onClick={() => void sentinel.copyText(text).then(() => setResult({ ok: true, text: 'Diagnóstico copiado.' }), fail)}>Copiar</button>
            <button onClick={() => setText(null)}>Fechar</button>
          </div>
        </Modal>
      )}
    </>
  )
}
