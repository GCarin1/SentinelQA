import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Settings } from '../../shared/types'
import type { Datum } from '../../shared/data'
import { checkEnvironments, type Environment } from '../../shared/environments'
import type { Notice } from './App'
import { messageOf } from './bridge'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice | null) => void
}

const EMPTY: Environment = { name: '', site: '', api: '' }

export function EnvironmentSettings({ settings: { environments }, save, notify }: Props) {
  const [draft, setDraft] = useState(EMPTY)
  /** Devolve true quando a lista é válida e foi salva. */
  const apply = async (next: Environment[]): Promise<boolean> => {
    try {
      const checked = checkEnvironments(next)
      notify(null)
      await save({ environments: checked })
      return true
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
      return false
    }
  }
  const field = (label: string, key: 'name' | 'site' | 'api', placeholder: string) => (
    <label>
      {label}
      <input spellCheck={false} placeholder={placeholder} value={draft[key]} onChange={({ target }) => setDraft({ ...draft, [key]: target.value })} />
    </label>
  )
  return (
    <section>
      <h2>Ambientes de teste</h2>
      <p className="hint">
        Cadastre todos os endereços do mesmo sistema, inclusive o que você usa ao gravar. Na página Testes, escolha em qual
        deles executar: os endereços são trocados só durante a execução.
      </p>
      {environments.map(({ name, site, api, data = [] }, index) => (
        <div key={name} className="connector" role="group" aria-label={name}>
        <div className="row">
          <div className="environment">
            <strong>{name}</strong>
            <p className="hint">
              {site}
              {api && `, API em ${api}`}
            </p>
          </div>
          <button aria-label={`Excluir ambiente ${name}`} onClick={() => void save({ environments: environments.filter((item) => item.name !== name) })}>
            Excluir
          </button>
        </div>
          <EnvironmentData data={data} change={(next) => apply(environments.with(index, { ...environments[index]!, data: next }))} />
        </div>
      ))}
      <form
        className="environment-form"
        aria-label="Novo ambiente"
        onSubmit={(event) => {
          event.preventDefault()
          void apply([...environments, draft]).then((saved) => saved && setDraft(EMPTY))
        }}
      >
        {field('Nome do ambiente', 'name', 'Homologação')}
        {field('Endereço do site', 'site', 'https://homologacao.exemplo.com')}
        {field('Endereço da API, se for outro', 'api', 'https://api.homologacao.exemplo.com')}
        <button>
          <Plus size={14} aria-hidden /> Adicionar ambiente
        </button>
      </form>
    </section>
  )
}

/** Valores próprios do ambiente, usados nos passos como <nome>. */
function EnvironmentData({ data, change }: { data: Datum[]; change: (data: Datum[]) => Promise<boolean> }) {
  const [draft, setDraft] = useState<Datum>({ name: '', value: '', secret: false })
  return (
    <details className="environment-data">
      <summary>
        <ChevronRight size={14} aria-hidden /> <span>Dados deste ambiente: {data.length}</span>
      </summary>
      <p className="hint">
        Nos passos do teste, escreva o nome entre {'< >'}, como {'<senha>'}. Os valores ficam neste computador sem criptografia:
        use só contas de teste. Os marcados como senha não vão nas exportações.
      </p>
      {data.map((item) => (
        <div key={item.name} className="row">
          <span>
            {item.name}: {!item.value ? 'sem valor' : item.secret ? '(senha)' : item.value}
          </span>
          <button aria-label={`Excluir dado ${item.name}`} onClick={() => void change(data.filter(({ name }) => name !== item.name))}>
            Excluir
          </button>
        </div>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          // O mesmo nome troca o valor.
          const name = draft.name.trim()
          void change([...data.filter((item) => item.name !== name), draft]).then((saved) => saved && setDraft({ name: '', value: '', secret: false }))
        }}
      >
        <label>
          Nome do dado
          <input spellCheck={false} placeholder="senha" value={draft.name} onChange={({ target }) => setDraft({ ...draft, name: target.value })} />
        </label>
        <label>
          Valor
          <input type={draft.secret ? 'password' : 'text'} autoComplete="off" value={draft.value} onChange={({ target }) => setDraft({ ...draft, value: target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={draft.secret} onChange={({ target }) => setDraft({ ...draft, secret: target.checked })} />É senha
        </label>
        <button>Guardar dado</button>
      </form>
    </details>
  )
}
