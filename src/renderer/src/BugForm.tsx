import { useState, type ReactNode } from 'react'
import { CONNECTOR_NAME } from '../../shared/connectors'
import { SEVERITIES, SEVERITY_LABEL, type BugText, type Evidence, type Settings } from '../../shared/types'
import { messageOf } from './bridge'

interface Props {
  initial: BugText
  evidence: Evidence
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  ask: (note: string) => Promise<BugText>
  submit: (text: BugText) => Promise<unknown>
  submitLabel: string
  /** Rótulo da ação que pede o texto à IA e já salva. */
  createLabel?: string
  actions?: ReactNode
}

export function BugForm({ initial, evidence, settings, save, ask, submit, submitLabel, createLabel, actions }: Props) {
  const [text, setText] = useState(initial)
  const [previous, setPrevious] = useState<BugText | null>(null)
  const [busy, setBusy] = useState<'ia' | 'salvar' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ai = CONNECTOR_NAME[settings.connector]

  const during = async (kind: 'ia' | 'salvar', work: () => Promise<unknown>) => {
    setBusy(kind)
    setError(null)
    try {
      await work()
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }
  const organize = async () => {
    const answer = await ask([text.title, text.description].filter(Boolean).join('\n\n'))
    setPrevious(text)
    setText(answer)
    return answer
  }

  return (
    <form
      className="bug-form"
      onSubmit={(event) => {
        event.preventDefault()
        void during('salvar', () => submit(text))
      }}
    >
      <fieldset disabled={busy !== null}>
        <label>
          Título
          <input value={text.title} required onChange={({ target }) => setText({ ...text, title: target.value })} />
        </label>
        <label>
          Severidade
          <select
            value={text.severity}
            onChange={({ target }) => setText({ ...text, severity: target.value as BugText['severity'] })}
          >
            {SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {SEVERITY_LABEL[severity]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Descrição
          <textarea
            rows={9}
            placeholder="O que aconteceu e o que você esperava? Uma frase já ajuda a IA."
            value={text.description}
            onChange={({ target }) => setText({ ...text, description: target.value })}
          />
        </label>
        <div className="row wrap">
          <button type="button" onClick={() => during('ia', organize)}>
            {busy === 'ia' ? `Aguardando ${ai}` : `Organizar com ${ai}`}
          </button>
          {createLabel && (
            <button type="button" onClick={() => during('ia', async () => submit(await organize()))}>
              {createLabel}
            </button>
          )}
          {previous && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setText(previous)
                setPrevious(null)
              }}
            >
              Voltar ao meu texto
            </button>
          )}
        </div>
        <label className="check">
          <input type="checkbox" checked={settings.mask} onChange={({ target }) => void save({ mask: target.checked })} />
          Mascarar dados sensíveis ao enviar à IA e ao exportar
        </label>
        {!settings.mask && (
          <p className="warning-text">Senhas, tokens e dados pessoais capturados sairão sem mascaramento.</p>
        )}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="row wrap">
          <button className="primary">{submitLabel}</button>
          {actions}
        </div>
      </fieldset>
      <EvidenceFacts evidence={evidence} />
    </form>
  )
}

function EvidenceFacts({ evidence }: { evidence: Evidence }) {
  const { element, request, viewport, test } = evidence
  const facts: [string, string][] = [
    ['Página', evidence.pageUrl],
    ['Viewport', `${viewport.width} x ${viewport.height}`],
  ]
  if (test) {
    facts.push(
      ['Teste', test.name],
      ['Navegador', evidence.userAgent],
      ...(test.environment ? [['Ambiente', test.environment] as [string, string]] : []),
      ...(test.example ? [['Exemplo', test.example] as [string, string]] : []),
      ['Falha', test.message],
      ['Passos', test.steps.join('\n')],
    )
  }
  if (element) {
    facts.push(
      ['Seletor', element.selector],
      ['Dimensões', `${element.box.width} x ${element.box.height} px`],
      ['Posição', `x ${element.box.x}, y ${element.box.y}`],
      ...Object.entries(element.styles),
    )
  }
  if (request) {
    facts.push(
      ['Requisição', `${request.method} ${request.url}`],
      ['Status', request.status === null ? (request.error ?? 'Sem resposta') : `${request.status} ${request.statusText}`],
      ['Duração', request.durationMs === null ? 'Não medida' : `${request.durationMs} ms`],
      ['Enviado', request.requestBody ?? 'Sem corpo'],
      ['Resposta', request.responseBody ?? 'Sem corpo'],
    )
  }
  if (evidence.consoleErrors.length) facts.push(['Console', evidence.consoleErrors.join('\n')])
  return (
    <dl className="facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
