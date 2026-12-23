/** Alterna entre partes da mesma página. */
export function Views({
  label,
  options,
  counts,
  active,
  change,
}: {
  label: string
  options: string[]
  counts?: number[]
  active: number
  change: (index: number) => void
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option, index) => (
        <button key={index} type="button" aria-pressed={active === index} onClick={() => change(index)}>
          {option}
          {counts && <small> {counts[index]}</small>}
        </button>
      ))}
    </div>
  )
}
