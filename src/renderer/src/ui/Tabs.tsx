import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'

interface Tab {
  title: string
  content: ReactNode
  /** Só monta quando a pessoa a abre pela primeira vez. */
  late?: boolean
}

/** As abas fechadas continuam montadas: trocar de aba não perde um texto em edição. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const id = useId()
  const [active, setActive] = useState(0)
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set([0]))
  const show = (index: number) => {
    setActive(index)
    setOpened(new Set([...opened, index]))
  }
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    const next = (active + step + tabs.length) % tabs.length
    show(next)
    ;(event.currentTarget.children[next] as HTMLElement).focus()
  }
  return (
    <>
      <div className="tabs" role="tablist" aria-label={label} onKeyDown={move}>
        {tabs.map(({ title }, index) => (
          <button
            key={title}
            type="button"
            role="tab"
            id={`${id}${index}`}
            aria-controls={`${id}p${index}`}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            onClick={() => show(index)}
          >
            {title}
          </button>
        ))}
      </div>
      {tabs.map(({ title, content, late }, index) => (
        <div
          key={title}
          className="tab-panel"
          role="tabpanel"
          id={`${id}p${index}`}
          aria-labelledby={`${id}${index}`}
          hidden={index !== active}
        >
          {(!late || opened.has(index)) && content}
        </div>
      ))}
    </>
  )
}
