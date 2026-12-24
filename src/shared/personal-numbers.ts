/** Cartão e celular escritos em um texto, sem esconder outros números do mesmo tamanho. */

function luhn(digits: string): boolean {
  let sum = 0
  for (let index = 0; index < digits.length; index++) {
    let digit = digits.charCodeAt(digits.length - 1 - index) - 48
    if (index % 2 && (digit *= 2) > 9) digit -= 9
    sum += digit
  }
  return sum % 10 === 0
}

/** Começos das bandeiras. Um em cada dez números passa no dígito verificador: sem isto, horários e pedidos sumiriam. */
const BRANDS: [RegExp, number[]][] = [
  [/^4/, [13, 16, 19]],
  [/^(?:5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, [16]],
  [/^3[47]/, [15]],
  [/^3(?:0[0-5]|095|[689])/, [14, 15, 16, 17, 18, 19]],
  [/^35/, [16, 17, 18, 19]],
  [/^(?:50|5[6-8]|6)/, [13, 14, 15, 16, 17, 18, 19]],
  [/^81/, [16, 17, 18, 19]],
]
export const isCard = (digits: string): boolean => BRANDS.some(([start, sizes]) => sizes.includes(digits.length) && start.test(digits)) && luhn(digits)

const RUN = /(?<!\d)\d(?:[ \t\u00a0.\u2010-\u2015-]{0,3}\d){12,}/g
/** Como um cartão é impresso: 4-4-4-4, com ou sem o final de 19 dígitos, 4-6-5 e 4-6-4. */
const LAYOUTS = [[4, 4, 4, 4, 3], [4, 4, 4, 4], [4, 6, 5], [4, 6, 4]]
const MAX_GROUPS = 6

export function coverCards(text: string, mask: string): string {
  return text.replace(RUN, (run, index: number) => {
    const groups = [...run.matchAll(/\d+/g)].map(({ 0: digits, index: from }) => ({ digits, from, to: from + digits.length }))
    const before = (at: number) => (at ? run.slice(groups[at - 1]!.to, groups[at]!.from) : /\d\.$/.test(text.slice(Math.max(0, index - 2), index)) ? '.' : '')
    const after = (at: number) => (at < groups.length - 1 ? before(at + 1) : /^\.\d/.test(text.slice(index + run.length, index + run.length + 2)) ? '.' : '')
    const joined = (from: number, count: number) => groups.slice(from, from + count).map(({ digits }) => digits).join('')
    const dots = (from: number, count: number) => groups.slice(from + 1, from + count).filter((_, at) => before(from + 1 + at) === '.').length
    let out = ''
    let last = 0
    const cover = (from: number, count: number) => {
      out += run.slice(last, groups[from]!.from) + mask
      last = groups[from + count - 1]!.to
    }
    if (groups.length > 1 && groups.length <= MAX_GROUPS && !dots(0, groups.length) && isCard(joined(0, groups.length))) cover(0, groups.length)
    else
      for (let at = 0; at < groups.length; at++) {
        const layout = LAYOUTS.find((sizes) => sizes.every((size, step) => groups[at + step]?.digits.length === size) && [0, sizes.length - 1].includes(dots(at, sizes.length)) && isCard(joined(at, sizes.length)))
        if (layout) {
          cover(at, layout.length)
          at += layout.length - 1
        } else if (before(at) !== '.' && after(at) !== '.' && isCard(groups[at]!.digits)) cover(at, 1)
      }
    return out + run.slice(last)
  })
}

const AREA = '(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])'
const GAP = '[ \\t\\u00a0\\u2010-\\u2015-]{0,3}'
const JOIN = '[ \\t\\u00a0\\u2010-\\u2015-]'
const NUMBER = `9${JOIN}?\\d{4}${JOIN}?\\d{4}|9\\d{2}${JOIN}\\d{3}${JOIN}\\d{3}|9\\d${JOIN}\\d{3}${JOIN}\\d{4}`
/**
 * Celular com DDD que existe e o 9 na frente. Onze dígitos juntos também contam: é como os sistemas guardam o número,
 * e um código que começa pela data ou por zeros fica de fora. Com ponto, só no formato completo, para um decimal continuar legível.
 */
const CELLPHONE = new RegExp(
  `(?<!\\d|\\d\\.)(?:(?:\\+|00)?55${GAP})?(?:\\(${GAP}0?${AREA}${GAP}\\)${GAP}(?:${NUMBER}|9\\d{4}\\.\\d{4})|0?${AREA}${GAP}(?:${NUMBER})|0?${AREA}\\.9\\d{4}[.-]\\d{4})(?!\\d|\\.\\d)`,
  'g',
)
/** Nome de um número que não é telefone. */
export const ORDER = /(?:pedido|protocolo|ordem|nota|processo|transa[cç][aã]o|contrato|c[oó]digo|order)s?(?:[_-]?(?:id|n[uú]mero|number))?$/i
const AFTER_NAME = /(?:[\s"':=#/.]|n[º°o.]{1,2}){0,12}$/i
/** Onze dígitos juntos logo depois de "pedido", "protocolo" e outros nomes assim continuam legíveis. */
export const coverCellphones = (text: string, mask: string): string =>
  text.replace(CELLPHONE, (found, index: number) => (/^\d{11}$/.test(found) && ORDER.test(text.slice(Math.max(0, index - 40), index).replace(AFTER_NAME, '')) ? found : mask))
