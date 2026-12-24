import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { NETWORK_LABEL } from '../../shared/condition'
import { SEVERITIES, SEVERITY_LABEL, type AiChoice, type BugText, type Evidence, type Settings } from '../../shared/types'
import { taskAi } from '../../shared/task-models'
import { AiSelect, aiName } from './AiSelect'
import { messageOf } from './bridge'
import { setUnsaved } from './unsaved'

interface Props {
  initial: BugText
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  ask: (note: string, ai?: AiChoice) => Promise<BugText>
  submit: (text: BugText) => Promise<unknown>
  submitLabel: string
  /** Rótulo da ação que pede o texto à IA e já salva. */
  createLabel?: string
  /** Para um bug já salvo: só salva o que mudou, e sair com mudança pergunta antes. */
  saved?: boolean
}

export function BugForm({ initial, settings, save, ask, submit, submitLabel, createLabel, saved = false }: Props) {
  const [text, setText] = useState(initial)
  const [previous, setPrevious] = useState<BugText | null>(null)
  const [busy, setBusy] = useState<'ia' | 'salvar' | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Trocada só para o próximo pedido. */
  const [picked, setPicked] = useState<AiChoice | null>(null)
  const ai = picked ?? taskAi(settings, 'bug')
  // A severidade também muda no alto do detalhe e na seleção: o formulário acompanha, sem perder o texto.
  useEffect(() => setText((now) => ({ ...now, severity: initial.severity })), [initial.severity])
  // O texto é salvo sem espaços nas pontas.
  const changed = (['title', 'description', 'severity'] as const).some((key) => text[key].trim() !== initial[key].trim())
  useEffect(() => {
    if (!saved) return
    // Sair no meio de um pedido perderia a resposta da IA.
    setUnsaved(changed || busy === 'ia' ? 'o bug' : null)
  }, [changed, busy])
  useEffect(() => () => void (saved && setUnsaved(null)), [])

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
    const answer = await ask([text.title, text.description].filter(Boolean).join('\n\n'), picked ?? undefined)
    setPicked(null)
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
          <select value={text.severity} onChange={({ target }) => setText({ ...text, severity: target.value as BugText['severity'] })}>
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
        <div className={saved ? 'dock' : 'flow'}>
          <AiSelect label="IA" value={ai} ideOnly={settings.ideOnly} onChange={setPicked} />
          <div className="row wrap">
            <button type="button" onClick={() => during('ia', organize)}>
              <Sparkles size={14} className={busy === 'ia' ? 'pulse' : undefined} aria-hidden />{' '}
              {busy === 'ia' ? `Aguardando ${aiName(ai)}` : 'Organizar com IA'}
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
          {!settings.mask && <p className="warning-text">Senhas, tokens e dados pessoais capturados sairão sem mascaramento.</p>}
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <div className="row wrap submit">
            <button className="primary" disabled={saved && !changed}>
              {submitLabel}
            </button>
          </div>
        </div>
      </fieldset>
    </form>
  )
}

/** `only` separa as chamadas de API do resto. */
export function EvidenceFacts({ evidence, only }: { evidence: Evidence; only?: 'api' | 'tecnico' }) {
  const { element, request, viewport, test, app, apis = [] } = evidence
  const facts: [string, string][] = []
  if (only !== 'api') {
    if (app) {
      facts.push(
        ['Aplicativo', `${app.package} ${app.version}`],
        ...(app.activity ? [['Tela', app.activity] as [string, string]] : []),
        ['Aparelho', app.device],
        ...(viewport.width ? [['Tamanho da tela', `${viewport.width} x ${viewport.height} px`] as [string, string]] : []),
      )
    } else facts.push(['Página', evidence.pageUrl], ['Viewport', `${viewport.width} x ${viewport.height}`])
    if (evidence.network) facts.push(['Rede', NETWORK_LABEL[evidence.network]])
    if (test) {
      facts.push(
        ['Teste', test.name],
        ...(app ? [] : [['Navegador', evidence.userAgent] as [string, string]]),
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
    if (app?.steps.length) facts.push(['Passos', app.steps.join('\n')])
    if (app?.element) {
      const { label, kind, locator, resourceId, description, text, className, box } = app.element
      facts.push(
        ['Elemento', [label, kind].filter(Boolean).join(', ')],
        ['Localizador', locator],
        ...([['Identificador', resourceId], ['Descrição', description], ['Texto', text]] as [string, string][]).filter(([, value]) => value),
        ['Classe', className],
        ['Dimensões', `${box.width} x ${box.height} px`],
        ['Posição', `x ${box.x}, y ${box.y}`],
      )
    }
    if (app?.crash) facts.push(['Registro do fechamento', app.crash])
    if (evidence.consoleErrors.length) facts.push(['Console', evidence.consoleErrors.join('\n')])
  }
  if (only !== 'tecnico') {
    if (request) {
      facts.push(
        ['Requisição', `${request.method} ${request.url}`],
        ['Status', request.status === null ? (request.error ?? 'Sem resposta') : `${request.status} ${request.statusText}`],
        ['Duração', request.durationMs === null ? 'Não medida' : `${request.durationMs} ms`],
        ['Enviado', request.requestBody ?? 'Sem corpo'],
        ['Resposta', request.responseBody ?? 'Sem corpo'],
      )
    }
    for (const api of apis) {
      facts.push([
        app ? 'Chamada de API' : 'API acionada',
        [
          `${api.method} ${api.url}`,
          api.status === null ? (api.error ?? 'Sem resposta') : `${api.status} ${api.statusText}`.trim(),
          ...(api.requestBody ? [`Enviado: ${api.requestBody}`] : []),
          ...(api.responseBody ? [`Resposta: ${api.responseBody}`] : []),
        ].join('\n'),
      ])
    }
  }
  return (
    <dl className="facts">
      {facts.map(([label, value], index) => (
        <div key={index}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
