/** Filtro de uma escolha, com a quantidade de cada uma. */
export function Chips<T extends string>({
  label,
  options,
  value,
  change,
}: {
  label: string
  options: { id: T; label: string; count: number }[]
  value: T
  change: (id: T) => void
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(({ id, label: name, count }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => change(id)}>
          {name} <span>{count}</span>
        </button>
      ))}
    </div>
  )
}
