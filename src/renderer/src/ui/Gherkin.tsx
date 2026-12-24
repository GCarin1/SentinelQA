import { splitKeyword } from '../../../shared/steps'

/** Linha de um passo, com a palavra-chave e os valores em destaque. O texto não muda. */
export function GherkinLine({ text }: { text: string }) {
  const { word, rest, language } = splitKeyword(text)
  return (
    <>
      {word && <b lang={language === 'en' ? 'en' : undefined}>{word}</b>}
      {word && ' '}
      {rest.split(/("[^"]*")/).map((part, index) => (index % 2 ? <em key={index}>{part}</em> : part))}
    </>
  )
}
