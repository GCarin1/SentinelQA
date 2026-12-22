import { extractText, getDocumentProxy } from 'unpdf'

/** Texto de um PDF, uma página após a outra. Imagens ficam de fora. */
export async function pdfToText(file: Uint8Array): Promise<string> {
  let pages: string[]
  try {
    // A leitura assume o controle da memória recebida, então vai uma cópia.
    const pdf = await getDocumentProxy(new Uint8Array(file))
    try {
      pages = (await extractText(pdf, { mergePages: false })).text
    } finally {
      await pdf.loadingTask.destroy()
    }
  } catch (error) {
    throw new Error((error as Error).name === 'PasswordException' ? 'tem senha. Salve uma cópia sem senha para importar.' : 'não é um PDF válido ou está danificado.')
  }
  const text = pages
    .map((page) => page.replace(/[ \t]+\n/g, '\n').trim())
    .filter(Boolean)
    .join('\n\n')
  if (!text) throw new Error('não tem texto. Documentos digitalizados como imagem não podem ser lidos.')
  return text
}
