import { compareImages, type Bitmap } from '../../shared/visual'
import { nativeImage, type NativeImage } from 'electron'
import type { Rect } from '../../shared/types'

const COLOR = { r: 214, g: 69, b: 65 }

/** Contorna uma área na captura para mostrar qual elemento foi relatado. */
export function outline(image: NativeImage, area: Rect, viewportWidth: number): NativeImage {
  const { width, height } = image.getSize()
  const ratio = width / viewportWidth
  const line = Math.max(2, Math.round(2 * ratio))
  const pixels = image.toBitmap()
  const left = Math.round(area.x * ratio) - line
  const top = Math.round(area.y * ratio) - line
  const right = Math.round((area.x + area.width) * ratio) + line
  const bottom = Math.round((area.y + area.height) * ratio) + line
  for (let y = Math.max(0, top); y < Math.min(height, bottom); y++) {
    for (let x = Math.max(0, left); x < Math.min(width, right); x++) {
      const inside = x >= left + line && x < right - line && y >= top + line && y < bottom - line
      if (inside) continue
      const at = (y * width + x) * 4 // toBitmap entrega BGRA
      pixels[at] = COLOR.b
      pixels[at + 1] = COLOR.g
      pixels[at + 2] = COLOR.r
      pixels[at + 3] = 255
    }
  }
  return nativeImage.createFromBitmap(pixels, { width, height })
}

/** Compara duas capturas em PNG. Null quando os tamanhos são diferentes. */
export function compareShots(before: Buffer, after: Buffer): { ratio: number; difference: Buffer } | null {
  const read = (data: Buffer): Bitmap => {
    const picture = nativeImage.createFromBuffer(data)
    return { ...picture.getSize(), data: picture.toBitmap() }
  }
  const old = read(before)
  const now = read(after)
  if (old.width !== now.width || old.height !== now.height) return null
  const { ratio, diff } = compareImages(old, now)
  return { ratio, difference: nativeImage.createFromBitmap(Buffer.from(diff), { width: now.width, height: now.height }).toPNG() }
}
