/** Alterna entre duas listas da mesma página. */
export function Views({
  label,
  options,
  active,
  change,
}: {
  label: string
  options: string[]
  active: number
  change: (index: number) => void
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option, index) => (
        <button key={index} type="button" aria-pressed={active === index} onClick={() => change(index)}>
          {option}
        </button>
      ))}
    </div>
  )
}
