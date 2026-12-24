import { useEffect, useState, type FormEvent } from 'react'
import { checkSites, checkWords, SUGGESTED_WORDS } from '../../../shared/agent-limits'
import { foldName } from '../../../shared/suites'
import { messageOf, sentinel } from '../bridge'
import { useUnsaved } from '../unsaved'
import { LinesField, linesOf, type BlockProps, type SearchItem } from './common'

/** O que o agente não pode fazer. */
export const limitsItems: SearchItem[] = [
  { id: 'palavras-proibidas', label: 'Botões e links que o agente não pode acionar', words: 'palavras proibidas excluir apagar pagar bloquear proibir segurança' },
  { id: 'sites-permitidos', label: 'Sites permitidos', words: 'endereços domínio servidor url bloquear liberar segurança' },
]

/** Acrescenta o que falta, sem repetir o que a pessoa já escreveu. */
const join = (text: string, more: string[]) => {
  const now = linesOf(text)
  const known = new Set(now.map(foldName))
  return [...now, ...more.filter((item) => !known.has(foldName(item)))].join('\n')
}

export function AgentLimitsBlock({ settings: { agentLimits, environments }, reload, notify }: BlockProps) {
  const saved = { words: agentLimits.words.join('\n'), sites: agentLimits.sites.join('\n') }
  const [draft, setDraft] = useState(saved)
  const [errors, setErrors] = useState({ words: '', sites: '' })
  const changed = draft.words !== saved.words || draft.sites !== saved.sites
  useUnsaved('os limites do agente', changed)
  useEffect(() => setDraft(saved), [saved.words, saved.sites])
  const hosts = [...new Set(environments.flatMap(({ site, api }) => [site, api]).flatMap((address) => (URL.canParse(address) ? [new URL(address).host] : [])))]

  const change = (field: 'words' | 'sites', value: string) => {
    setDraft((now) => ({ ...now, [field]: value }))
    setErrors((now) => ({ ...now, [field]: '' }))
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const found = { words: '', sites: '' }
    const read = (field: 'words' | 'sites', check: (lines: string[]) => string[]) => {
      try {
        return check(linesOf(draft[field]))
      } catch (reason) {
        found[field] = messageOf(reason)
        return []
      }
    }
    const next = { words: read('words', checkWords), sites: read('sites', checkSites) }
    setErrors(found)
    if (found.words || found.sites) {
      document.getElementById(found.words ? 'palavras-proibidas' : 'sites-permitidos')?.focus()
      return
    }
    try {
      await sentinel.setSettings({ agentLimits: next })
      await reload()
      setDraft({ words: next.words.join('\n'), sites: next.sites.join('\n') })
      notify({ kind: 'ok', text: 'Limites salvos. Já valem para os agentes em execução.' })
    } catch (reason) {
      notify({ kind: 'erro', text: messageOf(reason) })
    }
  }
  return (
    <form className="limits-form" aria-label="Limites do agente" noValidate onSubmit={(event) => void submit(event)}>
      <div>
        <LinesField
          id="palavras-proibidas"
          label="Botões e links que o agente não pode acionar"
          rows={4}
          placeholder="Uma palavra por linha"
          value={draft.words}
          change={(value) => change('words', value)}
          error={errors.words}
          hint="Vale para o texto do botão ou link. Excluir cobre Excluir conta, mas não Exclusivo."
        />
        <button type="button" className="link" onClick={() => change('words', join(draft.words, SUGGESTED_WORDS))}>
          Usar sugestão
        </button>
      </div>
      <div>
        <LinesField
          id="sites-permitidos"
          label="Sites permitidos"
          rows={3}
          placeholder="Um endereço por linha"
          value={draft.sites}
          change={(value) => change('sites', value)}
          error={errors.sites}
          hint="Vazio: os do pedido, o da página aberta e as APIs dela. Preenchido: só os desta lista, mesmo que o pedido cite outro. Inclua o endereço do login e o das APIs, se forem outros."
        />
        {hosts.length > 0 && (
          <button type="button" className="link" onClick={() => change('sites', join(draft.sites, hosts))}>
            Usar os endereços dos ambientes
          </button>
        )}
      </div>
      <button className="primary" disabled={!changed}>
        Salvar limites
      </button>
      <p className="hint">
        Estes limites evitam enganos, mas não substituem permissões. Em um sistema de verdade, use uma conta que não possa excluir nem pagar.
        Os testes salvos não são limitados.
      </p>
    </form>
  )
}
