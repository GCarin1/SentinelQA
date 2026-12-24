import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { TestStyle } from '../../../shared/preferences'
import { gherkinLines, type Step } from '../../../shared/steps'
import { parseTags } from '../../../shared/tags'
import type { ProjectView } from '../../../shared/types'
import { messageOf, sentinel, useEvent } from '../bridge'
import { confirmAction } from '../ui/Dialog'
import { GherkinLine } from '../ui/Gherkin'
import { useUnsaved } from '../unsaved'
import { SelectSetting, type BlockProps, type SearchItem } from './common'

/** Escrita dos testes. */
export const styleItems: SearchItem[] = [
  { id: 'palavras-chave', label: 'Palavras-chave', words: 'gherkin idioma inglês português dado quando então given when then escrita dos testes' },
  { id: 'etiquetas-novas', label: 'Etiquetas de todo teste novo', words: 'tags padrão regressão web escrita' },
  { id: 'regra-do-nome', label: 'Regra para o nome do cenário', words: 'padrão título convenção escrita' },
]

/** Com um projeto aberto, a escolha é da equipe. */
export const whereItApplies = (project: ProjectView | null): string =>
  project ? `Vale para o projeto ${project.name} e vai para a pasta dele.` : 'Vale neste computador.'

const KEYWORDS = [
  { value: 'pt', label: 'Português: Dado, Quando, Então' },
  { value: 'en', label: 'Inglês: Given, When, Then' },
] as const
const field = (label: string) => ({ label, selectors: [] })
const EXAMPLE: Step[] = [
  { action: 'abrir', url: '/carrinho' },
  { action: 'preencher', target: field('Cupom'), value: 'PRIMEIRA10' },
  { action: 'clicar', target: field('Aplicar') },
  { action: 'ver-texto', value: 'Desconto aplicado' },
]
const MAX_RULE = 200
const LONG_RULE = `A regra passa de ${MAX_RULE} caracteres.`

export function StyleBlock({ settings: { testStyle }, reload, notify }: BlockProps) {
  const project = useEvent('project', null)
  const help = useId()
  const rule = useRef<HTMLInputElement>(null)
  const saved = { tags: testStyle.tags.join(', '), nameRule: testStyle.nameRule }
  const [draft, setDraft] = useState(saved)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const changed = draft.tags !== saved.tags || draft.nameRule !== saved.nameRule
  useUnsaved('o estilo dos testes', changed)
  // Outra versão do projeto pode trazer outras escolhas.
  useEffect(() => setDraft(saved), [saved.tags, saved.nameRule])

  const store = async (patch: Partial<TestStyle>) => {
    await sentinel.setSettings({ testStyle: { ...testStyle, ...patch } })
    await reload()
  }
  const setKeywords = async (keywords: TestStyle['keywords']) => {
    if (keywords === testStyle.keywords) return
    setWorking(true)
    try {
      if (project) {
        const kept = new Set([...project.manual, ...project.edited.filter(({ file }) => file.endsWith('.feature'))].flatMap(({ kind, test }) => (kind === 'teste' && test ? [test] : [])))
        const total = (await sentinel.listTests()).filter(({ id }) => !kept.has(id)).length
        const files = total === 1 ? '1 arquivo .feature do projeto' : `${total} arquivos .feature do projeto`
        const yes =
          total === 0 ||
          (await confirmAction({
            title: `Regravar os testes em ${keywords === 'en' ? 'inglês' : 'português'}?`,
            text: `${files} ${project.name} ${total === 1 ? 'muda e aparece' : 'mudam e aparecem'} em Versões.`,
            action: 'Regravar',
            safe: true,
          }))
        if (!yes) return
      }
      await store({ keywords })
    } catch (reason) {
      notify({ kind: 'erro', text: messageOf(reason) })
    } finally {
      setWorking(false)
    }
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (draft.nameRule.trim().length > MAX_RULE) {
      setError(LONG_RULE)
      rule.current?.focus()
      return
    }
    setError('')
    const next = { tags: parseTags(draft.tags), nameRule: draft.nameRule.trim() }
    try {
      await store(next)
      setDraft({ tags: next.tags.join(', '), nameRule: next.nameRule })
      notify({ kind: 'ok', text: 'Estilo salvo. Vale para os próximos testes.' })
    } catch (reason) {
      notify({ kind: 'erro', text: messageOf(reason) })
    }
  }
  return (
    <>
      <h3>Escrita dos testes</h3>
      <SelectSetting
        id="palavras-chave"
        label="Palavras-chave"
        value={testStyle.keywords}
        options={KEYWORDS}
        disabled={working}
        change={(value) => void setKeywords(value)}
        hint={`Só as palavras-chave mudam. O texto dos passos continua em português. ${whereItApplies(project)}`}
      />
      <ol className="steps style-sample" aria-label="Como fica um teste">
        {gherkinLines(EXAMPLE, testStyle.keywords).map((line, index) => (
          <li key={index}>
            <GherkinLine text={line} />
          </li>
        ))}
      </ol>
      <form className="style-form" aria-label="Estilo dos testes" noValidate onSubmit={(event) => void submit(event)}>
        <div className="field">
          <label>
            Etiquetas de todo teste novo
            <input
              id="etiquetas-novas"
              spellCheck={false}
              placeholder="regressão, web"
              aria-describedby={`${help}-tags`}
              value={draft.tags}
              onChange={({ target }) => setDraft({ ...draft, tags: target.value })}
            />
          </label>
          <p className="hint" id={`${help}-tags`}>
            Entram nos testes que você grava ou monta e nos do agente. Dá para tirar em cada teste.
          </p>
        </div>
        <div className="field">
          <label>
            Regra para o nome do cenário
            <input
              id="regra-do-nome"
              ref={rule}
              placeholder="Começa com verbo e diz o resultado esperado"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${help}-erro ${help}-regra` : `${help}-regra`}
              value={draft.nameRule}
              onChange={({ target }) => {
                setDraft({ ...draft, nameRule: target.value })
                if (target.value.trim().length <= MAX_RULE) setError('')
              }}
            />
          </label>
          {error && (
            <p className="error-text" id={`${help}-erro`} role="alert">
              {error}
            </p>
          )}
          <p className="hint" id={`${help}-regra`}>
            A IA segue esta regra, e ela aparece abaixo do nome ao criar um teste. O SentinelQA não confere.
          </p>
        </div>
        <button className="primary" disabled={!changed}>
          Salvar
        </button>
      </form>
    </>
  )
}
