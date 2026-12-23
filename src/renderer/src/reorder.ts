import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'

/** Distância da borda, em pixels, em que a lista começa a rolar, e o máximo que rola por quadro. */
const EDGE = 56
const MAX_SPEED = 14
/** Abaixo disso é um clique, e não um arrasto. */
const THRESHOLD = 4

interface Moving {
  from: number
  to: number
  /** Presa ao ponteiro. Sem isso, foi levantada pelo teclado. */
  held: boolean
}

const boxesOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>(':scope > li:not(.leaving)')]
/** A rolagem pedida por código não obedece ao CSS de movimento reduzido. */
export const scrolling = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
const slide = (box: HTMLElement, by: number) => (box.style.transform = by ? `translateY(${by}px)` : '')

/**
 * Muda a lista e leva cada caixa, animada, de onde ela aparecia até o lugar novo. O que vem depois da lista
 * desliza junto. Uma caixa nova aparece no espaço que as outras abrem.
 */
export function glide(list: HTMLElement, change: () => void, moved?: HTMLElement | null): void {
  const after = [...list.parentElement!.children].filter((item): item is HTMLElement => Boolean(list.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING) && !list.contains(item))
  const before = new Map(
    [...boxesOf(list), ...after].map((box) => [box, box.offsetTop + new DOMMatrixReadOnly(getComputedStyle(box).transform).m42]),
  )
  flushSync(change)
  const boxes = [...boxesOf(list), ...after.filter(({ isConnected }) => isConnected)]
  for (const box of boxes) {
    box.style.transition = 'none'
    slide(box, 0)
  }
  const shifts = boxes.map((box) => (before.get(box) ?? box.offsetTop) - box.offsetTop)
  boxes.forEach((box, index) => {
    slide(box, shifts[index]!)
    if (!before.has(box)) {
      box.dataset['entering'] = ''
      box.addEventListener('animationend', () => delete box.dataset['entering'], { once: true })
    }
  })
  moved?.toggleAttribute('data-settling', true)
  // Ler o leiaute fixa a posição de partida; sem isso não há transição.
  void list.offsetHeight
  for (const box of boxes) {
    box.style.transition = ''
    slide(box, 0)
  }
  moved?.removeAttribute('data-settling')
}

/** Deixa no lugar da caixa que vai sair uma cópia que se recolhe. */
export function leave(box: HTMLElement): void {
  const copy = box.cloneNode(true) as HTMLElement
  copy.className = 'leaving'
  copy.inert = true
  copy.ariaHidden = 'true'
  box.before(copy)
  void Promise.allSettled(copy.getAnimations().map(({ finished }) => finished)).then(() => copy.remove())
}

/** Reordena uma lista pelo ponteiro ou pelo teclado. As caixas só mudam de ordem ao soltar; até lá, só se deslocam. */
export function useReorder(list: RefObject<HTMLElement | null>, onMove: (from: number, to: number) => void, say: (text: string) => void) {
  const [moving, setMoving] = useState<Moving | null>(null)
  const stop = useRef<AbortController>(null)
  useEffect(() => () => stop.current?.abort(), [])

  const lift = (box: HTMLElement, pointer?: { id: number; startY: number; y: number }) => {
    const root = list.current!
    for (const copy of root.querySelectorAll('.leaving')) copy.remove()
    const boxes = boxesOf(root)
    const from = boxes.indexOf(box)
    const last = boxes.length - 1
    const tops = boxes.map(({ offsetTop }) => offsetTop)
    const heights = boxes.map(({ offsetHeight }) => offsetHeight)
    const height = heights[from]!
    const room = height + parseFloat(getComputedStyle(root).rowGap)
    const middle = (index: number) => tops[index]! + heights[index]! / 2
    const restAt = (index: number) => (index > from ? tops[index]! + heights[index]! - height : tops[index]!)
    let scroller = root.parentElement!
    while (scroller.parentElement && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
    // O cabeçalho e a barra de salvar ficam presos por cima da lista.
    const view = () => {
      const { top, bottom } = scroller.getBoundingClientRect()
      const head = scroller.querySelector('.detail-head')?.getBoundingClientRect().bottom ?? top
      const bar = root.closest('form')?.querySelector('.editor-bar')?.getBoundingClientRect().top ?? bottom
      return { top: Math.max(top, head), bottom: Math.min(bottom, bar) }
    }

    let to = from
    const open = (next: number) => {
      to = next
      boxes.forEach((other, index) => {
        if (index !== from) slide(other, index > from && index <= to ? -room : index < from && index >= to ? room : 0)
      })
      root.style.setProperty('--slot-top', `${restAt(to)}px`)
      setMoving({ from, to, held: Boolean(pointer) })
    }

    stop.current?.abort()
    const listening = (stop.current = new AbortController())
    const { signal } = listening
    const finish = (keep: boolean) => {
      if (signal.aborted) return
      listening.abort()
      glide(
        root,
        () => {
          setMoving(null)
          if (keep && to !== from) onMove(from, to)
        },
        box,
      )
      say(keep ? `Passo solto na posição ${to + 1}.` : `Movimento cancelado. O passo voltou à posição ${from + 1}.`)
    }

    root.style.setProperty('--slot-height', `${height}px`)
    flushSync(() => open(from))
    window.addEventListener('blur', () => finish(false), { signal })
    // Na captura, para o Esc cancelar o arrasto sem também fechar o teste.
    window.addEventListener(
      'keydown',
      (event) => {
        const target = { ArrowUp: to - 1, ArrowDown: to + 1, Home: 0, End: last }[event.key]
        const drops = event.key === ' ' || event.key === 'Enter'
        if (event.key !== 'Escape' && (pointer || (target === undefined && !drops))) return
        event.preventDefault()
        event.stopPropagation()
        if (event.key === 'Escape') return finish(false)
        if (drops) return void (event.repeat || finish(true))
        if (target! < 0 || target! > last || target === to) return
        open(target!)
        slide(box, restAt(to) - tops[from]!)
        say(`Posição ${to + 1} de ${last + 1}.`)
        const { top, bottom } = view()
        const y = root.getBoundingClientRect().top + restAt(to)
        const hidden = Math.min(0, y - top - 12) || Math.max(0, y + height - bottom + 12)
        if (hidden) scroller.scrollBy({ top: hidden, behavior: scrolling() })
      },
      { signal, capture: true },
    )
    if (!pointer) {
      box.addEventListener('focusout', () => finish(false), { signal })
      say(`Passo ${from + 1} levantado. Use as setas para mover, Espaço para soltar e Esc para cancelar.`)
      return
    }

    box.setPointerCapture(pointer.id)
    const startScroll = scroller.scrollTop
    let y = pointer.y
    const follow = () => {
      const wanted = tops[from]! + y - pointer.startY + scroller.scrollTop - startScroll
      const top = Math.max(tops[0]!, Math.min(tops[last]! + heights[last]! - height, wanted))
      slide(box, top - tops[from]!)
      let next = from
      while (next < last && top + height > middle(next + 1)) next++
      while (next > 0 && top < middle(next - 1)) next--
      if (next !== to) open(next)
    }
    const scroll = () => {
      if (signal.aborted) return
      const { top, bottom } = view()
      const past = Math.min(0, y - top - EDGE) || Math.max(0, y - bottom + EDGE)
      if (past) {
        scroller.scrollTop += Math.max(-1, Math.min(1, past / EDGE)) * MAX_SPEED
        follow()
      }
      requestAnimationFrame(scroll)
    }
    box.addEventListener('pointermove', (event) => ((y = event.clientY), follow()), { signal })
    box.addEventListener('pointerup', () => finish(true), { signal })
    box.addEventListener('lostpointercapture', () => finish(false), { signal })
    follow()
    scroll()
  }

  return {
    /** Classe da caixa enquanto está levantada. */
    stateOf: (index: number) => (moving?.from !== index ? '' : moving.held ? 'lifted held' : 'lifted'),
    /** O número que a caixa terá se a levantada for solta agora. */
    numberOf: (index: number) => {
      if (!moving) return index + 1
      const { from, to } = moving
      if (index === from) return to + 1
      return index + 1 + (index > from && index <= to ? -1 : index < from && index >= to ? 1 : 0)
    },
    moving: moving !== null,
    /** No pointerdown da caixa: os campos e os outros botões continuam com o próprio clique. */
    press: (event: PointerEvent<HTMLElement>) => {
      const box = event.currentTarget
      if (event.button !== 0 || (event.target as Element).closest('input, select, textarea, label, .edit, [popover], button:not(.grip, .say)')) return
      stop.current?.abort()
      const waiting = (stop.current = new AbortController())
      const { signal } = waiting
      const { pointerId: id, clientY: startY } = event
      window.addEventListener(
        'pointermove',
        ({ pointerId, clientY: y }) => {
          if (pointerId === id && Math.abs(y - startY) >= THRESHOLD) lift(box, { id, startY, y })
        },
        { signal },
      )
      for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => waiting.abort(), { signal })
    },
    /** Na alça, Espaço levanta. */
    pressKey: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== ' ' || event.repeat || moving) return
      event.preventDefault()
      lift(event.currentTarget.closest('li')!)
    },
  }
}
