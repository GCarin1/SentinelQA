import { EyeOff, MoveUpRight, Square, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { isDrawn, MARK_LABEL, paint, type Mark, type MarkKind, type Point } from '../../shared/marks'
import { FIXED_KEYS, keysOf } from '../../shared/shortcuts'
import { messageOf } from './bridge'
import { confirmAction } from './ui/Dialog'

const ICON = { caixa: Square, seta: MoveUpRight, cobrir: EyeOff }

interface Props {
  src: string
  label: string
  /** Avisos sobre cópias que esta edição não alcança. */
  notes?: string[]
  /** Recebe a imagem pronta e as áreas cobertas. Devolve false quando a pessoa desistiu. */
  save: (dataUrl: string, covers: Mark[]) => Promise<boolean | void>
  close: () => void
}

/** Desenha sobre a captura no tamanho original. Quem abre na página do navegador precisa tirar o site da frente. */
export function ImageEditor({ src, label, notes = [], save, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const original = useRef<ImageData | null>(null)
  const start = useRef<Point | null>(null)
  const [kind, setKind] = useState<MarkKind>('caixa')
  const [marks, setMarks] = useState<Mark[]>([])
  const [current, setCurrent] = useState<Mark | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    dialog.current?.showModal()
    const image = new Image()
    image.onload = () => {
      const target = canvas.current
      if (!target) return
      target.width = image.naturalWidth
      target.height = image.naturalHeight
      const context = target.getContext('2d', { willReadFrequently: true })!
      context.drawImage(image, 0, 0)
      original.current = context.getImageData(0, 0, target.width, target.height)
      setReady(true)
    }
    image.onerror = () => setError('Não foi possível abrir a captura.')
    image.src = src
  }, [src])

  useEffect(() => {
    if (!original.current) return
    const { width, height, data } = original.current
    const next = new ImageData(new Uint8ClampedArray(data), width, height)
    paint(next, current ? [...marks, current] : marks)
    canvas.current?.getContext('2d')?.putImageData(next, 0, 0)
  }, [marks, current, ready])

  const point = ({ clientX, clientY }: PointerEvent<HTMLDivElement>): Point => {
    const image = canvas.current!
    const box = image.getBoundingClientRect()
    const limit = (value: number, max: number) => Math.min(max, Math.max(0, value))
    return {
      x: limit(((clientX - box.left) / box.width) * image.width, image.width),
      y: limit(((clientY - box.top) / box.height) * image.height, image.height),
    }
  }
  const undo = () => setMarks((list) => list.slice(0, -1))
  const leave = async () => {
    const yes =
      marks.length === 0 ||
      (await confirmAction({ title: 'Sair sem aplicar?', text: 'As marcas desta captura serão perdidas.', action: 'Sair sem aplicar' }))
    if (yes) close()
  }
  const apply = async () => {
    setBusy(true)
    setError(null)
    try {
      if ((await save(canvas.current!.toDataURL('image/png'), marks.filter(({ kind }) => kind === 'cobrir'))) !== false) return close()
    } catch (cause) {
      setError(messageOf(cause))
    }
    setBusy(false)
  }

  return (
    <dialog
      ref={dialog}
      className="dialog editor"
      aria-label={`Marcar captura: ${label}`}
      // O Chromium só aceita barrar o fechamento uma vez: se ele fechar assim mesmo, o estado acompanha.
      onClose={close}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          if (!busy) void leave()
          return
        }
        if (keysOf(event.nativeEvent) !== FIXED_KEYS.desfazer || busy) return
        event.preventDefault()
        undo()
      }}
    >
      <div className="row wrap">
        <div className="segmented" role="group" aria-label="Ferramenta">
          {(Object.keys(MARK_LABEL) as MarkKind[]).map((item) => {
            const Icon = ICON[item]
            return (
              <button key={item} type="button" aria-pressed={kind === item} disabled={busy} onClick={() => setKind(item)}>
                <Icon size={14} aria-hidden /> {MARK_LABEL[item]}
              </button>
            )
          })}
        </div>
        <button type="button" disabled={busy || !marks.length} onClick={undo}>
          <Undo2 size={14} aria-hidden /> Desfazer
        </button>
        <div className="spacer" />
        <button type="button" disabled={busy} onClick={() => void leave()}>
          Cancelar
        </button>
        <button type="button" className="primary" disabled={busy || !marks.length} onClick={() => void apply()}>
          {busy ? 'Aplicando' : 'Aplicar na imagem'}
        </button>
      </div>
      {/* A margem permite começar o arrasto fora da imagem e cobrir até a borda. */}
      <div
        className="canvas-area"
        onPointerDown={(event) => {
          if (event.button !== 0 || !ready || busy) return
          event.currentTarget.setPointerCapture(event.pointerId)
          start.current = point(event)
        }}
        onPointerMove={(event) => {
          if (start.current) setCurrent({ kind, from: start.current, to: point(event) })
        }}
        onPointerUp={(event) => {
          if (!start.current) return
          const mark = { kind, from: start.current, to: point(event) }
          start.current = null
          setCurrent(null)
          if (isDrawn(mark)) setMarks([...marks, mark])
        }}
        onPointerCancel={() => {
          start.current = null
          setCurrent(null)
        }}
      >
        <canvas ref={canvas} role="img" aria-label={label} />
      </div>
      <p className="hint">
        Arraste sobre a imagem. Cobrir apaga os pixels da área, e a imagem anterior não fica guardada.
        {notes.map((note) => ` ${note}`)}
      </p>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </dialog>
  )
}
