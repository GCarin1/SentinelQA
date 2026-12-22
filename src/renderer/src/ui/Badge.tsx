import { Check, CircleAlert, CircleDashed, LoaderCircle, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export type Tone = 'ok' | 'erro' | 'aviso' | 'destaque' | 'neutro' | 'andamento'

const ICONS: Record<Tone, LucideIcon> = {
  ok: Check,
  erro: X,
  aviso: TriangleAlert,
  destaque: CircleAlert,
  neutro: CircleDashed,
  andamento: LoaderCircle,
}

/** Estado sempre com ícone e texto, para não depender só da cor. */
export function Badge({ tone, icon, children }: { tone: Tone; icon?: LucideIcon; children: ReactNode }) {
  const Icon = icon ?? ICONS[tone]
  return (
    <small className={`badge ${tone}`}>
      <Icon size={12} strokeWidth={2.5} aria-hidden />
      {children}
    </small>
  )
}

/** Só o ícone, quando o texto do estado já está ao lado. */
export function StatusIcon({ tone }: { tone: Tone }) {
  const Icon = ICONS[tone]
  return (
    <i className={`status ${tone}`} aria-hidden>
      <Icon size={12} strokeWidth={2.75} />
    </i>
  )
}
