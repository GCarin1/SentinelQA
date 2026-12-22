import { X } from 'lucide-react'
import type { ClipboardEvent } from 'react'
import { pasteCells, type Examples } from '../../shared/data'

interface Props {
  examples: Examples
  /** Colunas de senha, digitadas sem mostrar. */
  hidden: string[]
  change: (examples: Examples) => void
}

export function ExamplesEditor({ examples: { columns, rows }, hidden, change }: Props) {
  const paste = (line: number, column: number) => (event: ClipboardEvent) => {
    const next = pasteCells({ columns, rows }, event.clipboardData.getData('text/plain'), line, column)
    if (!next) return
    event.preventDefault()
    change(next)
  }
  return (
    <table className="examples">
      <thead>
        <tr>
          {columns.map((name, column) => (
            <th key={column}>
              <div className="row">
                <input aria-label={`Nome da coluna ${column + 1}`} value={name} onPaste={paste(-1, column)} onChange={({ target }) => change({ columns: columns.with(column, target.value), rows })} />
                <button
                  type="button"
                  className="icon"
                  aria-label={`Tirar coluna ${column + 1}`}
                  disabled={columns.length === 1}
                  onClick={() => change({ columns: columns.toSpliced(column, 1), rows: rows.map((row) => row.toSpliced(column, 1)) })}
                >
                  <X size={14} />
                </button>
              </div>
            </th>
          ))}
          <th>
            <button type="button" onClick={() => change({ columns: [...columns, ''], rows: rows.map((row) => [...row, '']) })}>
              Nova coluna
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, line) => (
          <tr key={line}>
            {columns.map((name, column) => (
              <td key={column}>
                <input
                  type={hidden.includes(name) ? 'password' : 'text'}
                  aria-label={`${name || `Coluna ${column + 1}`}, linha ${line + 1}`}
                  value={row[column] ?? ''}
                  onPaste={paste(line, column)}
                  onChange={({ target }) => change({ columns, rows: rows.with(line, row.with(column, target.value)) })}
                />
              </td>
            ))}
            <td>
              <button type="button" className="icon" aria-label={`Tirar linha ${line + 1}`} disabled={rows.length === 1} onClick={() => change({ columns, rows: rows.toSpliced(line, 1) })}>
                <X size={14} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={columns.length + 1}>
            <button type="button" onClick={() => change({ columns, rows: [...rows, columns.map(() => '')] })}>
              Nova linha
            </button>
          </td>
        </tr>
      </tfoot>
    </table>
  )
}
