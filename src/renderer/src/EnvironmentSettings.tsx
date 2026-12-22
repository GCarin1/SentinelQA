import { useState } from 'react'
import type { Settings } from '../../shared/types'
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
  const field = (label: string, key: keyof Environment, placeholder: string) => (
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
      {environments.map(({ name, site, api }) => (
        <div key={name} className="row" role="group" aria-label={name}>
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
      ))}
      <form
        className="environment-form"
        aria-label="Novo ambiente"
        onSubmit={(event) => {
          event.preventDefault()
          try {
            const next = checkEnvironments([...environments, draft])
            notify(null)
            void save({ environments: next }).then(() => setDraft(EMPTY))
          } catch (error) {
            notify({ kind: 'erro', text: messageOf(error) })
          }
        }}
      >
        {field('Nome do ambiente', 'name', 'Homologação')}
        {field('Endereço do site', 'site', 'https://homologacao.exemplo.com')}
        {field('Endereço da API, se for outro', 'api', 'https://api.homologacao.exemplo.com')}
        <button>Adicionar ambiente</button>
      </form>
    </section>
  )
}
