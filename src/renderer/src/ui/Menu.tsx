import { Ellipsis } from 'lucide-react'
import { useId, type KeyboardEvent, type ReactNode } from 'react'

const items = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)')]

interface MenuProps {
  label: string
  icon?: ReactNode
  /** Só o ícone à vista. */
  compact?: boolean
  children: ReactNode
}

/** Ações menos usadas. O popover nativo cuida do Esc, do clique fora e da camada. */
export function Menu({ label, icon, compact, children }: MenuProps) {
  const id = useId()
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const list = items(event.currentTarget)
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    list.at(next % list.length)?.focus()
  }
  return (
    <>
      <button
        type="button"
        className={compact ? 'icon' : undefined}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        popoverTarget={id}
        aria-haspopup="menu"
      >
        {icon ?? <Ellipsis size={15} aria-hidden />} {!compact && label}
      </button>
      <div
        id={id}
        popover="auto"
        role="menu"
        className="menu"
        onKeyDown={move}
        onToggle={({ currentTarget, newState }) => newState === 'open' && items(currentTarget)[0]?.focus()}
        onClick={({ currentTarget }) => currentTarget.hidePopover()}
      >
        {children}
      </div>
    </>
  )
}

interface ItemProps {
  icon?: ReactNode
  danger?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

export function MenuItem({ icon, danger, disabled, onClick, children }: ItemProps) {
  return (
    <button type="button" role="menuitem" className={danger ? 'danger' : undefined} disabled={disabled} onClick={onClick}>
      {icon} {children}
    </button>
  )
}
