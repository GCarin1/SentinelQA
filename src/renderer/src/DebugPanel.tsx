import { Crosshair, FastForward, LoaderCircle, Pause, RotateCcw, SkipForward, Square, StepForward } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { keysOf } from '../../shared/shortcuts'
import type { AndroidState } from '../../shared/android'
import type { PageState } from '../../shared/types'
import type { Notice } from './App'
import { AgentPhone } from './AgentPhone'
import { sentinel } from './bridge'
import type { Building } from './building'
import type { Debugging } from './debugging'
import { useKeydown, useShortcuts, useTip } from './shortcuts'

interface Props {
  debug: Debugging
  building: Building
  /** O celular, quando o teste é de aplicativo. */
  phone: AndroidState | null
  site: PageState | null
  pick: () => void
  notify: (notice: Notice | null) => void
}

/** O site é uma camada nativa: ficaria por cima de uma janela ou de um menu aberto. */
const covered = (area: DOMRect) =>
  Boolean(document.querySelector('dialog[open]')) ||
  [...document.querySelectorAll(':popover-open')].some((item) => {
    const { left, right, top, bottom } = item.getBoundingClientRect()
    return right > area.left && left < area.right && bottom > area.top && top < area.bottom
  })

function SiteStage({ hint, url }: { hint: string; url: string }) {
  const stage = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const sync = () => {
      const area = stage.current!.getBoundingClientRect()
      void sentinel.setBounds(covered(area) ? null : { x: area.x, y: area.y, width: area.width, height: area.height })
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(stage.current!)
    window.addEventListener('resize', sync)
    document.addEventListener('toggle', sync, true)
    // Uma janela que sai da tela ao fechar não chega a avisar pelo toggle.
    document.addEventListener('close', sync, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', sync)
      document.removeEventListener('toggle', sync, true)
      document.removeEventListener('close', sync, true)
      void sentinel.setBounds(null)
    }
  }, [])
  return (
    <>
      <div className="stage" ref={stage}>
        <p className="empty">{hint}</p>
      </div>
      <footer className="statusbar">
        <span className="address">{url}</span>
      </footer>
    </>
  )
}

/** A página ou o celular parados entre um passo e outro, com os controles do avanço. */
export function DebugPanel({ debug, building, phone, site, pick, notify }: Props) {
  const { items, examples } = building
  const picking = site?.inspecting ?? false
  const { next, running, going, busy, phase, results } = debug
  const at = next ? items.indexOf(next) + 1 : 0
  const failed = next !== undefined && debug.markOf(next.key, next.step) === 'falhou'
  const shown = items.findIndex(({ key }) => key === running) + 1
  const { avancar } = useShortcuts()
  const tip = useTip()
  useKeydown((event) => {
    const pressed = keysOf(event)
    if (!pressed || pressed !== avancar || event.defaultPrevented || document.querySelector('dialog[open]')) return
    event.preventDefault()
    if (phase === 'pronto' && !busy && next) debug.advance()
  })
  const status =
    phase === 'abrindo'
      ? 'Preparando'
      : running !== null
        ? `Rodando o passo ${shown}`
        : picking
          ? 'Clique em um elemento da página'
          : failed
            ? `O passo ${at} falhou. Corrija e tente de novo, ou pule`
            : next
              ? `Parado antes do passo ${at} de ${items.length}`
              : 'Todos os passos rodaram. Acrescente outro para continuar daqui'
  const rows = examples?.rows ?? []
  return (
    <aside className="debug" aria-label="Depuração">
      <header>
        <div className="row">
        <p role="status" className={failed && running === null ? 'failed' : undefined}>
          {(running !== null || phase === 'abrindo') && <LoaderCircle size={14} className="spin" aria-hidden />}
          {status}
        </p>
          <button type="button" className="icon" aria-label="Recomeçar" title="Recomeçar do primeiro passo" disabled={phase === 'abrindo' || going} onClick={() => void debug.start()}>
            <RotateCcw size={15} />
          </button>
          <button type="button" onClick={() => void debug.stop()}>
            <Square size={13} aria-hidden /> Encerrar
          </button>
        </div>
        <div className="row wrap">
          <button type="button" className="primary" {...tip('Rodar o próximo passo', 'avancar')} disabled={phase !== 'pronto' || busy || !next} onClick={debug.advance}>
            <StepForward size={14} aria-hidden /> {failed ? 'Tentar de novo' : 'Avançar'}
          </button>
          {failed && !busy && (
            <button type="button" onClick={debug.skip}>
              <SkipForward size={14} aria-hidden /> Pular
            </button>
          )}
          {busy ? (
            <button type="button" onClick={debug.pause}>
              <Pause size={14} aria-hidden /> Pausar
            </button>
          ) : (
            <button type="button" disabled={phase !== 'pronto' || !next} onClick={() => void debug.go()}>
              <FastForward size={14} aria-hidden /> Ir até o fim
            </button>
          )}
          {!phone && (
            <button type="button" aria-pressed={picking} disabled={busy || !Object.keys(results).length} title="O elemento clicado vira um passo neste ponto" onClick={() => (picking ? void sentinel.setInspecting(false) : pick())}>
              <Crosshair size={14} aria-hidden /> Pegar elemento
            </button>
          )}
        </div>
        {rows.length > 1 && (
          <label className="row">
            Linha dos exemplos
            <select value={Math.min(debug.row, rows.length - 1)} disabled={busy} onChange={({ target }) => debug.setRow(Number(target.value))}>
              {rows.map((_, index) => (
                <option key={index} value={index}>
                  Exemplo {index + 1}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      {phone ? (
        <AgentPhone state={phone} agent={null} notify={notify} />
      ) : (
        <SiteStage url={site?.url ?? ''} hint={phase === 'abrindo' ? 'Abrindo o navegador' : site?.url ? '' : 'Avance para abrir a página.'} />
      )}
    </aside>
  )
}
