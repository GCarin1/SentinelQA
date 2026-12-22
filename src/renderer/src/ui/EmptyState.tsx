import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function EmptyState({ Icon, title, text, children }: { Icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <i className="empty-icon" aria-hidden>
        <Icon size={24} strokeWidth={1.5} />
      </i>
      <h2>{title}</h2>
      <p>{text}</p>
      {children && <div className="row wrap center">{children}</div>}
    </div>
  )
}

/** Forma do conteúdo enquanto ele não chega. Só aparece se a espera passar de um instante. */
export const Skeleton = () => (
  <div className="skeleton" aria-hidden>
    {[60, 92, 78, 85, 40].map((width) => (
      <i key={width} style={{ width: `${width}%` }} />
    ))}
  </div>
)
