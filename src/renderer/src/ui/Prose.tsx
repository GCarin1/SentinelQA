import type { ReactNode } from 'react'

const inline = (text: string): ReactNode[] =>
  text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .map((part, index) =>
      part.startsWith('**') && part.length > 4 ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : part.startsWith('`') && part.length > 2 ? (
        <code key={index}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    )

/** Mostra o Markdown simples dos relatos: títulos, listas, negrito e código. Nada vira HTML. */
export function Prose({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  const lines = text.split('\n')
  for (let at = 0; at < lines.length;) {
    const line = lines[at]!
    const take = (test: RegExp) => {
      const taken: string[] = []
      while (at < lines.length && test.test(lines[at]!)) taken.push(lines[at++]!.replace(test, ''))
      return taken
    }
    const key = at
    if (!line.trim()) at++
    else if (/^\s*```/.test(line)) {
      at++
      const code: string[] = []
      while (at < lines.length && !/^\s*```/.test(lines[at]!)) code.push(lines[at++]!)
      at++
      blocks.push(<pre key={key}>{code.join('\n')}</pre>)
    } else if (/^#{1,6}\s/.test(line)) {
      at++
      blocks.push(<h4 key={key}>{inline(line.replace(/^#+\s+/, ''))}</h4>)
    } else if (/^\s*[-*]\s/.test(line)) {
      const items = take(/^\s*[-*]\s+/)
      if (!items.length) at++
      blocks.push(
        <ul key={key}>
          {items.map((item, index) => (
            <li key={index}>{inline(item)}</li>
          ))}
        </ul>,
      )
    } else if (/^\s*\d+[.)]\s/.test(line)) {
      const start = Number(/\d+/.exec(line)![0])
      blocks.push(
        <ol key={key} start={start}>
          {take(/^\s*\d+[.)]\s+/).map((item, index) => (
            <li key={index}>{inline(item)}</li>
          ))}
        </ol>,
      )
    } else {
      at++
      blocks.push(<p key={key}>{inline(line)}</p>)
    }
  }
  return <div className="prose">{blocks}</div>
}
