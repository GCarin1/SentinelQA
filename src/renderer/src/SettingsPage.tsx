import { useEffect, useRef, useState } from 'react'
import { CONNECTOR_GROUPS, CONNECTOR_NAME, DEFAULT_ENDPOINTS, hasEndpoint, needsKey, type ConnectorId, type SecretId } from '../../shared/connectors'
import type { ConnectorStatus, Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { EnvironmentSettings } from './EnvironmentSettings'
import { TextSetting } from './TextSetting'
import { TrackerSettings } from './TrackerSettings'

const STATE_LABEL: Record<ConnectorStatus['state'], string> = {
  pronto: 'Conectado',
  'sem-login': 'Falta entrar na conta',
  'sem-chave': 'Falta a chave',
  'nao-instalado': 'Não instalado',
  desligado: 'Desligado',
  incompativel: 'Precisa de atenção',
}

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** Relê o que mudou fora desta tela, como um perfil importado. */
  reload: () => Promise<unknown>
  notify: (notice: Notice | null) => void
}

export function SettingsPage({ settings, save, reload, notify }: Props) {
  const [connectors, setConnectors] = useState<ConnectorStatus[] | null>(null)
  const [keys, setKeys] = useState<SecretId[]>([])
  const [version, setVersion] = useState('')
  const lastCheck = useRef(0)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const check = () => {
    // Uma verificação antiga que termina depois não pode cobrir a nova.
    const current = ++lastCheck.current
    setConnectors(null)
    void sentinel.connectors().then((found) => current === lastCheck.current && setConnectors(found)).catch(fail)
  }
  const loadKeys = () => sentinel.savedKeys().then(setKeys).catch(fail)
  useEffect(() => {
    check()
    void sentinel.version().then(setVersion)
    void loadKeys()
  }, [])

  const setKey = (id: SecretId, key: string) =>
    sentinel
      .setKey(id, key)
      .then((saved) => {
        setKeys(saved)
        if (id === 'anthropic' || id === 'openai') check()
      })
      .catch(fail)

  const card = (id: ConnectorId) => {
    const status = connectors?.find((item) => item.id === id)
    const model = settings.models[id]
    const models = status?.models ?? []
    return (
      <div key={id} className="connector" role="group" aria-label={CONNECTOR_NAME[id]}>
        <label className="check">
          <input type="radio" name="connector" checked={settings.connector === id} onChange={() => save({ connector: id })} />
          <strong>{CONNECTOR_NAME[id]}</strong>
        </label>
        {status && <span className={`state ${status.state}`}>{STATE_LABEL[status.state]}</span>}
        <p className="hint">{status?.detail ?? 'Verificando.'}</p>
        {hasEndpoint(id) && (
          <TextSetting
            label="Endereço do servidor"
            initial={settings.endpoints[id]}
            action="Usar endereço"
            submit={(value) => save({ endpoints: { ...settings.endpoints, [id]: value || DEFAULT_ENDPOINTS[id] } }).then(check).then(loadKeys)}
          />
        )}
        {needsKey(id) &&
          (keys.includes(id) ? (
            <div className="row">
              <span className="hint">
                Chave guardada no cofre do sistema.{id === 'openai' && ' Ela é apagada se o servidor mudar.'}
              </span>
              <button onClick={() => setKey(id, '')}>Apagar chave</button>
            </div>
          ) : (
            <TextSetting label="Chave de API" secret initial="" action="Guardar chave" submit={(value) => setKey(id, value)} />
          ))}
        {status?.state === 'pronto' && (
          <label>
            Modelo
            <select value={model} onChange={({ target }) => save({ models: { ...settings.models, [id]: target.value } })}>
              {id === 'claude' || id === 'cursor' ? (
                <option value="">Padrão da conta</option>
              ) : (
                <option value="" disabled>
                  Escolha um modelo
                </option>
              )}
              {models.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
              {model && !models.some((option) => option.id === model) && <option value={model}>{model}</option>}
            </select>
          </label>
        )}
      </div>
    )
  }

  return (
    <div className="settings scroll">
      <section>
        <div className="row">
          <h2>Inteligência artificial</h2>
          <button className="link" disabled={!connectors} onClick={check}>
            Verificar de novo
          </button>
        </div>
        {CONNECTOR_GROUPS.map(({ title, hint, ids }) => (
          <div key={title} className="connector-group">
            <h3>{title}</h3>
            <p className="hint">{hint}</p>
            {ids.map(card)}
          </div>
        ))}
        <p className="hint">Sem nenhuma dessas opções, a página IDE usa a IA que já vem na sua IDE.</p>
      </section>
      <EnvironmentSettings settings={settings} save={save} notify={notify} />
      <TrackerSettings settings={settings} save={save} keys={keys} setKey={setKey} reloadKeys={loadKeys} reloadSettings={reload} notify={notify} />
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
        <h2>Perfil</h2>
        <p className="hint">
          Um arquivo com preferências, testes, especificações e bugs. Os testes também vão em Gherkin e Playwright, para
          usar fora daqui. Chaves, tokens e senhas de teste não vão no arquivo. As especificações vão como você as escreveu.
        </p>
        <div className="row wrap">
          <button
            onClick={() =>
              sentinel
                .exportProfile()
                .then((file) => file && notify({ kind: 'ok', text: `Perfil exportado em ${file}` }))
                .catch(fail)
            }
          >
            Exportar perfil
          </button>
          <button
            onClick={() =>
              sentinel
                .importProfile()
                .then(async (added) => {
                  if (!added) return
                  await reload()
                  await loadKeys()
                  check()
                  notify({ kind: 'ok', text: `Perfil importado. Itens novos: testes ${added.tests}, especificações ${added.knowledge}, bugs ${added.bugs}.` })
                })
                .catch(fail)
            }
          >
            Importar perfil
          </button>
        </div>
        <p className="hint">Importar soma ao que já existe aqui e troca as preferências pelas do arquivo.</p>
      </section>
      <section>
        <h2>Sobre</h2>
        <p className="hint">SentinelQA {version}</p>
      </section>
    </div>
  )
}
