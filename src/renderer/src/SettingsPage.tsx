import { useEffect, useState } from 'react'
import type { ConnectorStatus, Settings } from '../../shared/types'
import { sentinel } from './bridge'

const STATE_LABEL: Record<ConnectorStatus['state'], string> = {
  pronto: 'Conectado',
  'sem-login': 'Falta entrar na conta',
  'nao-instalado': 'Não instalado',
  incompativel: 'Precisa de atenção',
}

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
}

export function SettingsPage({ settings, save }: Props) {
  const [connectors, setConnectors] = useState<ConnectorStatus[] | null>(null)
  const [version, setVersion] = useState('')
  const check = () => {
    setConnectors(null)
    void sentinel.connectors().then(setConnectors)
  }
  useEffect(() => {
    check()
    void sentinel.version().then(setVersion)
  }, [])

  return (
    <div className="settings scroll">
      <section>
        <div className="row">
          <h2>Inteligência artificial</h2>
          <button className="link" disabled={!connectors} onClick={check}>
            Verificar de novo
          </button>
        </div>
        <p className="hint">
          O SentinelQA usa a sua assinatura pelo programa oficial instalado no computador e nunca lê o seu login.
        </p>
        {!connectors && <p className="hint">Verificando as conexões.</p>}
        {connectors?.map((connector) => {
          const model = settings.models[connector.id]
          const known = connector.models.some(({ id }) => id === model)
          return (
            <div key={connector.id} className="connector">
              <label className="check">
                <input
                  type="radio"
                  name="connector"
                  checked={settings.connector === connector.id}
                  onChange={() => save({ connector: connector.id })}
                />
                <strong>{connector.name}</strong>
              </label>
              <span className={`state ${connector.state}`}>{STATE_LABEL[connector.state]}</span>
              <p className="hint">{connector.detail}</p>
              {connector.state === 'pronto' && (
                <label>
                  Modelo
                  <select
                    value={model}
                    onChange={({ target }) =>
                      save({ models: { ...settings.models, [connector.id]: target.value } })
                    }
                  >
                    <option value="">Padrão da conta</option>
                    {connector.models.map(({ id, label }) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                    {model && !known && <option value={model}>{model}</option>}
                  </select>
                </label>
              )}
            </div>
          )
        })}
      </section>
      <section>
        <h2>Privacidade</h2>
        <label className="check">
          <input type="checkbox" checked={settings.mask} onChange={({ target }) => void save({ mask: target.checked })} />
          Mascarar dados sensíveis ao enviar à IA e ao exportar
        </label>
        <p className="hint">
          Cobre senhas, tokens, cookies, e-mails, CPF, CNPJ e cartões reconhecidos no texto. As capturas de tela não são
          enviadas à IA, mas são exportadas sem alteração. Os bugs salvos neste computador guardam os dados originais.
        </p>
      </section>
      <section>
        <h2>Sobre</h2>
        <p className="hint">SentinelQA {version}</p>
      </section>
    </div>
  )
}
