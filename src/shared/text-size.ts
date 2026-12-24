import type { Preferences } from './preferences'

const ZOOM: Record<Preferences['textSize'], number> = { normal: 1, grande: 1.1, maior: 1.25 }

/** Quanto a janela aumenta. A página nunca fica com menos de 1024 x 640, para o que cabe na menor janela continuar cabendo. */
export function zoomFor(size: Preferences['textSize'], width: number, height: number): number {
  const room = Math.min(width / 1024, height / 640)
  // Arredonda para baixo: um fator um pouco maior já tiraria um pixel da página.
  return Math.max(1, Math.floor(Math.min(ZOOM[size], room) * 1000) / 1000)
}
