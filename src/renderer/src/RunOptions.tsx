import { SlidersHorizontal } from 'lucide-react'
import { useId, useState } from 'react'
import { BROWSER_LABEL, isOpenBrowser, keepsProfile } from '../../shared/browsers'
import { acceptsNetwork, NETWORK_LABEL, NETWORK_OPTIONS, networkIn, networkRefused } from '../../shared/condition'
import type { NetworkCondition } from '../../shared/preferences'
import { MAX_PARALLEL } from '../../shared/schedule'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { AppClear } from './AppPicker'
import { BrowserSelect } from './BrowserSelect'
import { OpenBrowser } from './OpenBrowser'
import { ProfileOption } from './ProfileOption'
import { ScheduleForm } from './ScheduleForm'
import { VideoOption } from './VideoOption'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  features: string[]
  tags: string[]
  /** Há algum teste de aplicativo salvo. */
  apps: boolean
  notify: (notice: Notice | null) => void
}

/** Um botão com o resumo do que está escolhido. As opções abrem por cima da lista. */
export function RunOptions({ settings, save, features, tags, apps, notify }: Props) {
  const id = useId()
  const own = isOpenBrowser(settings.testBrowser)
  const network = networkIn(settings.testBrowser, settings.network)
  /** Por que a rede voltou ao normal sozinha. */
  const [refused, setRefused] = useState('')
  const external = settings.testBrowser !== 'embutido' && !isOpenBrowser(settings.testBrowser)
  const onProfile = settings.testProfile && keepsProfile(settings.testBrowser)
  const changed = network && (network === '3g' ? '3G' : NETWORK_LABEL[network].toLowerCase())
  const summary = [
    BROWSER_LABEL[settings.testBrowser],
    settings.environment,
    onProfile && 'perfil do SentinelQA',
    external && !onProfile && settings.testParallel > 1 && `${settings.testParallel} por vez`,
    changed,
    settings.retries > 0 && `repete ${settings.retries === 1 ? '1 vez' : `${settings.retries} vezes`}`,
    settings.schedule.enabled && 'agendado',
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <>
      <button className="run-summary" title={`Como executar: ${summary}`} popoverTarget={id}>
        <SlidersHorizontal size={14} aria-hidden /> <span>Como executar</span> <small>{summary}</small>
        {changed && <small className="run-network">{changed}</small>}
      </button>
      <div id={id} popover="auto" className="menu run-options scroll" role="dialog" aria-label="Como executar">
        {settings.environments.length > 0 && (
          <label>
            Ambiente
            <select value={settings.environment} onChange={({ target }) => void save({ environment: target.value })}>
              <option value="">Endereços gravados no teste</option>
              {settings.environments.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
        <BrowserSelect
          label="Navegador"
          value={settings.testBrowser}
          onChange={(testBrowser) => {
            const accepted = acceptsNetwork(testBrowser, settings.network)
            setRefused(accepted ? '' : networkRefused(testBrowser, settings.network))
            void save({ testBrowser, ...(accepted ? {} : { network: '' }) })
          }}
          notify={notify}
        />
        <label>
          Rede
          <select
            value={network}
            disabled={own}
            aria-describedby={`${id}-rede`}
            onChange={({ target }) => {
              setRefused('')
              void save({ network: target.value as NetworkCondition })
            }}
          >
            {NETWORK_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value} disabled={!own && !acceptsNetwork(settings.testBrowser, value)}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div id={`${id}-rede`} className="network-notes">
          {refused && (
            <p className="hint" role="status">
              {refused}
            </p>
          )}
          {own ? (
            <p className="hint">No seu navegador aberto, a rede não é alterada.</p>
          ) : (
            !acceptsNetwork(settings.testBrowser, '3g') && (
              <p className="hint">Internet lenta e 3G só funcionam no Embutido, no Chrome e no Edge.</p>
            )
          )}
          {network === 'sem-conexao' && (
            <p className="hint">
              Todo teste que abre uma página vai falhar. Para cortar uma chamada no meio do teste, use o passo de simulação.
            </p>
          )}
          {network && apps && <p className="hint">Não vale para testes de aplicativo.</p>}
        </div>
        {settings.testBrowser === 'embutido' ? (
          <>
            <label className="check">
              <input type="checkbox" checked={settings.testWatch} onChange={({ target }) => void save({ testWatch: target.checked })} />
              Mostrar a execução na aba Navegador
            </label>
            <p className="hint">O navegador embutido executa um teste por vez e não grava vídeo.</p>
          </>
        ) : isOpenBrowser(settings.testBrowser) ? (
          <>
            <OpenBrowser browser={settings.testBrowser} notify={notify} />
            <p className="hint">Executa um teste por vez, sem vídeo. Um teste de sessão limpa abre em uma janela separada, sem o seu login.</p>
          </>
        ) : (
          <>
            <label>
              Testes ao mesmo tempo
              <select
                value={onProfile ? 1 : settings.testParallel}
                disabled={onProfile}
                onChange={({ target }) => void save({ testParallel: Number(target.value) })}
              >
                {Array.from({ length: MAX_PARALLEL }, (_, index) => index + 1).map((count) => (
                  <option key={count}>{count}</option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={settings.testWindow} onChange={({ target }) => void save({ testWindow: target.checked })} />
              Mostrar a janela
            </label>
            <ProfileOption
              browser={settings.testBrowser}
              checked={settings.testProfile}
              onChange={(testProfile) => void save({ testProfile })}
              clearable
              notify={notify}
            />
            {!onProfile && (
              <label className="check">
                <input type="checkbox" checked={settings.testLogin} onChange={({ target }) => void save({ testLogin: target.checked })} />
                Usar o login do navegador embutido
              </label>
            )}
            <VideoOption checked={settings.testVideo} onChange={(testVideo) => save({ testVideo })} notify={notify} />
          </>
        )}
        {apps && (
          <fieldset>
            <legend>Testes de aplicativo</legend>
            <p className="hint">Rodam no celular conectado, um por vez.</p>
            <AppClear settings={settings} save={save} />
          </fieldset>
        )}
        <ScheduleForm
          schedule={settings.schedule}
          features={features}
          tags={tags}
          suites={settings.suites}
          embedded={settings.testBrowser === 'embutido'}
          save={(schedule) => void save({ schedule })}
        />
      </div>
    </>
  )
}
