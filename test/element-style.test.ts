import { expect, it } from 'vitest'
import { colorText, contrastRatio, contrastText, measureFacts, textContrast, toMeasures, type RawMeasures, type Rgba } from '../src/shared/element-style'

const hex = (code: string): Rgba => [1, 3, 5].map((at) => parseInt(code.slice(at, at + 2), 16)).concat(1) as Rgba
const text = (color: string, layers: NonNullable<RawMeasures['text']>['layers'], size = 16, weight = 400) => ({ color: hex(color), family: 'Arial', size, weight, line: 'normal', layers })
const WHITE = hex('#ffffff')

it('o contraste confere com os valores de referência da WCAG', () => {
  // Pares conhecidos: os cinzas são os limites de 4,5:1 e 3:1 sobre branco.
  for (const [color, expected] of [['#000000', 21], ['#ffffff', 1], ['#767676', 4.54], ['#777777', 4.48], ['#949494', 3.03], ['#0000ff', 8.59], ['#ff0000', 4]] as const) {
    expect(contrastRatio(hex(color), WHITE)).toBeCloseTo(expected, 2)
    expect(contrastRatio(WHITE, hex(color))).toBe(contrastRatio(hex(color), WHITE))
  }
})

it('o mínimo depende do tamanho do texto', () => {
  const at = (color: string, size: number, weight = 400) => textContrast(text(color, [WHITE], size, weight)).contrast!
  expect(at('#767676', 16)).toMatchObject({ needed: 4.5, passes: true })
  expect(at('#777777', 16)).toMatchObject({ needed: 4.5, passes: false })
  expect(at('#949494', 24)).toMatchObject({ needed: 3, passes: true })
  expect(at('#949494', 18.67, 700)).toMatchObject({ needed: 3, passes: true })
  expect(at('#949494', 18.67)).toMatchObject({ needed: 4.5, passes: false })
})

it('combina camadas translúcidas até a primeira cor sólida', () => {
  // Preto a 50% sobre branco dá o cinza médio.
  const half = textContrast(text('#000000', [[0, 0, 0, 0.5], WHITE, hex('#ff0000')])).contrast!
  expect(half.ratio).toBeCloseTo(contrastRatio(hex('#000000'), [127.5, 127.5, 127.5, 1]), 5)
  // Sem fundo nenhum, a página é branca.
  expect(textContrast(text('#000000', [[0, 0, 0, 0]])).contrast!.ratio).toBeCloseTo(21, 5)
})

it('sem fundo sólido, diz por que não calculou', () => {
  expect(textContrast(text('#000000', [[0, 0, 0, 0], 'imagem', WHITE]))).toEqual({ contrast: null, reason: expect.stringContaining('imagem') })
  expect(textContrast(text('#000000', ['transparente', WHITE]))).toEqual({ contrast: null, reason: expect.stringContaining('transparente') })
  // Filtros, fundo indefinido e texto coberto também não têm um número confiável.
  for (const [layer, reason] of [['efeito', 'efeito visual'], ['desconhecido', 'não está definida'], ['fora', 'fora da tela']] as const) {
    expect(textContrast(text('#000000', [layer, WHITE]))).toEqual({ contrast: null, reason: expect.stringContaining(reason) })
  }
  // Uma imagem atrás de uma cor sólida não aparece.
  expect(textContrast(text('#000000', [WHITE, 'imagem'])).contrast).not.toBeNull()
})

it('escreve os valores para o painel e para o relato', () => {
  const raw: RawMeasures = { box: { x: 10, y: 20.5, width: 120, height: 44 }, margin: [0, 0, 0, 0], border: [1, 1, 1, 1], padding: [4, 8, 4, 8], background: WHITE, text: text('#777777', [WHITE]) }
  const facts = Object.fromEntries(measureFacts(toMeasures(raw, { name: 'Comprar', selector: '#comprar', tag: 'button' })))
  expect(facts).toMatchObject({ Tamanho: '120 x 44 px', Posição: 'x 10, y 20,5', Margem: '0 px', Preenchimento: 'cima 4, direita 8, baixo 4, esquerda 8 px', 'Cor do texto': '#777777', Contraste: '4,47:1, não atende ao mínimo de 4,5:1 (WCAG AA)' })
  expect(contrastText({ ratio: 4.499, needed: 4.5, passes: false })).toBe('4,49:1, não atende ao mínimo de 4,5:1 (WCAG AA)')
  expect(colorText([0, 0, 0, 0])).toBe('transparente')
  expect(Object.fromEntries(measureFacts(toMeasures({ ...raw, text: null }, { name: '', selector: '', tag: 'div' })))['Contraste']).toBe('Não calculado. O elemento não tem texto.')
})
