import { Ban, Bell, Bug, HardDrive, Info, Keyboard, ListChecks, Palette, RefreshCw, ScrollText, Search, ShieldCheck, SlidersHorizontal, Sparkles, UserRound } from 'lucide-react'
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
import type { Notice, Page } from './App'
import type { TestsTab } from './TestsPage'
import { hasWords } from '../../shared/network'
import { messageOf, sentinel } from './bridge'
import { ContextSettings } from './ContextSettings'
import { checkConnectors } from './AiSelect'
import { IdeSettings } from './IdeSettings'
import { useTip } from './shortcuts'
import { ReleaseNotes } from './ReleaseNotes'
import { UpdateButton } from './UpdateBar'
import { PriceForm, SpendSettings } from './SpendSettings'
import { ThemeSettings } from './ThemeSettings'
import { TextSetting } from './TextSetting'
import { TrackerSettings } from './TrackerSettings'
import { Badge, type Tone } from './ui/Badge'
import { canLeave } from './unsaved'
import { MAX_MASK_FIELDS } from '../../shared/mask-fields'
import { foldName } from '../../shared/suites'
import type { BlockProps, SearchItem, SettingsSection } from './settings/common'
import { AgentLimitsBlock, limitsItems } from './settings/AgentLimitsBlock'
import { BugTemplateBlock, bugTemplateItems } from './settings/BugTemplateBlock'
import { DiagnosticBlock, diagnosticItems } from './settings/DiagnosticBlock'
import { GoalsBlock, goalsItems } from './settings/GoalsBlock'
import { MaskBlock, maskItems } from './settings/MaskBlock'
import { NoticesBlock, noticesItems } from './settings/NoticesBlock'
import { RunBlock, runItems } from './settings/RunBlock'
import { ShortcutsBlock, shortcutsItems } from './settings/ShortcutsBlock'
import { StartBlock, startItems } from './settings/StartBlock'
import { StorageBlock, storageItems } from './settings/StorageBlock'
import { StyleBlock, styleItems } from './settings/StyleBlock'
import { TaskModelsBlock, taskModelsItems } from './settings/TaskModelsBlock'
import { TextBlock, textItems } from './settings/TextBlock'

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

const GROUPS: { title: string; sections: { id: SettingsSection; label: string; Icon: typeof Info; items: SearchItem[] }[] }[] = [
  {
    title: 'IA e agente',
    sections: [
      { id: 'ia', label: 'Inteligência artificial', Icon: Sparkles, items: [{ id: '', label: 'Conexões de IA', words: 'claude cursor anthropic openai ollama lm studio chave api modelo local ide mcp' }] },
      { id: 'modelos', label: 'Modelos e gastos', Icon: SlidersHorizontal, items: [...taskModelsItems, { id: '', label: 'Limite de gasto', words: 'custo dólar preço mês' }, { id: '', label: 'Limite de cada pedido', words: 'tokens contexto' }] },
      { id: 'agente', label: 'Limites do agente', Icon: Ban, items: limitsItems },
    ],
  },
  {
    title: 'Testes e bugs',
    sections: [
      { id: 'testes', label: 'Testes', Icon: ListChecks, items: [...runItems, ...goalsItems, ...styleItems, { id: '', label: 'Ambientes de teste', words: 'homologação produção endereço site dados senha' }] },
      { id: 'bugs', label: 'Bugs', Icon: Bug, items: [...bugTemplateItems, { id: '', label: 'Exportação de bugs', words: 'jira businessmap obsidian markdown' }] },
    ],
  },
  {
    title: 'Aplicativo',
    sections: [
      { id: 'aparencia', label: 'Aparência', Icon: Palette, items: [...textItems, { id: '', label: 'Tema', words: 'cor cores claro escuro css' }] },
      { id: 'abertura', label: 'Abertura e avisos', Icon: Bell, items: [...startItems, ...noticesItems] },
      { id: 'atalhos', label: 'Atalhos de teclado', Icon: Keyboard, items: shortcutsItems },
    ],
  },
  {
    title: 'Dados',
    sections: [
      { id: 'privacidade', label: 'Privacidade', Icon: ShieldCheck, items: [{ id: 'mascarar', label: 'Mascarar dados sensíveis', words: 'lgpd senha cpf token esconder' }, ...maskItems] },
      { id: 'armazenamento', label: 'Armazenamento', Icon: HardDrive, items: storageItems },
      { id: 'perfil', label: 'Perfil', Icon: UserRound, items: [{ id: '', label: 'Exportar e importar perfil', words: 'backup cópia arquivo levar' }] },
    ],
  },
  {
    title: 'SentinelQA',
    sections: [
      { id: 'novidades', label: 'Novidades', Icon: ScrollText, items: [] },
      { id: 'sobre', label: 'Sobre', Icon: Info, items: [...diagnosticItems, { id: 'versoes', label: 'Versões oferecidas', words: 'atualização beta estável' }] },
    ],
  },
]
/** O que se escolhe fora daqui. A busca diz onde fica e leva até lá. */
const ELSEWHERE: { label: string; where: string; words: string; page?: Page; tab?: TestsTab }[] = [
  { label: 'Testes ao mesmo tempo', where: 'Em Testes, botão Como executar', words: 'paralelo simultâneo execução', page: 'testes', tab: 'testes' },
  { label: 'Navegador dos testes', where: 'Em Testes, botão Como executar', words: 'chrome edge firefox headless oculto mostrar janela perfil login', page: 'testes', tab: 'testes' },
  { label: 'Vídeo da falha e rede lenta', where: 'Em Testes, botão Como executar', words: 'gravar 3g offline sem conexão internet', page: 'testes', tab: 'testes' },
  { label: 'Agendar testes', where: 'Em Testes, acima da lista', words: 'agendamento horário diário automático rotina', page: 'testes', tab: 'testes' },
  { label: 'Tamanho da tela do site', where: 'No Navegador, acima do site', words: 'viewport responsivo celular largura altura resolução', page: 'navegador' },
  { label: 'Celular e emulador Android', where: 'Na página Aplicativo', words: 'apk adb dispositivo', page: 'aplicativo' },
  { label: 'Proxy e certificados', where: 'Seguem os deste computador, sem nada a configurar', words: 'rede empresa vpn ssl https certificado' },
]
export const searchElsewhere = (text: string) => (text.trim() ? ELSEWHERE.filter(({ label, where, words }) => hasWords(`${label} ${where} ${words}`, text.trim())) : [])
const SECTIONS = GROUPS.flatMap(({ sections }) => sections)

/** Opções e seções que têm todas as palavras digitadas, em qualquer ordem. */
export function searchSettings(text: string): { section: SettingsSection; place: string; id: string; label: string }[] {
  const words = foldName(text).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return SECTIONS.flatMap(({ id: section, label: place, items }) => [{ id: '', label: place, words: '' }, ...items].map(({ id, label, words: more }) => ({ section, place, id, label, all: foldName(`${label} ${more} ${place}`), own: foldName(label) })))
    .filter(({ all }) => words.every((word) => all.includes(word)))
    .sort((a, b) => Number(words.every((word) => b.own.includes(word))) - Number(words.every((word) => a.own.includes(word))))
    .slice(0, 8)
    .map(({ section, place, id, label }) => ({ section, place, id, label }))
}

interface Props {
  /** Seção que abre primeiro. */
  start: SettingsSection
  /** Controle que recebe o foco ao abrir. */
  startAt: string
  /** Abre a parte Dados da página Testes. */
  openData: () => void
  openPhone: () => void
  /** Vai a outra página do aplicativo. */
  goTo: (page: Page, tab?: TestsTab) => void
  /** Há um teste ou um agente em execução. */
  busy: boolean
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** Relê o que mudou fora desta tela, como um perfil importado. */
  reload: () => Promise<unknown>
  update: UpdateState | null
  notify: (notice: Notice | null) => void
}

export type { SettingsSection }

export function SettingsPage({ start, startAt, openData, openPhone, goTo, busy, settings, save, reload, update, notify }: Props) {
  const tip = useTip()
  const [connectors, setConnectors] = useState<ConnectorStatus[] | null>(null)
  const [keys, setKeys] = useState<SecretId[]>([])
  const [version, setVersion] = useState('')
  const [section, setSection] = useState(start)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const found = searchSettings(query)
  const elsewhere = searchElsewhere(query)
  const total = found.length + elsewhere.length
  const results = useRef<HTMLDivElement>(null)
  /** Controle a mostrar depois que a seção abrir. */
  const target = useRef(startAt)
  const open = (next: SettingsSection, id = '') =>
    void canLeave().then((yes) => {
      if (!yes) return
      target.current = id
      setQuery('')
      setSection(next)
      if (next === section) show()
    })
  const show = () => {
    const field = target.current ? document.getElementById(target.current) : null
    target.current = ''
    field?.scrollIntoView({ block: 'center' })
    field?.focus({ preventScroll: true })
  }
  useEffect(show, [section])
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

  const block: BlockProps = { settings, save, reload, notify, open, openPhone, busy }
  return (
    <div className="split">
      <nav className="subnav" aria-label="Seções das configurações">
        <h2>Configurações</h2>
        <div
          className="search"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && query) {
              event.stopPropagation()
              setQuery('')
            }
            if (event.key === 'ArrowDown' && total) {
              event.preventDefault()
              results.current?.querySelector('button')?.focus()
            }
            if (event.key !== 'Enter') return
            if (found[0]) return open(found[0].section, found[0].id)
            const place = elsewhere.find(({ page }) => page)
            if (place?.page) goTo(place.page, place.tab)
          }}
        >
          <Search size={14} aria-hidden />
          <input type="search" {...tip('Buscar', 'buscar')} aria-label="Buscar nas configurações" placeholder="Buscar" value={query} onChange={({ target: field }) => setQuery(field.value)} />
        </div>
        <span className="sr-only" role="status">
          {query.trim() && (total === 1 ? '1 resultado' : `${total} resultados`)}
        </span>
        <div className="subnav-list" ref={results}>
          {query.trim() ? (
            <>
              {found.map(({ section: where, place, id, label }) => (
                <button key={`${where} ${id} ${label}`} className="found" onClick={() => open(where, id)}>
                  <span>{label}</span>
                  {label !== place && <small>{place}</small>}
                </button>
              ))}
              {elsewhere.map(({ label, where, page, tab }) =>
                page ? (
                  <button key={label} className="found" onClick={() => goTo(page, tab)}>
                    <span>{label}</span>
                    <small>{where}</small>
                  </button>
                ) : (
                  <p key={label} className="hint">
                    {label}: {where.toLowerCase()}.
                  </p>
                ),
              )}
              {!total && <p className="hint">Nada com "{query.trim()}". Tente outra palavra, como tempo, som ou senha.</p>}
            </>
          ) : (
            GROUPS.map(({ title, sections }) => (
              <div key={title} className="nav-group" role="group" aria-label={title}>
                <small aria-hidden>{title}</small>
                {sections.map(({ id, label, Icon }) => (
                  <button key={id} aria-current={id === section ? 'true' : undefined} onClick={() => open(id)}>
                    <Icon size={15} strokeWidth={1.75} aria-hidden /> {label}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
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
          </section>
        )}
        {section === 'modelos' && (
          <section className="wide">
            <h2>Modelos e gastos</h2>
            <TaskModelsBlock {...block} />
            <SpendSettings settings={settings} reload={reload} notify={notify} round={round} />
            <ContextSettings limits={settings.contextLimits} reload={reload} notify={notify} />
          </section>
        )}
        {section === 'agente' && (
          <section>
            <h2>Limites do agente</h2>
            <AgentLimitsBlock {...block} />
          </section>
        )}
        {section === 'abertura' && (
          <section>
            <h2>Abertura e avisos</h2>
            <StartBlock {...block} />
            <NoticesBlock {...block} />
          </section>
        )}
        {section === 'atalhos' && (
          <section>
            <h2>Atalhos de teclado</h2>
            <ShortcutsBlock {...block} />
          </section>
        )}
        {section === 'armazenamento' && (
          <section>
            <h2>Armazenamento</h2>
            <StorageBlock {...block} />
          </section>
        )}
        {section === 'aparencia' && <ThemeSettings settings={settings} save={save} notify={notify} before={<TextBlock {...block} />} />}
        {section === 'testes' && (
          <section>
            <h2>Testes</h2>
            <RunBlock {...block} />
            <GoalsBlock {...block} />
            <StyleBlock {...block} />
            <h3>Ambientes de teste</h3>
            <p className="hint">
              Os endereços do sistema, as senhas e os outros valores que os testes usam ficam na página Testes, na parte Dados.
            </p>
            <button onClick={openData}>Abrir os dados dos testes</button>
          </section>
        )}
        {section === 'bugs' && (
          <TrackerSettings
            settings={settings}
            save={save}
            keys={keys}
            setKey={setKey}
            reloadKeys={loadKeys}
            reloadSettings={reload}
            notify={notify}
            before={<BugTemplateBlock {...block} />}
          />
        )}
        {section === 'privacidade' && (
          <section>
            <h2>Privacidade</h2>
            <label className="check">
              <input id="mascarar" type="checkbox" checked={settings.mask} onChange={({ target }) => void save({ mask: target.checked })} />
              Mascarar dados sensíveis ao enviar à IA e ao exportar
            </label>
            <p className="hint">
              Cobre senhas, tokens, cookies, e-mails, CPF, CNPJ, cartões e celulares com DDD reconhecidos no texto. As capturas de tela não são enviadas à IA,
              mas são exportadas sem alteração. Os bugs salvos neste computador guardam os dados originais.
            </p>
            <MaskBlock {...block} />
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
                        kind: added.maskLeft ? 'erro' : 'ok',
                        text: `Perfil importado. Itens novos: testes ${added.tests}, especificações ${added.knowledge}, bugs ${added.bugs}.${added.maskLeft ? ` ${added.maskLeft === 1 ? '1 campo para mascarar não coube' : `${added.maskLeft} campos para mascarar não couberam`} na lista de ${MAX_MASK_FIELDS}. Confira em Privacidade.` : ''}`,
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
                <button onClick={() => open('novidades')}>Novidades</button>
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
                id="versoes"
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
            <DiagnosticBlock {...block} />
          </section>
        )}
      </div>
    </div>
  )
}
