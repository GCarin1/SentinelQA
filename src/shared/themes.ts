import { ENVIRONMENT_COLORS, type EnvironmentColor } from './preferences'

/** Cores que um tema define. As demais são misturas delas, em base.css. */
export const THEME_COLORS = [
  { name: 'bg', label: 'Fundo' },
  { name: 'panel', label: 'Painéis e barra lateral' },
  { name: 'raised', label: 'Botões e seleção' },
  { name: 'float', label: 'Menus e avisos' },
  { name: 'line', label: 'Linhas' },
  { name: 'line-strong', label: 'Bordas' },
  { name: 'field', label: 'Borda dos campos' },
  { name: 'text', label: 'Texto' },
  { name: 'muted', label: 'Texto secundário' },
  { name: 'accent', label: 'Destaque' },
  { name: 'accent-ink', label: 'Texto sobre o destaque' },
  { name: 'ok', label: 'Passou' },
  { name: 'warning', label: 'Atenção' },
  { name: 'error', label: 'Falhou' },
  { name: 'passed', label: 'Gráficos: passou' },
  { name: 'failed', label: 'Gráficos: falhou' },
] as const
export type ThemeColor = (typeof THEME_COLORS)[number]['name']

export interface Theme {
  id: string
  name: string
  light: boolean
  colors: Record<ThemeColor, string>
}
/** Tema feito pela pessoa. O CSS vale por cima do padrão de que ele partiu. */
export interface OwnTheme {
  id: string
  name: string
  base: string
  css: string
}

const theme = (id: string, name: string, light: boolean, values: string): Theme => {
  const list = values.trim().split(/\s+/)
  return { id, name, light, colors: Object.fromEntries(THEME_COLORS.map((color, index) => [color.name, `#${list[index]}`])) as Theme['colors'] }
}

// Na ordem de THEME_COLORS. `test/themes.test.ts` confere o contraste de cada um.
export const THEMES: Theme[] = [
  theme('grafite', 'Grafite', false, '17181a 1e2022 282b2e 2e3235 2d3033 43484d 62686e eceae6 a6a8aa 93afca 14191f 92bc9b d6b27a e39a92 4f87c0 c8645c'),
  theme('noite', 'Noite', false, '131824 1a2030 242c3f 2a3348 29324a 3f4a66 66738f e4e9f2 a3adc2 9bb3e0 101625 8fbfa4 d8b67e e59c9c 5b8bd0 cc6a68'),
  theme('floresta', 'Floresta', false, '141a17 1b231f 25302a 2b3831 2a352f 405047 64776c e6ebe5 a3afa7 9cc0a6 101913 9cc48f d9b878 e49e90 4f8cb5 c96a59'),
  theme('ameixa', 'Ameixa', false, '1b171d 231e26 2f2833 372f3c 342d38 4d4353 756a7c ece6ed aea5b2 c3a8cd 1d1521 98bf9f d8b482 e79c9c 6c88c6 cb6870'),
  theme('cafe', 'Café', false, '1c1815 25201c 322b26 3a322c 38302a 52473e 7b6e62 efe7dc b3a698 d3ae8c 21180f a2be8f dcb66f e79c89 5f8dba c9675a'),
  theme('contraste', 'Alto contraste', false, '000000 0a0a0a 1c1c1c 1f1f1f 6e6e6e 8f8f8f b0b0b0 ffffff dcdcdc a9cdf2 000000 a5dcb0 f2cf8f ffb3ab 74a9e0 ee8a80'),
  theme('claro', 'Claro', true, 'ffffff f4f5f6 e7e9eb ffffff dcdfe2 bfc4c9 82888f 1f2326 565c62 2f5f8f ffffff 2c6a3e 7a5208 a93a32 3f78b3 bf5148'),
  theme('nevoa', 'Névoa', true, 'eff2f5 e4e9ee d6dde4 f8fafb cdd5dd aab5c0 727e8a 1c2733 4b5865 2a5880 ffffff 23603a 714a06 9c342e 3a72ab b44a42'),
  theme('papel', 'Papel', true, 'faf6ee f1ebdf e5dccb fdfaf4 dcd2bf bfb29b 857a67 2b2620 625849 7a4f24 ffffff 3f6428 754e00 a03a28 4274a5 b54e3f'),
]

/** Cores dos ambientes. São as mesmas em todos os temas, em um par que segue o modo claro ou escuro. */
export const ENVIRONMENT_PALETTE: Record<EnvironmentColor, { light: string; dark: string }> = {
  azul: { light: '#2f5f8f', dark: '#7fa6cf' },
  verde: { light: '#3c6b45', dark: '#86b08f' },
  ocre: { light: '#7a5a14', dark: '#c9a765' },
  vinho: { light: '#8c3b45', dark: '#d1919a' },
  violeta: { light: '#66508c', dark: '#b09fd0' },
  cinza: { light: '#55606b', dark: '#a0a9b2' },
}

/** Acompanha o modo claro ou escuro do computador. */
export const SYSTEM_THEME = 'sistema'
export const DEFAULT_THEME = 'grafite'
const LIGHT_THEME = 'claro'
export const MAX_THEME_CSS = 100_000
export const MAX_THEMES = 50

export const presetOf = (id: string, dark = true): Theme =>
  THEMES.find((item) => item.id === (id === SYSTEM_THEME ? (dark ? DEFAULT_THEME : LIGHT_THEME) : id)) ?? THEMES[0]!

/** O padrão e o CSS que formam o tema escolhido. Um tema apagado volta ao padrão do aplicativo. */
export function resolveTheme(id: string, own: OwnTheme[], dark: boolean): { preset: Theme; css: string } {
  const mine = own.find((item) => item.id === id)
  return { preset: presetOf(mine ? mine.base : id, dark), css: mine?.css ?? '' }
}

export const presetCss = ({ light, colors }: Theme): string =>
  `:root {\n  color-scheme: ${light ? 'light' : 'dark'};\n${THEME_COLORS.map(({ name }) => `  --${name}: ${colors[name]};`).join('\n')}\n${ENVIRONMENT_COLORS.map((name) => `  --env-${name}: light-dark(${ENVIRONMENT_PALETTE[name].light}, ${ENVIRONMENT_PALETTE[name].dark});`).join('\n')}\n}\n`

/** Ponto de partida de um tema próprio, com o nome de cada cor ao lado. */
export const starterCss = (preset: Theme): string =>
  `/* Cores do tema. Qualquer outra regra de CSS também vale aqui. */\n:root {\n  color-scheme: ${preset.light ? 'light' : 'dark'};\n${THEME_COLORS.map(({ name, label }) => `  --${name}: ${preset.colors[name]}; /* ${label} */`).join('\n')}\n}\n`

const declaration = (name: string) => new RegExp(`(--${name}\\s*:\\s*)([^;}]*)`, 'g')
/** Sem os comentários, mas com o mesmo tamanho, para as posições continuarem valendo. */
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (text) => ' '.repeat(text.length))

/** Onde está o valor que vale para a tela toda: o último em `:root`, `html`, `body` ou `*`. */
function placeOf(css: string, name: ThemeColor): { start: number; value: string } | null {
  const plain = withoutComments(css)
  const last = [...plain.matchAll(declaration(name))].findLast(({ index }) => {
    const block = plain.lastIndexOf('{', index)
    const selector = plain.slice(Math.max(...['{', '}', ';'].map((mark) => plain.lastIndexOf(mark, block - 1))) + 1, block)
    return selector.split(',').some((part) => /^(:root|html|body|\*)$/.test(part.trim()))
  })
  return last ? { start: last.index + last[1]!.length, value: css.slice(last.index + last[1]!.length, last.index + last[0].length) } : null
}

/** Troca o valor de uma cor no CSS, onde ele vale por último, ou a acrescenta. */
export function setColor(css: string, name: ThemeColor, value: string): string {
  const place = placeOf(css, name)
  if (!place) return `${css.trimEnd()}\n:root { --${name}: ${value}; }\n`.trimStart()
  return css.slice(0, place.start) + value + css.slice(place.start + place.value.length)
}

/** Cores de um tema próprio para a miniatura. Só entra o que é uma cor escrita por extenso. */
export const colorsOf = ({ base, css }: OwnTheme): Theme['colors'] => {
  const { colors } = presetOf(base)
  const own = THEME_COLORS.map(({ name }) => [name, placeOf(css, name)?.value.trim() ?? ''] as const)
  return { ...colors, ...Object.fromEntries(own.filter(([, value]) => /^(#[\da-f]{3,8}|[a-z]+|(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([\d\s.,%/+a-z-]*\))$/i.test(value))) }
}

/** Confere os temas que chegam da tela ou de um perfil. */
export function checkThemes(themes: OwnTheme[]): OwnTheme[] {
  if (themes.length > MAX_THEMES) throw new Error(`Guarde até ${MAX_THEMES} temas.`)
  const names = new Set<string>()
  const ids = new Set<string>()
  return themes.map(({ id, name, base, css }) => {
    const title = String(name).trim().slice(0, 60)
    if (!title) throw new Error('Dê um nome ao tema.')
    const key = title.toLocaleLowerCase('pt-BR')
    if (names.has(key) || THEMES.some((item) => item.name.toLocaleLowerCase('pt-BR') === key)) throw new Error(`Já existe um tema chamado ${title}.`)
    if (!id || ids.has(id) || id === SYSTEM_THEME || THEMES.some((item) => item.id === id)) throw new Error('Tema inválido.')
    if (String(css).length > MAX_THEME_CSS) throw new Error('O CSS do tema passa de 100 mil caracteres.')
    names.add(key)
    ids.add(id)
    return { id: String(id), name: title, base: presetOf(String(base)).id, css: String(css) }
  })
}
