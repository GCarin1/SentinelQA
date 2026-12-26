import { useEffect, useId, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { fillText, joinNames, missingSections, onlyStart, readyToFill, titleText, withoutBlank, withSections, withStart, type BugSection } from '../../shared/bug-template'
import { NETWORK_LABEL } from '../../shared/condition'
import { SEVERITIES, SEVERITY_LABEL, type AiChoice, type BugText, type Evidence, type Settings } from '../../shared/types'
import { taskAi } from '../../shared/task-models'
import { AiSelect, aiName } from './AiSelect'
import { messageOf } from './bridge'
import { setUnsaved } from './unsaved'

interface Props {
  initial: BugText
  /** O que já estava escrito quando a pessoa saiu da página. */
  kept?: BugText
  onText?: (text: BugText, changed: boolean) => void
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  ask: (note: string, ai?: AiChoice) => Promise<BugText>
  submit: (text: BugText) => Promise<unknown>
  submitLabel: string
  /** Rótulo da ação que pede o texto à IA e já salva. */
  createLabel?: string
  /** Outro destino para o texto como ele está, mesmo incompleto. */
  other?: { label: string; run: (text: BugText) => Promise<unknown> }
  /** Para um bug já salvo: só salva o que mudou, e sair com mudança pergunta antes. */
  saved?: boolean
  /** Modelo do relato: o começo do título e as seções que não podem ficar vazias. Um bug já salvo não é conferido. */
  template?: { start: string; sections: BugSection[] }
  /** Seções que o agente deixou vazias neste bug salvo. O cursor abre na primeira. */
  complete?: BugSection[]
}

const NO_SECTIONS: BugSection[] = []

export function BugForm({ initial, kept, onText, settings, save, ask, submit, submitLabel, createLabel, other, saved = false, template, complete = NO_SECTIONS }: Props) {
  const { start, sections } = template ?? { start: '', sections: NO_SECTIONS }
  // O que o modelo já escreveu não conta como mudança da pessoa.
  const [opening] = useState<BugText>(() => ({
    ...initial,
    title: start ? withStart(start, initial.title) + (initial.title.trim() ? '' : ' ') : initial.title,
    description: complete.length ? readyToFill(initial.description, complete).text : withSections(initial.description, sections),
  }))
  const [text, setText] = useState(kept ?? opening)
  const help = useId()
  const title = useRef<HTMLInputElement>(null)
  const description = useRef<HTMLTextAreaElement>(null)
  /** Onde pôr o cursor depois que o texto novo estiver na tela. */
  const [cursor, setCursor] = useState<{ at: number } | null>(() => (complete.length ? { at: readyToFill(initial.description, complete).at } : null))
  const [titleError, setTitleError] = useState('')
  const [asked, setAsked] = useState<{ missing: BugSection[]; byAi: boolean } | null>(null)
  // A mensagem fica até a seção ser preenchida, e diz só o que ainda falta.
  const missing = asked ? missingSections(text.description, asked.missing) : NO_SECTIONS
  const [previous, setPrevious] = useState<BugText | null>(null)
  const [busy, setBusy] = useState<'ia' | 'salvar' | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Trocada só para o próximo pedido. */
  const [picked, setPicked] = useState<AiChoice | null>(null)
  const ai = picked ?? taskAi(settings, 'bug')
  // A severidade também muda no alto do detalhe e na seleção: o formulário acompanha, sem perder o texto.
  const severity = useRef(initial.severity)
  useEffect(() => {
    if (severity.current === initial.severity) return
    severity.current = initial.severity
    setText((now) => ({ ...now, severity: initial.severity }))
  }, [initial.severity])
  // O texto é salvo sem espaços nas pontas.
  const changed = text.severity !== initial.severity || (['title', 'description'] as const).some((key) => ![initial[key].trim(), opening[key].trim()].includes(text[key].trim()))
  useEffect(() => onText?.(text, changed), [text])
  useEffect(() => {
    if (!saved) return
    // Sair no meio de um pedido perderia a resposta da IA.
    setUnsaved(changed || busy === 'ia' ? 'o bug' : null)
  }, [changed, busy])
  useEffect(() => () => void (saved && setUnsaved(null)), [])

  useEffect(() => {
    if (!start) return
    const field = title.current
    field?.focus()
    field?.setSelectionRange(field.value.length, field.value.length)
  }, [])
  useEffect(() => {
    const field = description.current
    if (!cursor || !field) return
    field.focus()
    field.setSelectionRange(cursor.at, cursor.at)
    // Em uma janela baixa, o aviso ficaria atrás do botão de salvar.
    document.getElementById(`${help}-falta`)?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  /** Diz o que falta e leva ao campo, sem perder o que foi escrito. */
  const incomplete = (now: BugText, byAi = false): boolean => {
    if (!template) return false
    if (onlyStart(start, now.title)) {
      setTitleError(titleText(start))
      title.current?.focus()
      return true
    }
    const left = missingSections(now.description, sections)
    if (!left.length) return false
    const { text: next, at } = readyToFill(now.description, sections)
    setText({ ...now, description: next })
    setAsked({ missing: left, byAi })
    setCursor({ at })
    return true
  }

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
    // Títulos sem texto e o começo do modelo não dizem nada à IA.
    const answer = await ask([onlyStart(start, text.title) ? '' : text.title, template ? withoutBlank(text.description) : text.description].filter(Boolean).join('\n\n'), picked ?? undefined)
    setPicked(null)
    setPrevious(text)
    setText(answer)
    setTitleError('')
    setAsked(null)
    return answer
  }

  const createWithAi = async () => {
    let answer: BugText | null = null
    await during('ia', async () => {
      const found = await organize()
      // Um relato incompleto fica no formulário, para a pessoa terminar.
      if (template && (onlyStart(start, found.title) || missingSections(found.description, sections).length)) answer = found
      else await submit(found)
    })
    if (answer) incomplete(answer, true)
  }

  return (
    <form
      className="bug-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (!incomplete(text)) void during('salvar', () => submit(text))
      }}
    >
      <fieldset disabled={busy !== null}>
        <label>
          Título
          <input
            ref={title}
            value={text.title}
            required
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? `${help}-titulo` : undefined}
            onChange={({ target }) => {
              setText({ ...text, title: target.value })
              if (!onlyStart(start, target.value)) setTitleError('')
            }}
          />
        </label>
        {titleError && (
          <p className="error-text" id={`${help}-titulo`} role="alert">
            {titleError}
          </p>
        )}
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
            ref={description}
            rows={9}
            aria-invalid={missing.length ? true : undefined}
            aria-describedby={[missing.length && `${help}-falta`, sections.length && `${help}-secoes`].filter(Boolean).join(' ') || undefined}
            placeholder="O que aconteceu e o que você esperava? Uma frase já ajuda a IA."
            value={text.description}
            onChange={({ target }) => setText({ ...text, description: target.value })}
          />
        </label>
        {missing.length > 0 && (
          <p className="error-text" id={`${help}-falta`} role="alert">
            {asked!.byAi ? `A IA não preencheu ${joinNames(missing)}. Complete e salve.` : fillText(missing)}
          </p>
        )}
        {sections.length > 0 && (
          <p className="hint" id={`${help}-secoes`}>
            {sections.length === 1 ? 'Obrigatória' : 'Obrigatórias'}: {joinNames(sections)}.
          </p>
        )}
        <div className={saved ? 'dock' : 'flow'}>
          <AiSelect label="IA" value={ai} ideOnly={settings.ideOnly} onChange={setPicked} />
          <div className="row wrap">
            <button type="button" onClick={() => during('ia', organize)}>
              <Sparkles size={14} className={busy === 'ia' ? 'pulse' : undefined} aria-hidden />{' '}
              {busy === 'ia' ? `Aguardando ${aiName(ai)}` : 'Organizar com IA'}
            </button>
            {createLabel && (
              <button type="button" onClick={() => void createWithAi()}>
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
            {other && (
              <button type="button" onClick={() => void during('salvar', () => other.run(text))}>
                {other.label}
              </button>
            )}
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
