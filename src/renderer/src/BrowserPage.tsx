import { ArrowLeft, ArrowRight, CircleDot, FlaskConical, Gauge, Globe, ListChecks, MousePointerClick, RotateCw, Unplug, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { OFFLINE_NOTE } from '../../shared/condition'
import type { NetworkCondition } from '../../shared/preferences'
import { environmentOf } from '../../shared/environments'
import { describeSimulation, type Simulation } from '../../shared/simulate'
import type { Recording } from '../../shared/recording'
import type { Step, TestCase } from '../../shared/steps'
import type { ElementMeasures } from '../../shared/element-style'
import type { ApiCapture, ValueChange, Draft, Settings, TestDraft, Viewport } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel, useEvent, useOnce } from './bridge'
import { BugCollection } from './BugCollection'
import { ApiCapturePanel } from './ApiCapturePanel'
import { EnvironmentBand } from './EnvironmentBand'
import { LogsPanel } from './LogsPanel'
import { ValuePanel } from './ValuePanel'
import { WorkPanel } from './WorkPanel'
import type { ManualWork } from '../../shared/manual'
import { MeasuresPanel } from './MeasuresPanel'
import { RecordPanel } from './RecordPanel'
import { ReportPanel } from './ReportPanel'
import { TestDraftPanel } from './TestDraftPanel'
import { EmptyState } from './ui/EmptyState'
import { PRESETS } from './viewports'

/** O motivo em português. O código do navegador continua na barra de baixo. */
function loadProblem(error: string, condition: NetworkCondition): string {
  // Aqui quem cortou a rede foi a pessoa, e não o computador.
  if (condition === 'sem-conexao' && /INTERNET_DISCONNECTED/.test(error)) return OFFLINE_NOTE
  const known: [RegExp, string][] = [
    [/NAME_NOT_RESOLVED/, 'O endereço não foi encontrado. Confira se está certo e se a VPN ou a rede do sistema está ligada.'],
    [/CONNECTION_REFUSED/, 'O servidor recusou a conexão. O sistema pode estar fora do ar ou em outra porta.'],
    [/TIMED_OUT/, 'O servidor não respondeu a tempo. O sistema pode estar fora do ar ou precisar de VPN.'],
    [/INTERNET_DISCONNECTED|NETWORK_CHANGED|ADDRESS_UNREACHABLE/, 'Este computador está sem acesso à rede do sistema.'],
    [/PROXY|TUNNEL/, 'O proxy da rede não deixou a página passar.'],
    [/CERT|SSL/, 'O certificado do site não é aceito neste computador.'],
    [/UNSAFE_PORT/, 'O navegador não abre páginas nesta porta. Confira o número dela no endereço.'],
    [/CONNECTION_(RESET|CLOSED)|EMPTY_RESPONSE/, 'O servidor fechou a conexão antes de responder.'],
  ]
  return known.find(([code]) => code.test(error))?.[1] ?? 'Confira o endereço e a rede e tente de novo.'
}

const CONDITION_TEXT: Record<Exclude<NetworkCondition, ''>, string> = {
  lenta: 'Internet lenta ligada. O site demora mais que o normal.',
  '3g': '3G ligado. O site demora mais que o normal.',
  'sem-conexao': 'Sem conexão. O site não recebe nada até você voltar ao normal.',
}

interface Props {
  visible: boolean
  /** O navegador está sob controle do agente ou de um teste. */
  automated: boolean
  /** Há um painel aberto por cima da página, e o site o cobriria. */
  hidden: boolean
  recording: Recording | null
  /** Teste manual ou sessão em andamento, ao lado do site. */
  manual: ManualWork | null
  onManualDone: (id: number) => void
  onRecorded: (test: TestCase) => void
  onTaken: (steps: Step[]) => void
  /** Painel que ocupa o lugar do relato de bug. */
  side: ReactNode
  /** Conteúdo que ocupa o lugar do navegador embutido. */
  cover: ReactNode
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  draft: Draft | null
  setDraft: (draft: Draft | null) => void
  openBug: (id: number) => void
  apiCapture: ApiCapture | null
  valueChange: ValueChange | null
  measures: ElementMeasures | null
  setMeasures: (measures: ElementMeasures | null) => void
  testDraft: TestDraft | null
  setTestDraft: (draft: TestDraft | null) => void
  notify: (notice: Notice | null) => void
}

export function BrowserPage({
  visible,
  automated,
  hidden,
  recording,
  manual,
  onManualDone,
  onRecorded,
  onTaken,
  side,
  cover,
  settings,
  save,
  draft,
  setDraft,
  openBug,
  apiCapture,
  valueChange,
  measures,
  setMeasures,
  testDraft,
  setTestDraft,
  notify,
}: Props) {
  const page = useEvent('page')
  const simulations = useEvent('simulations', [])
  const collection = useEvent('collection', [])
  const [listOpen, setListOpen] = useState(false)
  const condition = useEvent('networkCondition', '')
  const [address, setAddress] = useState(settings.lastUrl)
  const [viewport, setViewport] = useState(settings.viewport)
  const [custom, setCustom] = useState(false)
  /** O editor de imagem está aberto, e o site o cobriria. */
  const [marking, setMarking] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const once = useOnce()

  // Lido uma vez: a lista de endereços não muda enquanto a tela inicial está aberta.
  const [lastUrl] = useState(settings.lastUrl)

  const act = (work: Promise<unknown>) => work.catch((error) => notify({ kind: 'erro', text: messageOf(error) }))

  const editing = draft !== null || testDraft !== null
  /** Lugar livre para um painel do menu do elemento. */
  const free = !draft && !side && !recording && !testDraft
  const collecting = page?.collecting ?? false
  const listing = free && (listOpen || collecting)
  const collect = (on: boolean) => {
    if (on) {
      setMeasures(null)
      setListOpen(true)
    }
    void act(sentinel.setCollecting(on))
  }
  // Outro painel tomou o lugar da lista: a marcação não pode seguir ligada sem o botão de parar à vista.
  useEffect(() => {
    if (collecting && !free) void sentinel.setCollecting(false)
  }, [collecting, free])
  const locked = automated || recording !== null
  const setSimulations = (rules: Simulation[]) =>
    act(
      sentinel.setSimulations(rules).then(() => {
        if (rules.length > simulations.length) notify({ kind: 'ok', text: 'Simulação ligada. Repita a ação na página ou recarregue.' })
      }),
    )

  const setCondition = (next: NetworkCondition) => act(sentinel.setNetworkCondition(next))

  useEffect(() => {
    if (page?.url) setAddress(page.url)
  }, [page?.url])

  // Fora da tela, nada aqui pode mexer no site: na depuração, quem o posiciona é o painel dela.
  const shown = visible && !cover && !marking && !hidden
  // O site é uma camada nativa sobre a janela: o processo principal precisa saber onde ela cabe.
  useLayoutEffect(() => {
    const element = stage.current
    if (!shown || !element) {
      void sentinel.setBounds(null)
      return
    }
    const sync = () => {
      const { x, y, width, height } = element.getBoundingClientRect()
      void sentinel.setBounds({ x, y, width, height })
    }
    const observer = new ResizeObserver(sync)
    observer.observe(element)
    // Um aviso no topo desloca a área sem mudar a largura dela.
    window.addEventListener('resize', sync)
    sync()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', sync)
    }
  }, [shown])

  const place = environmentOf(page?.url ?? '', settings.environments, settings.environment)
  const applyViewport = (size: Viewport | null) => {
    void act(sentinel.setViewport(size).then(() => setViewport(size)))
  }
  const preset = PRESETS.findIndex(({ size }) => size.width === viewport?.width && size.height === viewport.height)
  const isCustom = custom || (viewport !== null && preset < 0)

  return (
    <div className="browser" hidden={!visible}>
      {cover}
      <div className="column" hidden={Boolean(cover)}>
        <form
          className="toolbar"
          onSubmit={(event) => {
            event.preventDefault()
            void act(sentinel.navigate(address))
          }}
        >
          <button
            type="button"
            className="icon"
            aria-label="Voltar"
            disabled={!page?.canGoBack || recording !== null}
            onClick={() => act(sentinel.goBack())}
          >
            <ArrowLeft size={16} />
          </button>
          <button
            type="button"
            className="icon"
            aria-label="Avançar"
            disabled={!page?.canGoForward || recording !== null}
            onClick={() => act(sentinel.goForward())}
          >
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            className="icon"
            aria-label="Recarregar"
            disabled={!page?.url || recording !== null}
            onClick={() => act(sentinel.reload())}
          >
            <RotateCw size={16} />
          </button>
          <input
            className="address"
            aria-label="Endereço"
            placeholder="Endereço do sistema testado"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <select
            aria-label="Viewport"
            value={isCustom ? 'custom' : preset < 0 ? 'livre' : String(preset)}
            onChange={({ target }) => {
              setCustom(target.value === 'custom')
              if (target.value === 'custom') applyViewport(viewport ?? { width: 1280, height: 720 })
              else applyViewport(target.value === 'livre' ? null : PRESETS[Number(target.value)]!.size)
            }}
          >
            <option value="livre">Ajustar à janela</option>
            {PRESETS.map(({ label }, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
            <option value="custom">Personalizado</option>
          </select>
          {isCustom && viewport && (
            <>
              {(['width', 'height'] as const).map((side) => (
                <input
                  key={side}
                  className="size"
                  type="number"
                  min={100}
                  max={7680}
                  aria-label={side === 'width' ? 'Largura' : 'Altura'}
                  defaultValue={viewport[side]}
                  onBlur={({ target }) => {
                    const value = Number(target.value)
                    if (value === viewport[side]) return
                    const size = { ...viewport, [side]: value }
                    // Uma medida recusada volta à anterior: a próxima mudança partiria dela.
                    void sentinel.setViewport(size).then(
                      () => setViewport(size),
                      (error) => {
                        target.value = String(viewport[side])
                        notify({ kind: 'erro', text: messageOf(error) })
                      },
                    )
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    event.currentTarget.blur()
                  }}
                />
              ))}
            </>
          )}
          <button
            type="button"
            disabled={!page?.url || editing || automated || recording !== null}
            title="Transforma o que você fizer no site em um teste, sem IA"
            onClick={() => act(sentinel.startRecording())}
          >
            <CircleDot size={15} aria-hidden /> <span className="label">Gravar teste</span>
          </button>
          <button
            type="button"
            className="primary"
            aria-pressed={recording === null && !collecting && (page?.inspecting ?? false)}
            disabled={!page?.url || editing || automated || recording !== null}
            title={draft ? 'Salve ou descarte o relato aberto antes de começar outro' : undefined}
            onClick={() => act(sentinel.setInspecting(collecting || !page?.inspecting))}
          >
            <MousePointerClick size={15} aria-hidden />{' '}
            <span className="label">{page?.inspecting && !recording && !collecting ? 'Clique no elemento' : 'Relatar elemento'}</span>
          </button>
          <button
            type="button"
            aria-label={listing || collection.length ? `Lista de bugs, ${collection.length}` : 'Marcar vários'}
            aria-pressed={listing}
            disabled={(!page?.url && !collection.length) || editing || automated || recording !== null}
            title="Marca vários elementos seguidos. No fim, cada um vira um bug, ou todos viram um só"
            onClick={() => {
              if (listing) {
                setListOpen(false)
                if (collecting) collect(false)
              } else if (collection.length) setListOpen(true)
              else collect(true)
            }}
          >
            <ListChecks size={15} aria-hidden /> <span className="label">{collection.length ? 'Lista' : 'Marcar vários'}</span>
            {collection.length > 0 && <b className="count">{collection.length}</b>}
          </button>
        </form>
        {place?.color && <EnvironmentBand color={place.color} text={place.name} />}
        {(simulations.length > 0 || condition) && (
          <div className="simulations" role="group" aria-label="Simulações ligadas">
            {condition && (
              <>
                <Gauge size={15} aria-hidden />
                <span className="condition">{CONDITION_TEXT[condition]}</span>
                {!locked && (
                  <button
                    className="link"
                    onClick={() =>
                      // O botão some junto com a faixa.
                      void setCondition('').then(() => document.getElementById('condicao-da-rede')?.focus())
                    }
                  >
                    Voltar ao normal
                  </button>
                )}
              </>
            )}
            {simulations.length > 0 && (
              <>
                <FlaskConical size={15} aria-hidden />
                <ul>
                  {simulations.map((rule, index) => (
                    <li key={index}>
                      <span title={describeSimulation(rule, (text) => text)}>
                        {describeSimulation({ ...rule, url: shortPath(rule.url), body: undefined }, (text) => text).replace(/^simulo /, '')}
                      </span>
                      {!locked && (
                        <button
                          className="icon"
                          aria-label={`Encerrar a simulação de ${shortPath(rule.url)}`}
                          title="Encerrar"
                          onClick={() => void setSimulations(simulations.filter((item) => item !== rule))}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {simulations.length > 0 && !locked && (
              <button className="link" onClick={() => void setSimulations([])}>
                Voltar às respostas reais
              </button>
            )}
          </div>
        )}
        {page?.loading && <div className="loading-line" aria-hidden />}
        <div className="stage" ref={stage}>
          {page?.error && (
            <EmptyState Icon={Unplug} title="A página não abriu" text={loadProblem(page.error, condition)}>
              <button className="primary" onClick={() => act(sentinel.navigate(address || page.url))}>
                <RotateCw size={14} aria-hidden /> Tentar de novo
              </button>
            </EmptyState>
          )}
          {!page?.url && !page?.error &&
            (side ? (
              <EmptyState
                Icon={Globe}
                title="O navegador embutido está livre"
                text="Quando um agente usar este navegador, você acompanha o trabalho dele aqui."
              />
            ) : (
              <EmptyState
                Icon={Globe}
                title="Abra o sistema que você vai testar"
                text="Clique em um elemento para relatar um bug, grave um teste enquanto usa o site ou acompanhe as requisições no painel de baixo."
              >
                <StartForm lastUrl={lastUrl} open={(url) => act(sentinel.navigate(url))} />
              </EmptyState>
            ))}
        </div>
        {page?.url || page?.error ? (
          <div className="statusbar">
            {page?.error ? <span className="error-text">{page.error}</span> : <span>{page?.loading ? 'Carregando' : page?.title}</span>}
            {page?.url && (
              <span>
                {page.viewport.width} x {page.viewport.height}
                {page.scale < 1 && `, exibido em ${Math.round(page.scale * 100)}%`}
              </span>
            )}
          </div>
        ) : null}
        <LogsPanel
          settings={settings}
          save={save}
          url={page?.url ?? ''}
          canReport={!editing}
          locked={locked}
          simulations={simulations}
          setSimulations={setSimulations}
          condition={condition}
          setCondition={(next) => void setCondition(next)}
          onDraft={setDraft}
          onSecurityTest={(finding) => void act(sentinel.testSecurity(finding.level).then(onRecorded))}
          recording={recording !== null}
          onTagTest={(event, params) => void act(sentinel.testTag('site', event, params).then(onRecorded))}
          onTest={(id) => once(() => act(sentinel.testFromRequest(id).then(onRecorded)))}
          notify={notify}
          act={act}
        />
      </div>
      {side}
      {recording && !draft && !side && (
        <RecordPanel settings={settings} recording={recording} picking={page?.inspecting ?? false} notify={notify} onSaved={onRecorded} onTaken={onTaken} />
      )}
      {listing && (
        <BugCollection
          items={collection}
          collecting={collecting}
          blocked={!page?.url}
          collect={collect}
          edit={(id) => {
            if (collecting) collect(false)
            void act(sentinel.openCollected(id).then(setDraft))
          }}
          close={() => {
            setListOpen(false)
            if (collecting) collect(false)
          }}
          notify={notify}
        />
      )}
      {apiCapture && free && !measures && !listing && (
        <ApiCapturePanel capture={apiCapture} act={act} onDraft={setDraft} simulations={simulations} setSimulations={setSimulations} />
      )}
      {valueChange && free && !measures && !apiCapture && !listing && (
        <ValuePanel key={valueChange.asked} value={valueChange} simulations={simulations} setSimulations={setSimulations} />
      )}
      {measures && free && !listing && (
        <MeasuresPanel
          measures={measures}
          close={() => setMeasures(null)}
          act={act}
          notify={notify}
          onDraft={(next) => {
            setMeasures(null)
            setDraft(next)
          }}
        />
      )}
      {manual && (
        <div className="kept" hidden={!free || listing || Boolean(measures || apiCapture || valueChange)}>
          <WorkPanel key={manual.id} work={manual} notify={notify} onFinished={onManualDone} />
        </div>
      )}
      {testDraft && !draft && !recording && (
        <div className="kept" hidden={Boolean(side)}>
          <TestDraftPanel
            draft={testDraft}
            settings={settings}
            close={() => setTestDraft(null)}
            notify={notify}
            onSaved={(test) => {
              setTestDraft(null)
              onRecorded(test)
            }}
          />
        </div>
      )}
      {draft && !side && (
        <ReportPanel
          key={draft.id}
          draft={draft}
          settings={settings}
          save={save}
          openBug={openBug}
          onSaved={(text, listed) => {
            setDraft(null)
            if (listed) setListOpen(true)
            notify({ kind: 'ok', text })
          }}
          onChange={setDraft}
          onMarking={setMarking}
          onDiscard={() => {
            void sentinel.discardDraft(draft.id)
            setDraft(null)
          }}
        />
      )}
    </div>
  )
}

const shortPath = (url: string) => (URL.canParse(url) ? new URL(url).pathname : url)

function StartForm({ lastUrl, open }: { lastUrl: string; open: (url: string) => void }) {
  const [url, setUrl] = useState('')
  return (
    <form
      className="start"
      onSubmit={(event) => {
        event.preventDefault()
        if (url.trim()) open(url)
      }}
    >
      <div className="row">
        <input
          aria-label="Site para testar"
          placeholder="https://homologacao.exemplo.com"
          spellCheck={false}
          value={url}
          onChange={({ target }) => setUrl(target.value)}
        />
        <button className="primary" disabled={!url.trim()}>
          Abrir site
        </button>
      </div>
      {lastUrl && (
        <button type="button" className="link" onClick={() => open(lastUrl)}>
          Voltar para {lastUrl}
        </button>
      )}
    </form>
  )
}
