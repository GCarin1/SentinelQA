import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { BUG_SECTIONS, checkBugTemplate, TITLE_FIELDS, titleStart, withStart, type BugSection } from '../../../shared/bug-template'
import { SEVERITIES, SEVERITY_LABEL } from '../../../shared/types'
import { messageOf, sentinel, useEvent } from '../bridge'
import { useUnsaved } from '../unsaved'
import { SelectSetting, type BlockProps, type SearchItem } from './common'

/** Modelo do relato. */
export const bugTemplateItems: SearchItem[] = [
  { id: 'severidade-inicial', label: 'Severidade de um relato novo', words: 'modelo do relato padrão gravidade prioridade' },
  { id: 'secoes-obrigatorias', label: 'Seções obrigatórias', words: 'modelo do relato campos template passos para reproduzir resultado esperado atual resumo' },
  { id: 'comeco-do-titulo', label: 'Começo do título', words: 'modelo do relato prefixo formato padrão ambiente página projeto' },
]

export function BugTemplateBlock({ settings: { bugTemplate: saved }, reload, notify }: BlockProps) {
  const project = useEvent('project', null)
  const help = useId()
  const field = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(saved)
  const [error, setError] = useState('')
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  useUnsaved('o modelo do relato', changed)
  // Um perfil importado pode trazer outro modelo.
  useEffect(() => setDraft(saved), [JSON.stringify(saved)])

  const toggle = (section: BugSection, on: boolean) => setDraft({ ...draft, sections: BUG_SECTIONS.filter((item) => (item === section ? on : draft.sections.includes(item))) })
  const insert = (name: string) => {
    const { selectionStart, selectionEnd, value } = field.current!
    const [from, to] = [selectionStart ?? value.length, selectionEnd ?? value.length]
    setDraft({ ...draft, title: `${value.slice(0, from)}{${name}}${value.slice(to)}` })
    setError('')
    const at = from + name.length + 2
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(at, at)
    })
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      const next = checkBugTemplate(draft)
      await sentinel.setSettings({ bugTemplate: next })
      setDraft(next)
      setError('')
      await reload()
      notify({ kind: 'ok', text: 'Modelo salvo. Vale para os próximos relatos.' })
    } catch (reason) {
      setError(messageOf(reason))
      field.current?.focus()
    }
  }
  const sample = withStart(titleStart(draft.title, { ambiente: 'Homologação', página: 'Carrinho', projeto: project?.name || 'Loja' }), 'Botão Salvar não responde')
  return (
    <>
      <h3>Modelo do relato</h3>
      <form className="template-form" aria-label="Modelo do relato" noValidate onSubmit={(event) => void submit(event)}>
        <SelectSetting
          id="severidade-inicial"
          label="Severidade de um relato novo"
          value={draft.severity}
          options={SEVERITIES.map((value) => ({ value, label: SEVERITY_LABEL[value] }))}
          change={(severity) => setDraft({ ...draft, severity })}
          hint="Vale quando nem a IA nem a verificação sugerem outra."
        />
        <fieldset id="secoes-obrigatorias" tabIndex={-1} aria-describedby={`${help}-secoes`}>
          <legend>Seções obrigatórias</legend>
          <div>
            {BUG_SECTIONS.map((section) => (
              <label key={section} className="check">
                <input type="checkbox" checked={draft.sections.includes(section)} onChange={({ target }) => toggle(section, target.checked)} />
                {section}
              </label>
            ))}
          </div>
          <p className="hint" id={`${help}-secoes`}>
            Já aparecem na descrição, e o relato só é salvo com elas preenchidas. O título é sempre obrigatório.
          </p>
        </fieldset>
        <div className="field">
          <label>
            Começo do título
            <input
              id="comeco-do-titulo"
              ref={field}
              spellCheck={false}
              placeholder="[{ambiente}]"
              value={draft.title}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${error ? `${help}-erro ` : ''}${help}-exemplo ${help}-titulo`}
              onChange={({ target }) => {
                setDraft({ ...draft, title: target.value })
                setError('')
              }}
            />
          </label>
          <div className="row wrap" role="group" aria-label="Inserir no começo do título">
            {TITLE_FIELDS.map((name) => (
              <button key={name} type="button" onClick={() => insert(name)}>
                {`{${name}}`}
              </button>
            ))}
          </div>
          {error && (
            <p className="error-text" id={`${help}-erro`} role="alert">
              {error}
            </p>
          )}
          <p id={`${help}-exemplo`}>Exemplo: {sample}</p>
          <p className="hint" id={`${help}-titulo`}>
            Entra no título de todo relato novo, e você pode mudar antes de salvar. O que não tiver valor fica de fora.
          </p>
        </div>
        <button className="primary" disabled={!changed}>
          Salvar modelo
        </button>
      </form>
    </>
  )
}
