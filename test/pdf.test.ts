import { expect, it } from 'vitest'
import { pdfToText } from '../src/main/pdf'
import { pdf } from './fixtures'

it('lê as páginas em ordem, com acentos e quebras de linha', async () => {
  const file = pdf('Aprovação\nSó gerente aprova.', '', 'Limite de R$ 10 mil')
  expect(await pdfToText(file)).toBe('Aprovação\nSó gerente aprova.\n\nLimite de R$ 10 mil')
  // O arquivo recebido continua utilizável.
  expect(file.byteLength).toBeGreaterThan(0)
})

it('explica o que não consegue ler', async () => {
  await expect(pdfToText(pdf(''))).rejects.toThrow('não tem texto')
  await expect(pdfToText(Buffer.from('não é pdf'))).rejects.toThrow('não é um PDF válido')
})
