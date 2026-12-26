import {
  ArrowLeft,
  Bug as BugIcon,
  ChevronDown,
  CircleDot,
  Download,
  Eraser,
  House,
  LoaderCircle,
  MapPlus,
  Network,
  PackageMinus,
  Power,
  RefreshCw,
  ScanEye,
  ScanSearch,
  Smartphone,
  SquareMousePointer,
  Tags,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  EMULATOR,
  handsOff,
  type AndroidFrame,
  type AndroidInput,
  type AndroidState,
  type AppElement,
  type AppScreen,
} from '../../shared/android'
import type { AppCheck } from '../../shared/app-accessibility'
import { NO_APP_TAGS } from '../../shared/analytics'
import type { Recording } from '../../shared/recording'
import type { TestCase } from '../../shared/steps'
import type { Draft, Settings } from '../../shared/types'
import type { Notice } from './App'
import { AppAccessibility } from './AppAccessibility'
import { AppInfo } from './AppInfo'
import { AppPicker } from './AppPicker'
import { ApiPanel, CallPicker } from './ApiPanel'
import { isMac, messageOf, sentinel, useEvent } from './bridge'
import { DeviceMirror } from './DeviceMirror'
import { ElementPanel } from './ElementPanel'
import { EmulatorOffer, EmulatorProgress, emulatorWorking, removeEmulator } from './EmulatorSetup'
import { MapPanel } from './MapPanel'
import { RecordPanel } from './RecordPanel'
import { ReportPanel } from './ReportPanel'
import { AppTagsPanel } from './TagList'
import { confirmAction } from './ui/Dialog'
import { EmptyState } from './ui/EmptyState'
import { Menu, MenuItem } from './ui/Menu'

interface Props {
  state: AndroidState
  recording: Recording | null
  onRecorded: (test: TestCase) => void
  /** Fica no aplicativo: sair da página não perde o relato. */
  draft: Draft | null
  setDraft: (draft: Draft | null) => void
  openBug: (id: number) => void
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice | null) => void
}

export interface Still {
  frame: AndroidFrame
  screen: AppScreen
  at: Date
  /** Quando a tela parou para verificar a acessibilidade. */
  check?: AppCheck
}

const Waiting = ({ children }: { children: ReactNode }) => (
  <p className="row center" role="status">
    <LoaderCircle size={15} className="spin" aria-hidden /> {children}
  </p>
)

export function AppPage({ state, recording, onRecorded, draft, setDraft, openBug, settings, save, notify }: Props) {
  const { devices, serial, link, app, map, problem, android, busy, picking, crash, emulator, network } = state
  const calls = useEvent('androidNetwork', [])
  const tags = useEvent('androidTags', NO_APP_TAGS)
  const locked = handsOff(state)
  const [starting, setStarting] = useState(false)
  /** O mapa, a gravação ou um teste está com o celular. */
  const taken = !!map?.running || busy !== null || starting || network.step === 'ligando'
  const [still, setStill] = useState<Still | null>(null)
  const [reading, setReading] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [selected, setSelected] = useState<AppElement | null>(null)
  /** Elemento de um problema de acessibilidade, só destacado na tela. */
  const [pointed, setPointed] = useState<AppElement | null>(null)
  const [panel, setPanel] = useState<'aplicativo' | 'escolher' | 'mapa' | 'apis' | 'tags' | 'acessibilidade'>(
    map?.running ? 'mapa' : network.step !== 'desligada' ? 'apis' : map ? 'mapa' : 'aplicativo',
  )
  const [size, setSize] = useState('')
  const asked = useRef(0)
  const connected = link === 'conectado'

  useEffect(() => {
    void sentinel.androidWatch(true)
    return () => void sentinel.androidWatch(false)
  }, [])
  const release = () => {
    asked.current++
    setReading(false)
    setStill(null)
    setSelected(null)
    setPointed(null)
  }
  useEffect(() => {
    if (!connected || locked) release()
  }, [connected, locked])

  const act = async (work: Promise<unknown>) => {
    try {
      await work
      return true
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
      return false
    }
  }
  const send = (input: AndroidInput) => void act(sentinel.androidInput(input))
  const inspect = async (verify = false) => {
    const turn = ++asked.current
    setReading(true)
    setSelected(null)
    setPointed(null)
    try {
      const check = verify ? await sentinel.androidAccessibility() : undefined
      const { frame, screen } = check ?? (await sentinel.androidInspect())
      if (turn === asked.current) setStill({ frame, screen, at: new Date(), ...(check && { check }) })
    } catch (error) {
      if (turn === asked.current) notify({ kind: 'erro', text: messageOf(error) })
    } finally {
      if (turn === asked.current) setReading(false)
    }
  }

  const startMap = async () => {
    const lost = map && map.screens.length > 0 && !state.mapFolder
    if (
      lost &&
      !(await confirmAction({
        title: 'Começar outro mapa?',
        text: 'O mapa atual não foi salvo em uma pasta e será perdido.',
        action: 'Começar outro',
      }))
    )
      return
    release()
    if (await act(sentinel.androidStartMap())) setPanel('mapa')
  }
  const report = async (from: Parameters<typeof sentinel.androidReport>[0], element?: number, call?: number) => {
    setReporting(true)
    if (from === 'tela') release()
    try {
      const next = await sentinel.androidReport(from, element)
      setDraft(call === undefined ? next : await sentinel.androidDraftCalls(next.id, [call]))
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
    } finally {
      setReporting(false)
    }
  }
  const reportTag = async (event: string, id?: number) => {
    setReporting(true)
    release()
    await act(sentinel.reportTag('aplicativo', event, id).then(setDraft))
    setReporting(false)
  }
  const reportIssue = async (...issue: Parameters<typeof sentinel.androidReportIssue>) => {
    setReporting(true)
    await act(sentinel.androidReportIssue(...issue).then(setDraft))
    setReporting(false)
  }
  const closeReport = (saved?: string) => {
    if (saved) notify({ kind: 'ok', text: saved })
    else if (draft) void sentinel.discardDraft(draft.id)
    setDraft(null)
  }
  const record = async () => {
    release()
    setStarting(true)
    await act(sentinel.startAppRecording())
    setStarting(false)
  }
  const clear = async () => {
    const yes = await confirmAction({
      title: 'Limpar os dados do aplicativo?',
      text: 'Logins e tudo o que foi salvo nele neste celular serão perdidos.',
      action: 'Limpar os dados',
    })
    if (yes) await act(sentinel.androidClear())
  }
  const removeHelper = async () => {
    const yes = await confirmAction({
      title: 'Remover o auxiliar do celular?',
      text: 'O SentinelQA instala dois aplicativos auxiliares para ler as telas. Eles voltam na próxima conexão.',
      action: 'Remover',
    })
    if (yes) await act(sentinel.androidRemoveHelper())
  }

  // Preparar o emulador solta a ligação por instantes.
  if (!connected && link !== 'caiu' && !recording && network.step !== 'ligando') return <Connect state={state} act={act} />

  const showPicker = panel === 'escolher' || (!app && panel !== 'mapa' && panel !== 'apis' && panel !== 'tags' && panel !== 'acessibilidade')
  return (
    <div className="column app-page">
      <div className="toolbar" role="toolbar" aria-label="Celular">
        <button
          className="icon"
          aria-label="Voltar no celular"
          title="Voltar"
          disabled={!connected || !!still || locked}
          onClick={() => send({ type: 'tecla', key: 'voltar' })}
        >
          <ArrowLeft size={16} />
        </button>
        <button
          className="icon"
          aria-label="Início do celular"
          title="Início"
          disabled={!connected || !!still || locked}
          onClick={() => send({ type: 'tecla', key: 'inicio' })}
        >
          <House size={16} />
        </button>
        <select
          className="target"
          aria-label="Celular"
          value={serial ?? ''}
          disabled={taken}
          onChange={({ target }) => void act(sentinel.androidSelect(target.value))}
        >
          {!devices.some((device) => device.serial === serial) && <option value={serial ?? ''}>Desconectado</option>}
          {devices.map((device) => (
            <option key={device.serial} value={device.serial} disabled={device.state !== 'pronto'}>
              {device.model}
              {device.serial === serial && android && `, Android ${android}`}
              {device.state === 'sem-autorizacao' && ', sem autorização'}
              {device.state === 'indisponivel' && ', indisponível'}
            </option>
          ))}
        </select>
        <button className="chosen-app" disabled={!connected || taken} onClick={() => (release(), setPanel('escolher'))}>
          <span>{app ? `${app.package} ${app.version}` : 'Escolher aplicativo'}</span> <ChevronDown size={14} aria-hidden />
        </button>
        <span className="spacer" />
        <Menu label="Mais">
          <MenuItem icon={<BugIcon size={15} />} disabled={!connected || busy !== null || starting || reporting || draft !== null} onClick={() => void report('tela')}>
            Relatar bug desta tela
          </MenuItem>
          <MenuItem icon={<PackageMinus size={15} />} disabled={!connected || taken} onClick={() => void removeHelper()}>
            Remover o auxiliar do celular
          </MenuItem>
          <MenuItem icon={<Eraser size={15} />} danger disabled={!connected || !app || taken} onClick={() => void clear()}>
            Limpar os dados do aplicativo
          </MenuItem>
          {emulator.step === 'desligado' && (
            <MenuItem icon={<Power size={15} />} disabled={taken} onClick={() => void act(sentinel.emulatorTurnOn())}>
              Ligar o emulador
            </MenuItem>
          )}
          {emulator.step === 'ligado' && (
            <MenuItem
              icon={<Power size={15} />}
              disabled={serial === EMULATOR && taken}
              onClick={() => void act(sentinel.emulatorTurnOff())}
            >
              Desligar o emulador
            </MenuItem>
          )}
          {(emulator.step === 'ligado' || emulator.step === 'desligado') && (
            <MenuItem icon={<Trash2 size={15} />} danger disabled={serial === EMULATOR && taken} onClick={() => void removeEmulator(act)}>
              Remover o emulador
            </MenuItem>
          )}
        </Menu>
        {!map?.running && !recording && (
          <button disabled={!connected || !app || taken} onClick={() => void record()}>
            {starting ? <LoaderCircle size={15} className="spin" aria-hidden /> : <CircleDot size={15} aria-hidden />}{' '}
            <span className="label">{starting ? 'Abrindo o aplicativo' : 'Gravar teste'}</span>
          </button>
        )}
        {!map?.running && !recording && (
          <button disabled={!connected || taken} onClick={() => void startMap()}>
            <MapPlus size={15} aria-hidden /> <span className="label">Mapear telas</span>
          </button>
        )}
        {!recording && app && (
          <Menu label="Analisar" icon={<ScanSearch size={15} aria-hidden />}>
            <MenuItem icon={<Network size={15} />} onClick={() => setPanel('apis')}>
              Ver APIs
            </MenuItem>
            <MenuItem icon={<Tags size={15} />} onClick={() => setPanel('tags')}>
              Ver tags do Analytics
            </MenuItem>
            <MenuItem icon={<ScanEye size={15} />} onClick={() => setPanel('acessibilidade')}>
              Verificar acessibilidade
            </MenuItem>
          </Menu>
        )}
        <button
          className={taken ? undefined : 'primary'}
          aria-pressed={!!still || reading}
          disabled={!connected || busy !== null || starting}
          onClick={() => (still || reading ? release() : void inspect())}
        >
          <SquareMousePointer size={15} aria-hidden />{' '}
          <span className="label">{still || reading ? 'Parar de inspecionar' : 'Inspecionar elemento'}</span>
        </button>
      </div>
      {crash && (
        <div className="crash-strip" role="alert">
          <span>
            O aplicativo {crash.package} fechou por um erro às {new Date(crash.at).toLocaleTimeString('pt-BR')}.
          </span>
          <button disabled={reporting || busy !== null || draft !== null} onClick={() => void report('fechamento')}>
            <BugIcon size={14} aria-hidden /> Relatar bug
          </button>
          <button className="link" onClick={() => void act(sentinel.androidDismissCrash())}>
            Dispensar
          </button>
        </div>
      )}
      <div className="browser">
        <div className="column">
          <DeviceMirror
            still={still}
            lost={!connected}
            locked={locked ? busy : null}
            selected={selected ?? pointed}
            select={setSelected}
            stop={release}
            send={send}
            onSize={setSize}
          />
          <div className="statusbar">
            <span role="status">
              {reporting ? (
                'Capturando a tela para o relato'
              ) : reading ? (
                'Lendo os elementos da tela'
              ) : still ? (
                <>
                  Imagem parada às {still.at.toLocaleTimeString('pt-BR')} para inspecionar.{' '}
                  {still.screen.webview && 'Parte desta tela é uma página web. Alguns elementos podem faltar. '}
                  <button className="link" onClick={() => void inspect(!!still.check)}>
                    <RefreshCw size={12} aria-hidden /> Atualizar
                  </button>
                </>
              ) : picking ? (
                'Clique no que o teste deve conferir. O aplicativo não recebe esse toque.'
              ) : (
                connected && !locked && 'Clique para tocar, segure para segurar e arraste para rolar.'
              )}
            </span>
            <span>{size}</span>
          </div>
        </div>
        {recording ? (
          <RecordPanel settings={settings} recording={recording} picking={picking} notify={notify} onSaved={onRecorded} />
        ) : draft ? (
          <ReportPanel
            key={draft.id}
            draft={draft}
            settings={settings}
            save={save}
            zoom
            onSaved={(text) => closeReport(text)}
            openBug={openBug}
            onChange={setDraft}
            onDiscard={() => closeReport()}
          >
            {calls.length > 0 && draft.evidence.app?.package === network.app && <CallPicker draft={draft} calls={calls} onChange={setDraft} />}
          </ReportPanel>
        ) : still && selected ? (
          <ElementPanel
            element={selected}
            screen={still.screen}
            select={setSelected}
            close={() => setSelected(null)}
            report={reporting ? null : () => void report('elemento', selected.id)}
            notify={notify}
          />
        ) : showPicker ? (
          <AppPicker
            current={app}
            connected={connected}
            done={() => setPanel(map ? 'mapa' : 'aplicativo')}
            settings={settings}
            save={save}
            notify={notify}
          />
        ) : panel === 'apis' ? (
          <ApiPanel
            network={network}
            calls={calls}
            app={app?.package ?? null}
            own={serial === EMULATOR && emulator.step === 'ligado'}
            ready={connected && !taken}
            settings={settings}
            save={save}
            act={act}
            notify={notify}
            report={connected && busy === null && !starting && !reporting ? (call) => void report('tela', undefined, call) : null}
            close={() => setPanel(map ? 'mapa' : 'aplicativo')}
          />
        ) : panel === 'acessibilidade' ? (
          <AppAccessibility
            check={still?.check ?? null}
            checking={reading}
            ready={connected && !!app && busy === null && !starting}
            verify={() => void inspect(true)}
            show={({ selector }) => setPointed(still?.screen.elements[Number(selector)] ?? null)}
            report={reporting ? null : (issue, index) => void reportIssue(issue, index)}
            close={() => setPanel(map ? 'mapa' : 'aplicativo')}
          />
        ) : panel === 'tags' ? (
          <AppTagsPanel
            tags={tags}
            app={app?.package ?? null}
            ready={connected && !taken}
            act={act}
            test={(event, params) => void act(sentinel.testTag('aplicativo', event, params).then(onRecorded))}
            report={connected && busy === null && !starting && !reporting ? (event, id) => void reportTag(event, id) : null}
            close={() => setPanel(map ? 'mapa' : 'aplicativo')}
          />
        ) : map && panel === 'mapa' ? (
          <MapPanel
            map={map}
            folder={state.mapFolder}
            connected={connected}
            act={act}
            notify={notify}
            close={() => setPanel('aplicativo')}
          />
        ) : (
          app && (
            <AppInfo
              app={app}
              hasMap={!!map}
              openMap={() => setPanel('mapa')}
              startMap={() => void startMap()}
              open={setPanel}
              record={connected && !taken ? () => void record() : null}
            />
          )
        )}
      </div>
      {problem && !connected && (
        <p className="pad error-text" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}

/** O que falta para usar o celular, uma etapa por vez. */
function Connect({ state, act }: { state: AndroidState; act: (work: Promise<unknown>) => Promise<boolean> }) {
  const { tool, percent, devices, link, problem, serial, emulator } = state
  const waiting = devices.find((device) => device.state === 'sem-autorizacao')
  const ready =
    devices.find((device) => device.serial === serial && device.state === 'pronto') ?? devices.find((device) => device.state === 'pronto')
  if (tool !== 'pronta') {
    return (
      <div className="stage scroll">
        <EmptyState
          Icon={Smartphone}
          title="Teste aplicativos Android"
          text="Conecte um celular ou abra um emulador para usar o aplicativo aqui, inspecionar elementos e mapear as telas."
        >
          {tool === 'baixando' ? (
            <div className="update-progress" role="progressbar" aria-label="Baixando a ferramenta" aria-valuenow={percent}>
              <div style={{ width: `${percent}%` }} />
              <span>Baixando a ferramenta, {percent}%</span>
            </div>
          ) : (
            <button className="primary" onClick={() => void act(sentinel.androidDownload())}>
              <Download size={15} aria-hidden /> Baixar a ferramenta
            </button>
          )}
          <p className="hint">
            É a ferramenta oficial do Google, com cerca de 8 MB. Ao baixar, você aceita a{' '}
            <button className="link" onClick={() => void act(sentinel.androidTerms())}>
              licença do Android SDK
            </button>
            .
          </p>
        </EmptyState>
      </div>
    )
  }
  if (emulatorWorking(emulator)) {
    return (
      <div className="stage scroll">
        <EmulatorProgress emulator={emulator} act={act} />
      </div>
    )
  }
  if (link === 'conectando') {
    return (
      <div className="stage scroll">
        <EmptyState
          Icon={Smartphone}
          title="Preparando o celular"
          text="Na primeira vez, o SentinelQA instala dois aplicativos auxiliares. Se o celular pedir, autorize a instalação."
        >
          <Waiting>Conectando</Waiting>
        </EmptyState>
      </div>
    )
  }
  if (problem) {
    return (
      <div className="stage scroll">
        <EmptyState Icon={Smartphone} title="O celular não conectou" text={problem}>
          {ready ? (
            <button className="primary" onClick={() => void act(sentinel.androidSelect(ready.serial))}>
              <RefreshCw size={15} aria-hidden /> Tentar de novo
            </button>
          ) : (
            <Waiting>Procurando aparelhos</Waiting>
          )}
          <EmulatorOffer emulator={emulator} act={act} />
        </EmptyState>
      </div>
    )
  }
  if (waiting) {
    return (
      <div className="stage scroll">
        <EmptyState
          Icon={Smartphone}
          title="Autorize este computador no celular"
          text={`O aparelho ${waiting.model} está conectado e espera a sua resposta.`}
        >
          <ol className="guide">
            <li>Desbloqueie o celular.</li>
            <li>No aviso Permitir a depuração USB, marque Sempre permitir neste computador.</li>
            <li>Toque em Permitir.</li>
          </ol>
          <Waiting>Esperando a autorização</Waiting>
          <details>
            <summary>O aviso não apareceu</summary>
            <p>Desligue e ligue a Depuração USB no celular e reconecte o cabo.</p>
          </details>
        </EmptyState>
      </div>
    )
  }
  return (
    <div className="stage scroll">
      <EmptyState Icon={Smartphone} title="Conecte um celular" text="Use um celular com Android 8 ou mais novo e a depuração USB ligada.">
        <ol className="guide">
          <li>No celular, abra Configurações, Sobre o telefone, e toque sete vezes em Número da versão.</li>
          <li>Em Opções do desenvolvedor, ligue a Depuração USB.</li>
          <li>Ligue o celular ao computador com o cabo USB.</li>
        </ol>
        <Waiting>Procurando aparelhos</Waiting>
        <details>
          <summary>Está conectado e não aparece</summary>
          <p>
            Troque o cabo: alguns só carregam. No celular, mude o modo do USB para Transferência de arquivos.
            {!isMac && ' Se continuar, instale no Windows o driver USB do fabricante.'}
          </p>
        </details>
        <EmulatorOffer emulator={emulator} act={act} />
      </EmptyState>
    </div>
  )
}
