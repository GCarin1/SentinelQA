import { Info, Palette, Layers, RefreshCw, ScrollText, Send, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  CONNECTOR_GROUPS,
  CONNECTOR_NAME,
  DEFAULT_ENDPOINTS,
  hasEndpoint,
  needsKey,
  type ConnectorId,
  type SecretId,
} from '../../shared/connectors'
import type { ConnectorStatus, Settings, UpdateState } from '../../shared/types'
import { isTestVersion, type UpdateChannel } from '../../shared/version'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { ContextSettings } from './ContextSettings'
import { checkConnectors } from './AiSelect'
import { IdeSettings } from './IdeSettings'
import { ReleaseNotes } from './ReleaseNotes'
import { UpdateButton } from './UpdateBar'
import { PriceForm, SpendSettings } from './SpendSettings'
import { ThemeSettings } from './ThemeSettings'
import { TextSetting } from './TextSetting'
import { TrackerSettings } from './TrackerSettings'
import { Badge, type Tone } from './ui/Badge'
import { canLeave } from './unsaved'

const STATE_LABEL: Record<ConnectorStatus['state'], string> = {
  pronto: 'Conectado',
  'sem-login': 'Falta entrar na conta',
  'sem-chave': 'Falta a chave',
  'nao-instalado': 'Não instalado',
  desligado: 'Desligado',
  incompativel: 'Precisa de atenção',
}

const STATE_TONE: Record<ConnectorStatus['state'], Tone> = {
  pronto: 'ok',
  'sem-login': 'aviso',
  'sem-chave': 'neutro',
  'nao-instalado': 'neutro',
  desligado: 'neutro',
  incompativel: 'aviso',
}

const SECTIONS = [
  { id: 'ia', label: 'Inteligência artificial', Icon: Sparkles },
  { id: 'aparencia', label: 'Aparência', Icon: Palette },
  { id: 'ambientes', label: 'Ambientes de teste', Icon: Layers },
  { id: 'destinos', label: 'Exportação de bugs', Icon: Send },
  { id: 'privacidade', label: 'Privacidade', Icon: ShieldCheck },
  { id: 'perfil', label: 'Perfil', Icon: UserRound },
  { id: 'novidades', label: 'Novidades', Icon: ScrollText },
  { id: 'sobre', label: 'Sobre', Icon: Info },
] as const

interface Props {
  /** Seção que abre primeiro. */
  start: SettingsSection
  /** Abre a parte Dados da página Testes. */
  openData: () => void
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** Relê o que mudou fora desta tela, como um perfil importado. */
  reload: () => Promise<unknown>
  update: UpdateState | null
  notify: (notice: Notice | null) => void
}

export type SettingsSection = (typeof SECTIONS)[number]['id']

export function SettingsPage({ start, openData, settings, save, reload, update, notify }: Props) {
  const [connectors, setConnectors] = useState<ConnectorStatus[] | null>(null)
  const [keys, setKeys] = useState<SecretId[]>([])
  const [version, setVersion] = useState('')
  const [section, setSection] = useState(start)
  const [searching, setSearching] = useState(false)
  const lastCheck = useRef(0)
  const [round, setRound] = useState(0)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const check = () => {
    // Uma verificação antiga que termina depois não pode cobrir a nova.
    const current = ++lastCheck.current
    setConnectors(null)
    void checkConnectors()
      .then((found) => current === lastCheck.current && setConnectors(found))
      .catch(fail)
  }
  const search = async (tell = true) => {
    setSearching(true)
    try {
      const found = await sentinel.checkUpdate()
      if (tell) notify({ kind: 'ok', text: found ? `A versão ${found} está disponível.` : 'Você já tem a versão mais nova.' })
    } catch (error) {
      fail(error)
    } finally {
      setSearching(false)
    }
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

  const card = (id: Exclude<ConnectorId, 'ide'>) => {
    const status = connectors?.find((item) => item.id === id)
    const model = settings.models[id]
    const models = status?.models ?? []
    return (
      <div key={id} className={settings.connector === id ? 'connector chosen' : 'connector'} role="group" aria-label={CONNECTOR_NAME[id]}>
        <label className="check">
          <input type="radio" name="connector" checked={settings.connector === id} onChange={() => save({ connector: id })} />
          <strong>{CONNECTOR_NAME[id]}</strong>
        </label>
        {status && <Badge tone={STATE_TONE[status.state]}>{STATE_LABEL[status.state]}</Badge>}
        <p className="hint">{status?.detail ?? 'Verificando.'}</p>
        {hasEndpoint(id) && (
          <TextSetting
            label="Endereço do servidor"
            initial={settings.endpoints[id]}
            action="Usar endereço"
            submit={(value) =>
              save({ endpoints: { ...settings.endpoints, [id]: value || DEFAULT_ENDPOINTS[id] } })
                .then(check)
                .then(loadKeys)
            }
          />
        )}
        {needsKey(id) &&
          (keys.includes(id) ? (
            <div className="row">
              <span className="hint">Chave guardada no cofre do sistema.{id === 'openai' && ' Ela é apagada se o servidor mudar.'}</span>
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
        {needsKey(id) && model && <PriceForm key={model} connector={id} model={model} settings={settings} reload={reload} />}
      </div>
    )
  }

  return (
    <div className="split">
      <nav className="subnav" aria-label="Seções das configurações">
        <h2>Configurações</h2>
        {SECTIONS.map(({ id, label, Icon }) => (
          <button key={id} aria-current={id === section ? 'true' : undefined} onClick={() => void canLeave().then((yes) => yes && setSection(id))}>
            <Icon size={15} strokeWidth={1.75} aria-hidden /> {label}
          </button>
        ))}
      </nav>
      <div className="settings scroll" key={section}>
        {section === 'ia' && (
          <section className="wide">
            <div className="row">
              <h2>Inteligência artificial</h2>
              <button
                disabled={!connectors}
                onClick={() => {
                  check()
                  setRound(round + 1)
                }}
              >
                <RefreshCw size={14} className={connectors ? undefined : 'spin'} aria-hidden /> Verificar de novo
              </button>
            </div>
            {(settings.ideOnly ? [] : CONNECTOR_GROUPS).map(({ title, hint, ids }) => (
              <div key={title} className="connector-group">
                <h3>{title}</h3>
                <p className="hint">{hint}</p>
                <div className="cards">{ids.map(card)}</div>
              </div>
            ))}
            <IdeSettings settings={settings} save={save} reload={reload} round={round} changed={check} notify={notify} />
            <SpendSettings settings={settings} reload={reload} notify={notify} round={round} />
            <ContextSettings limits={settings.contextLimits} reload={reload} notify={notify} />
          </section>
        )}
        {section === 'aparencia' && <ThemeSettings settings={settings} save={save} notify={notify} />}
        {section === 'ambientes' && (
          <section>
            <h2>Ambientes de teste</h2>
            <p className="hint">
              Os endereços do sistema, as senhas e os outros valores que os testes usam ficam na página Testes, na parte Dados.
            </p>
            <button onClick={openData}>Abrir os dados dos testes</button>
          </section>
        )}
        {section === 'destinos' && (
          <TrackerSettings
            settings={settings}
            save={save}
            keys={keys}
            setKey={setKey}
            reloadKeys={loadKeys}
            reloadSettings={reload}
            notify={notify}
          />
        )}
        {section === 'privacidade' && (
          <section>
            <h2>Privacidade</h2>
            <label className="check">
              <input type="checkbox" checked={settings.mask} onChange={({ target }) => void save({ mask: target.checked })} />
              Mascarar dados sensíveis ao enviar à IA e ao exportar
            </label>
            <p className="hint">
              Cobre senhas, tokens, cookies, e-mails, CPF, CNPJ e cartões reconhecidos no texto. As capturas de tela não são enviadas à IA,
              mas são exportadas sem alteração. Os bugs salvos neste computador guardam os dados originais.
            </p>
          </section>
        )}
        {section === 'perfil' && (
          <section>
            <h2>Perfil</h2>
            <p className="hint">
              Um arquivo com preferências, testes, especificações e bugs. Os testes também vão em Gherkin e Playwright, para usar fora
              daqui. Chaves, tokens e senhas de teste não vão no arquivo. As especificações vão como você as escreveu.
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
                      notify({
                        kind: 'ok',
                        text: `Perfil importado. Itens novos: testes ${added.tests}, especificações ${added.knowledge}, bugs ${added.bugs}.`,
                      })
                    })
                    .catch(fail)
                }
              >
                Importar perfil
              </button>
            </div>
            <p className="hint">Importar soma ao que já existe aqui e troca as preferências pelas do arquivo.</p>
          </section>
        )}
        {section === 'novidades' && <ReleaseNotes update={update} notify={notify} />}
        {section === 'sobre' && (
          <section>
            <h2>Sobre</h2>
            <p>SentinelQA {version}</p>
            {update && update.status !== 'nenhuma' ? (
              <div className="row wrap">
                <span>
                  A versão {update.version} {update.status === 'pronta' ? 'foi baixada' : 'está disponível'}.
                </span>
                <button onClick={() => setSection('novidades')}>Novidades</button>
                <UpdateButton update={update} notify={notify} />
              </div>
            ) : null}
            {update?.message && <p className="error-text">{update.message}</p>}
            <div className="row wrap">
              <button disabled={searching} onClick={() => void search()}>
                <RefreshCw size={14} className={searching ? 'spin' : undefined} aria-hidden /> Procurar nova versão
              </button>
            </div>
            <label>
              Versões oferecidas
              <select
                value={settings.updateChannel || (isTestVersion(version) ? 'beta' : 'estavel')}
                onChange={({ target }) => void save({ updateChannel: target.value as UpdateChannel }).then(() => search(false))}
              >
                <option value="estavel">Só as estáveis</option>
                <option value="beta">Também as de teste (beta)</option>
              </select>
            </label>
            <p className="hint">
              Uma versão de teste sai antes e pode ter falhas. O aplicativo procura sozinho a cada 4 horas e avisa no alto da janela. Código
              aberto.
            </p>
          </section>
        )}
      </div>
    </div>
  )
}
