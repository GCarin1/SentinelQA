import { expect, it } from 'vitest'
import { readText } from '../src/main/text'

const text = 'Promoção não vale para o frete.\nRegra nº 2: “até 10%”.'

it('lê um arquivo de texto em cada codificação comum do Windows', () => {
  const wide = Buffer.from(text, 'utf16le')
  const latin = Buffer.from([...'Promoção: 10% “só hoje”'].map((char) => ({ '“': 0x93, '”': 0x94 })[char] ?? char.charCodeAt(0)))
  expect(readText(Buffer.from(text))).toBe(text)
  expect(readText(Buffer.from(`\ufeff${text}`))).toBe(text)
  expect(readText(wide)).toBe(text)
  expect(readText(Buffer.concat([Buffer.from([0xff, 0xfe]), wide]))).toBe(text)
  expect(readText(Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(wide).swap16()]))).toBe(text)
  expect(readText(latin)).toBe('Promoção: 10% “só hoje”')
  expect(readText(Buffer.alloc(0))).toBe('')
})
