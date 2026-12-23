import { expect, it } from 'vitest'
import { MASK, maskBody, maskHeaders, maskText } from '../src/shared/mask'

it('esconde o valor inteiro de um campo secreto em um JSON cortado', () => {
  const cut = '{"pin":1234,"cvv":"999","card_number":"4111111111111111","password":["um","dois"],"refresh_token":{"value":"tres \\" ]"},"nome":"Caneta","otp":"4455","itens":[{"id":7},{"jwt":"abc'
  const text = maskBody(cut)!
  expect(text).not.toMatch(/1234|999|4111|um"|dois|tres|4455|abc/)
  expect(text).toContain('"nome":"Caneta"')
  expect(text).toContain('{"id":7}')
  expect(maskHeaders({ 'x-csrf': 'valor-secreto' })['x-csrf']).toBe(MASK)
  expect(maskText('https://exemplo.com/volta?code=abcdefghijklmnopqrstuv&x=1')).toBe(`https://exemplo.com/volta?code=${MASK}&x=1`)
  expect(maskText('https://exemplo.com/?code=PROMO10')).toContain('PROMO10')
})
