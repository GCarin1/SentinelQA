import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio, type Rgba } from '../src/shared/element-style'
import { ENVIRONMENT_COLORS } from '../src/shared/preferences'
import { checkThemes, colorsOf, ENVIRONMENT_PALETTE, presetCss, resolveTheme, setColor, starterCss, THEME_COLORS, THEMES, type OwnTheme, type ThemeColor } from '../src/shared/themes'

const rgb = (hex: string): Rgba => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(1) as Rgba
const mix = (a: Rgba, b: Rgba, share: number) => [0, 1, 2].map((at) => a[at]! * share + b[at]! * (1 - share)).concat(1) as Rgba

describe.each(THEMES)('tema $name', ({ colors, light }) => {
  const color = (name: ThemeColor) => rgb(colors[name])
  const surfaces = ['bg', 'panel', 'raised', 'float'] as const
  const weak = (pairs: [string, Rgba, Rgba, number][]) =>
    pairs.filter(([, front, back, least]) => contrastRatio(front, back) < least).map(([name, front, back]) => `${name} ${contrastRatio(front, back).toFixed(2)}`)

  it('tem todas as cores, e o texto é lido em qualquer superfície', () => {
    for (const { name } of THEME_COLORS) expect(colors[name], name).toMatch(/^#[0-9a-f]{6}$/)
    expect(contrastRatio(color('bg'), rgb('#ffffff')) < 1.5).toBe(light)
    expect(
      weak([
        ...surfaces.flatMap((back): [string, Rgba, Rgba, number][] => [
          [`texto em ${back}`, color('text'), color(back), 7],
          [`secundário em ${back}`, color('muted'), color(back), 4.5],
        ]),
        ...(['accent', 'ok', 'warning', 'error'] as const).flatMap((name) => [
          ...(['bg', 'panel', 'float'] as const).map((back): [string, Rgba, Rgba, number] => [`${name} em ${back}`, color(name), color(back), 4.5]),
          // O selo é a cor sobre ela mesma, bem clara.
          [`selo ${name} selecionado`, color(name), mix(color(name), color('bg'), 0.13), 4.5] as [string, Rgba, Rgba, number],
          [`selo ${name}`, color(name), mix(color(name), color('panel'), 0.13), 4.5] as [string, Rgba, Rgba, number],
        ]),
        ...(['accent', 'warning', 'error'] as const).map((back): [string, Rgba, Rgba, number] => [`letra sobre ${back}`, color('accent-ink'), color(back), 4.5]),
        ['borda de campo', color('field'), color('bg'), 3],
        ['gráfico passou', color('passed'), color('panel'), 3],
        ['gráfico falhou', color('failed'), color('panel'), 3],
      ]),
    ).toEqual([])
  })

  it('a cor do ambiente é lida em qualquer superfície, e a faixa dela não apaga o texto', () => {
    expect(
      weak(
        ENVIRONMENT_COLORS.flatMap((name): [string, Rgba, Rgba, number][] => {
          const own = rgb(ENVIRONMENT_PALETTE[name][light ? 'light' : 'dark'])
          const band = mix(own, color('panel'), 0.14)
          return [
            ...surfaces.map((back): [string, Rgba, Rgba, number] => [`${name} em ${back}`, own, color(back), 4.5]),
            [`${name}, ícone na faixa`, own, band, 3],
            [`${name}, texto na faixa`, color('text'), band, 4.5],
            [`${name}, secundário na faixa`, color('muted'), band, 4.5],
          ]
        }),
      ),
    ).toEqual([])
  })
})

it('cada tema declara as cores do ambiente, em um par que segue o claro e o escuro', () => {
  for (const theme of THEMES) for (const name of ENVIRONMENT_COLORS) expect(presetCss(theme)).toMatch(new RegExp(`--env-${name}: light-dark\\(#[0-9a-f]{6}, #[0-9a-f]{6}\\);`))
})

it('as folhas de estilo não têm cor fixa fora do que é desenhado sobre uma imagem', () => {
  const dir = join(__dirname, '../src/renderer/src/styles')
  const fixed = readdirSync(dir).flatMap((file) =>
    readFileSync(join(dir, file), 'utf8')
      .split('\n')
      .filter((line) => /(#|%23)[0-9a-f]{3,8}\b|rgba?\(/i.test(line.replace("stroke='%238a8d90'", '')) && !/^\s*--shadow|::backdrop|^\.device /.test(line)),
  )
  expect(fixed).toEqual([])
})

describe('tema próprio', () => {
  const own = (patch: Partial<OwnTheme> = {}): OwnTheme => ({ id: 'a1', name: 'Meu tema', base: 'claro', css: '', ...patch })

  it('parte de um padrão, e a cor trocada muda só o valor dela', () => {
    const css = starterCss(THEMES[0]!)
    const next = setColor(css, 'accent', '#123456')
    expect(next).toContain('--accent: #123456; /* Destaque */')
    expect(next).toContain(`--accent-ink: ${THEMES[0]!.colors['accent-ink']};`)
    expect(setColor(next, 'accent', THEMES[0]!.colors.accent)).toBe(css)
  })
  it('não confunde a cor da tela toda com a de um pedaço dela, e a miniatura usa só cores', () => {
    expect(setColor('.main{--bg:red}', 'bg', '#000')).toBe('.main{--bg:red}\n:root { --bg: #000; }\n')
    const css = ':root{--bg:#123; --text:rgb(1 2 3); --accent:url(http://fora.test/x.png)} .x{--panel:red}'
    const base = THEMES.find(({ id }) => id === 'claro')!.colors
    expect(colorsOf(own({ css }))).toEqual({ ...base, bg: '#123', text: 'rgb(1 2 3)' })
  })
  it('troca onde o valor vale por último, ignora comentário e acrescenta a cor que falta', () => {
    expect(setColor(':root{--bg:red}.x{}:root{--bg:blue}', 'bg', '#000')).toBe(':root{--bg:red}.x{}:root{--bg:#000}')
    expect(setColor(':root{--bg:red} /* --bg: blue; */', 'bg', '#000')).toBe(':root{--bg:#000} /* --bg: blue; */')
    expect(setColor('', 'bg', '#000')).toBe(':root { --bg: #000; }\n')
  })
  it('usa o CSS por cima do padrão de origem, segue o sistema e volta ao padrão quando foi apagado', () => {
    expect(resolveTheme('a1', [own({ css: 'x{}' })], true)).toMatchObject({ preset: { id: 'claro' }, css: 'x{}' })
    expect(resolveTheme('sistema', [], true).preset.id).toBe('grafite')
    expect(resolveTheme('sistema', [], false).preset.id).toBe('claro')
    expect(resolveTheme('apagado', [], false).preset.id).toBe('grafite')
    expect(presetCss(THEMES.find(({ id }) => id === 'papel')!)).toContain('color-scheme: light')
  })
  it('recusa nome vazio, repetido ou de um padrão, e CSS grande demais', () => {
    expect(checkThemes([own({ name: '  Meu  ' , base: 'sumiu' })])).toEqual([own({ name: 'Meu', base: 'grafite' })])
    expect(() => checkThemes([own({ name: ' ' })])).toThrow('nome')
    expect(() => checkThemes([own(), own({ id: 'b', name: 'meu tema' })])).toThrow('Já existe')
    expect(() => checkThemes([own({ name: 'Grafite' })])).toThrow('Já existe')
    expect(() => checkThemes([own({ id: 'claro' })])).toThrow('inválido')
    expect(() => checkThemes([own({ css: 'a'.repeat(100_001) })])).toThrow('100 mil')
  })
})
