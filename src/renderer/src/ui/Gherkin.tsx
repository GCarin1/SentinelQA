/** Linha de um passo, com a palavra-chave e os valores em destaque. O texto não muda. */
export function GherkinLine({ text }: { text: string }) {
  const [, keyword = '', rest = ''] = /^(\S+)([\s\S]*)$/.exec(text) ?? []
  return (
    <>
      <b>{keyword}</b>
      {rest.split(/("[^"]*")/).map((part, index) => (index % 2 ? <em key={index}>{part}</em> : part))}
    </>
  )
}
