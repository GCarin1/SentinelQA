import type { Rgba } from '../../shared/element-style'
import { DEFAULT_THEME, presetCss, presetOf, resolveTheme, type OwnTheme } from '../../shared/themes'
import type { Settings } from '../../shared/types'

/** Última aparência, para a janela não abrir com outra cor enquanto as preferências chegam. */
const LAST_KEY = 'tema'
const darkSystem = matchMedia('(prefers-color-scheme: dark)')
const colors = new CSSStyleSheet()
const own = new CSSStyleSheet()

/** `replaceSync` ignora `@import`: um tema não busca nada fora do aplicativo. */
function put(preset: string, css: string): void {
  colors.replaceSync(preset)
  own.replaceSync(css)
}
let current: Pick<Settings, 'theme' | 'themes'> = { theme: DEFAULT_THEME, themes: [] }
let preview: OwnTheme | null = null

function apply(): void {
  const { preset, css } = preview ? { preset: presetOf(preview.base), css: preview.css } : resolveTheme(current.theme, current.themes, darkSystem.matches)
  const base = presetCss(preset)
  put(base, css)
  if (!preview) localStorage.setItem(LAST_KEY, JSON.stringify([base, css]))
}

/** Antes da primeira tela. */
export function startTheme(): void {
  document.adoptedStyleSheets = [colors, own]
  try {
    const [base, css] = JSON.parse(localStorage.getItem(LAST_KEY) ?? '[]') as string[]
    put(base ?? presetCss(presetOf(DEFAULT_THEME)), css ?? '')
  } catch {
    put(presetCss(presetOf(DEFAULT_THEME)), '')
  }
  darkSystem.addEventListener('change', apply)
}
export function setTheme(settings: Pick<Settings, 'theme' | 'themes'>): void {
  current = settings
  apply()
}
/** Mostra um tema em edição sem guardar. Null volta ao escolhido. */
export function previewTheme(theme: OwnTheme | null): void {
  preview = theme
  apply()
}
let onPause = (): void => {}
/** O editor aberto continua com o CSS, mas para de mostrá-lo. */
export const whenPaused = (work: () => void): void => void (onPause = work)
export function pausePreview(): void {
  previewTheme(null)
  onPause()
}
/** Regras que o navegador entendeu. Zero com texto é um CSS que não vale nada. */
export const ruleCount = (): number => own.cssRules.length

const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
/** A cor de uma variável como ela aparece agora, em qualquer formato em que tenha sido escrita. */
export function shownColor(name: string): Rgba {
  const probe = document.createElement('i')
  probe.style.color = `var(--${name})`
  document.documentElement.append(probe)
  canvas.clearRect(0, 0, 1, 1)
  canvas.fillStyle = getComputedStyle(probe).color
  canvas.fillRect(0, 0, 1, 1)
  probe.remove()
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
  return [r!, g!, b!, a! / 255]
}
