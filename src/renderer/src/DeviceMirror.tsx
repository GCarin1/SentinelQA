import { EyeOff } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ANDROID_KEYS, elementAt, type AndroidFrame, type AndroidInput, type AndroidState, type AppElement } from '../../shared/android'
import type { Still } from './AppPage'
import { isMac, sentinel } from './bridge'

interface Props {
  still: Still | null
  lost: boolean
  /** Quem está com o celular, quando a pessoa só pode olhar. */
  locked: AndroidState['busy']
  selected: AppElement | null
  select: (element: AppElement | null) => void
  stop: () => void
  send: (input: AndroidInput) => void
  onSize: (text: string) => void
}

const HOLD = 500
const KEYS: Record<string, keyof typeof ANDROID_KEYS> = {
  Escape: 'voltar',
  Enter: 'enter',
  Backspace: 'apagar',
  ArrowUp: 'cima',
  ArrowDown: 'baixo',
  ArrowLeft: 'esquerda',
  ArrowRight: 'direita',
}

/** Tela do celular. Os cliques e as teclas vão para ele, ou escolhem um elemento quando a imagem está parada. */
export function DeviceMirror({ still, lost: away, locked, selected, select, stop, send, onSize }: Props) {
  const lost = away || locked !== null
  const [live, setLive] = useState<AndroidFrame | null>(null)
  const [over, setOver] = useState<AppElement | null>(null)
  const [scale, setScale] = useState(0)
  const device = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; y: number; at: number } | null>(null)
  const typed = useRef({ text: '', timer: 0 })
  const rolled = useRef({ delta: 0, x: 0, y: 0, timer: 0 })
  const sender = useRef(send)
  sender.current = send

  // Uma tela sem medida, como uma captura que falhou, mantém o tamanho da anterior.
  useEffect(
    () =>
      sentinel.on('androidFrame', (next) =>
        setLive((last) => (next.width ? next : { dataUrl: null, width: last?.width ?? 0, height: last?.height ?? 0 })),
      ),
    [],
  )
  const frame = still?.frame ?? live
  const { width = 0, height = 0 } = frame ?? {}

  useEffect(() => {
    const box = device.current
    if (!box || !width) return
    const watch = new ResizeObserver(() => setScale(box.clientWidth / width))
    watch.observe(box)
    return () => watch.disconnect()
  }, [width, !frame])
  useEffect(() => onSize(width && scale ? `${width} x ${height}, exibido em ${Math.round(scale * 100)}%` : ''), [width, height, scale])
  useEffect(() => setOver(null), [still])

  const flush = () => {
    clearTimeout(typed.current.timer)
    const { text } = typed.current
    typed.current.text = ''
    if (text) sender.current({ type: 'texto', text })
  }
  useEffect(() => flush, [])

  const pointOf = (event: { clientX: number; clientY: number }) => {
    const box = device.current!.getBoundingClientRect()
    return {
      x: Math.min(width - 1, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * width))),
      y: Math.min(height - 1, Math.max(0, Math.round(((event.clientY - box.top) / box.height) * height))),
    }
  }

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !width || lost) return
    if (still) return select(elementAt(still.screen, ...(Object.values(pointOf(event)) as [number, number])))
    event.currentTarget.setPointerCapture(event.pointerId)
    press.current = { ...pointOf(event), at: performance.now() }
  }
  const up = (event: PointerEvent) => {
    const from = press.current
    press.current = null
    if (!from || still || lost) return
    flush()
    const to = pointOf(event)
    const ms = Math.round(performance.now() - from.at)
    if (Math.hypot(to.x - from.x, to.y - from.y) * scale > 8) send({ type: 'arrastar', from, to, ms: Math.max(150, ms) })
    else send({ type: ms >= HOLD ? 'segurar' : 'tocar', x: from.x, y: from.y })
  }

  // O React registra a roda como passiva, e a página rolaria junto.
  useEffect(() => {
    const box = device.current
    if (!box || still || lost || !width) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const now = rolled.current
      Object.assign(now, pointOf(event), { delta: now.delta + event.deltaY })
      clearTimeout(now.timer)
      now.timer = window.setTimeout(() => {
        const way = Math.max(-height * 0.4, Math.min(height * 0.4, -now.delta / (scale || 1)))
        now.delta = 0
        // Parte do meio para o gesto caber na tela, seja qual for o lado.
        const from = { x: now.x, y: Math.round(height / 2 - way / 2) }
        sender.current({ type: 'arrastar', from, to: { x: now.x, y: Math.round(height / 2 + way / 2) }, ms: 350 })
      }, 120)
    }
    box.addEventListener('wheel', wheel, { passive: false })
    return () => box.removeEventListener('wheel', wheel)
  }, [still, lost, width, height, scale])

  const walk = (event: KeyboardEvent) => {
    const elements = still!.screen.elements.filter(({ box }) => box.width > 0 && box.height > 0)
    const now = over ?? selected
    const at = now ? elements.findIndex(({ id }) => id === now.id) : -1
    const next = {
      ArrowDown: elements[at + 1],
      ArrowUp: elements[Math.max(0, at - 1)],
      ArrowLeft: elements.find(({ id }) => id === now?.parent),
      ArrowRight: elements.find(({ parent }) => parent === now?.id),
    }[event.key]
    if (event.key === 'Escape') stop()
    else if (event.key === 'Enter' && now) select(now)
    else if (event.key.startsWith('Arrow')) next && setOver(next)
    else return
    event.preventDefault()
  }
  const key = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey || lost) return
    if (still) return walk(event)
    if (KEYS[event.key]) {
      event.preventDefault()
      flush()
      send({ type: 'tecla', key: KEYS[event.key]! })
    }
  }
  // Só este evento traz a letra já com o acento, e no AltGr o Windows liga Ctrl e Alt juntos. No Mac, Option sozinho escreve letras.
  const write = (event: KeyboardEvent) => {
    if ((event.ctrlKey !== event.altKey && !(isMac && event.altKey)) || event.metaKey || lost || still || [...event.key].length !== 1) return
    event.preventDefault()
    typed.current.text += event.key
    clearTimeout(typed.current.timer)
    typed.current.timer = window.setTimeout(flush, 250)
  }

  const marked = over ?? selected
  return (
    <div className="stage phone">
      {frame && width > 0 ? (
        <div
          ref={device}
          className={`device${still ? ' inspecting' : ''}${away ? ' stale' : ''}`}
          style={{ '--ratio': `${width} / ${height}` } as CSSProperties}
          tabIndex={0}
          role="application"
          aria-label={
            still
              ? 'Tela parada. Use as setas para percorrer os elementos e Enter para escolher.'
              : 'Tela do celular. As teclas digitadas vão para ele.'
          }
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={() => (press.current = null)}
          onPointerMove={(event) =>
            still && !press.current && setOver(elementAt(still.screen, ...(Object.values(pointOf(event)) as [number, number])))
          }
          onPointerLeave={() => setOver(null)}
          onKeyDown={key}
          onKeyPress={write}
          onBlur={flush}
          onPaste={({ clipboardData }) => {
            const text = clipboardData.getData('text').replace(/\s+/g, ' ')
            if (still || lost || !text) return
            flush()
            send({ type: 'texto', text })
          }}
        >
          {frame.dataUrl ? (
            <img src={frame.dataUrl} alt="" draggable={false} />
          ) : (
            <div className="empty">
              <EyeOff size={22} aria-hidden />
              <p>
                A imagem veio toda preta. O aplicativo pode proteger esta tela contra cópia. Os toques e a inspeção continuam funcionando.
              </p>
            </div>
          )}
          {still && marked && (
            <i
              className="mark"
              style={{
                left: `${(marked.box.x / width) * 100}%`,
                top: `${(marked.box.y / height) * 100}%`,
                width: `${(marked.box.width / width) * 100}%`,
                height: `${(marked.box.height / height) * 100}%`,
              }}
            />
          )}
          {locked && !away && (
            <div className="notice" role="status">
              {locked === 'agente' ? 'O agente' : 'Um teste'} está usando este aparelho.
            </div>
          )}
          {away && (
            <div className="notice" role="alert">
              A conexão com o celular caiu. Confira o cabo. A imagem volta sozinha.
            </div>
          )}
        </div>
      ) : (
        <p className="empty" role="status">
          Esperando a imagem do celular
        </p>
      )}
    </div>
  )
}
