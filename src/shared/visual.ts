/** Imagem decodificada, com quatro bytes por ponto. */
export interface Bitmap {
  width: number
  height: number
  data: Uint8Array
}

/** Diferença de cor por canal que ainda conta como igual: suavização de letras varia um pouco entre execuções. */
const NOISE = 24

/** Fração de pontos que mudaram e uma imagem que os destaca sobre a tela atual clareada. */
export function compareImages(before: Bitmap, after: Bitmap): { ratio: number; diff: Uint8Array } {
  if (before.width !== after.width || before.height !== after.height) throw new Error('As imagens têm tamanhos diferentes.')
  const diff = new Uint8Array(after.data.length)
  let changed = 0
  for (let at = 0; at < after.data.length; at += 4) {
    const differs = [0, 1, 2].some((channel) => Math.abs(before.data[at + channel]! - after.data[at + channel]!) > NOISE)
    if (differs) changed++
    // A ordem é azul, verde e vermelho.
    diff.set(differs ? [60, 60, 200, 255] : [0, 1, 2].map((channel) => 190 + after.data[at + channel]! * 0.25).concat(255), at)
  }
  const total = after.width * after.height
  return { ratio: total ? changed / total : 0, diff }
}

export const percentText = (ratio: number): string => `${(ratio * 100).toLocaleString('pt-BR', { maximumFractionDigits: ratio < 0.01 ? 2 : 1 })}%`
export const DEFAULT_TOLERANCE = 0.5

/** Imagens de uma verificação visual que falhou. */
export interface ScreenChange {
  /** Identifica a imagem no disco. */
  key: string
  /** Nome da tela, navegador e tamanho. */
  label: string
  approved: string | null
  current: string
  difference: string | null
}
