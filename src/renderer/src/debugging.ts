import { useEffect, useRef, useState } from 'react'
import type { Examples } from '../../shared/data'
import type { Step } from '../../shared/steps'
import type { DebugResult } from '../../shared/types'
import type { Building } from './building'
import { messageOf, sentinel } from './bridge'

type Items = Building['items']

const without = (items: Items, key: number) => items.flatMap((item) => (item.key === key ? [] : item.key)).join()

/**
 * Último passo que rodou, depois de a lista mudar. Se foi ele que saiu ou trocou de lugar, a execução continua
 * do ponto em que ele estava.
 */
export function anchorAfter(before: Items, after: Items, anchor: number | null): number | null {
  if (anchor === null) return null
  const was = before.findIndex(({ key }) => key === anchor)
  const now = after.findIndex(({ key }) => key === anchor)
  if (was < 0 || (now >= 0 && (was === now || without(before, anchor) !== without(after, anchor)))) return now < 0 ? null : anchor
  return before.slice(0, was).findLast(({ key }) => after.some((item) => item.key === key))?.key ?? null
}

/** O passo que roda no próximo avanço, ou undefined no fim. */
export const nextAfter = (items: Items, anchor: number | null) => items[items.findIndex(({ key }) => key === anchor) + 1]

interface Ran extends DebugResult {
  /** O passo como estava quando rodou. */
  of: string
}

export type StepMark = 'rodando' | 'proximo' | 'passou' | 'falhou' | 'mudou'

/** Executa os passos do construtor um a um, no navegador que fica aberto entre eles. */
export function useDebug({ id, items, examples }: Pick<Building, 'id' | 'items' | 'examples'>, fail: (error: unknown) => void) {
  const [phase, setPhase] = useState<'parado' | 'abrindo' | 'pronto'>('parado')
  const [anchor, setAnchor] = useState<number | null>(null)
  const [results, setResults] = useState<Record<number, Ran>>({})
  const [running, setRunning] = useState<number | null>(null)
  /** O último que rodou, mesmo que tenha falhado. */
  const [latest, setLatest] = useState<number | null>(null)
  /** Segue sozinho até um passo ou até o fim. */
  const [going, setGoing] = useState(false)
  const [row, setRow] = useState(0)
  // A pessoa edita enquanto os passos rodam: cada volta lê o que está na tela agora.
  const live = useRef({ items, examples, anchor, row, going })
  // A linha escolhida pode ter saído da tabela: vale a que a tela mostra.
  live.current = { ...live.current, items, examples, row: Math.min(row, Math.max(0, (examples?.rows.length ?? 1) - 1)) }
  const place = (key: number | null) => {
    live.current.anchor = key
    setAnchor(key)
  }
  const follow = (on: boolean) => {
    live.current.going = on
    setGoing(on)
  }

  const known = useRef(items)
  useEffect(() => {
    if (known.current !== items) place(anchorAfter(known.current, items, live.current.anchor))
    known.current = items
  }, [items])

  const wanted = useRef(false)
  /** Cada início vale até o próximo, ou até a pessoa parar ou sair da tela. */
  const turn = useRef(0)
  useEffect(() => {
    // Terminou sem a pessoa pedir, como quando o celular é desconectado.
    const off = sentinel.on('debug', (on) => {
      if (on || !wanted.current) return
      wanted.current = false
      setPhase('parado')
      fail(new Error('A depuração terminou: o navegador ou o celular foi fechado.'))
    })
    return () => {
      off()
      // O navegador pode ainda estar abrindo.
      if (turn.current) void sentinel.stopDebug()
      wanted.current = false
      turn.current++
    }
  }, [])

  const stop = async () => {
    wanted.current = false
    turn.current++
    follow(false)
    setPhase('parado')
    await sentinel.stopDebug().catch(fail)
  }
  const start = async () => {
    const mine = ++turn.current
    wanted.current = false
    follow(false)
    setPhase('abrindo')
    setResults({})
    place(null)
    try {
      await sentinel.startDebug({ id, steps: live.current.items.map(({ step }) => step) })
      if (mine !== turn.current) return
      wanted.current = true
      setPhase('pronto')
    } catch (error) {
      if (mine !== turn.current) return
      setPhase('parado')
      fail(error)
    }
  }

  const run = async ({ key, step }: { key: number; step: Step }): Promise<boolean> => {
    setRunning(key)
    setLatest(key)
    try {
      const result = await sentinel.debugStep(step, live.current.examples as Examples | null, live.current.row)
      if (result.paused) return false
      setResults((all) => ({ ...all, [key]: { ...result, of: JSON.stringify(step) } }))
      if (result.ok && nextAfter(live.current.items, live.current.anchor)?.key === key) place(key)
      return result.ok
    } catch (error) {
      fail(new Error(messageOf(error)))
      return false
    } finally {
      setRunning(null)
    }
  }
  const only = (key: number) => {
    const item = live.current.items.find((item) => item.key === key)
    if (item) void run(item)
  }
  const advance = () => {
    const item = nextAfter(live.current.items, live.current.anchor)
    if (item) void run(item)
  }
  /** Roda em sequência e para no passo pedido, no fim ou na primeira falha. */
  const go = async (until: number | null = null) => {
    follow(true)
    while (live.current.going) {
      const item = nextAfter(live.current.items, live.current.anchor)
      if (!item || !(await run(item)) || item.key === until) break
    }
    follow(false)
  }
  const pause = () => {
    follow(false)
    void sentinel.pauseDebug().catch(fail)
  }
  /** O próximo avanço começa por este passo, sem rodar os que ficam entre os dois. */
  const moveTo = (key: number) => {
    const { items } = live.current
    place(items[items.findIndex((item) => item.key === key) - 1]?.key ?? null)
  }
  const next = nextAfter(items, anchor)
  const skip = () => next && place(next.key)
  /** Salvar completa os passos. O que já rodou continua valendo. */
  const adopt = (saved: Items) =>
    setResults((all) =>
      Object.fromEntries(
        Object.entries(all).map(([key, ran]) => {
          const [was, now] = [live.current.items, saved].map((list) => list.find((item) => item.key === Number(key)))
          return [key, now && was && ran.of === JSON.stringify(was.step) ? { ...ran, of: JSON.stringify(now.step) } : ran]
        }),
      ),
    )
  const markOf = (key: number, step: Step): StepMark | null => {
    if (phase !== 'pronto') return null
    if (running === key) return 'rodando'
    const ran = results[key]
    if (ran && ran.of !== JSON.stringify(step)) return next?.key === key ? 'proximo' : 'mudou'
    // A falha de antes não vale mais quando os passos anteriores rodaram de novo.
    if (next?.key === key && latest !== key) return 'proximo'
    if (ran && !ran.ok) return 'falhou'
    if (next?.key === key) return 'proximo'
    return ran ? 'passou' : null
  }

  return {
    phase, anchor, next, running, going, row, setRow, results, markOf, start, stop, advance, go, pause, only, moveTo, skip, adopt,
    active: phase !== 'parado',
    busy: running !== null || going,
  }
}

export type Debugging = ReturnType<typeof useDebug>
