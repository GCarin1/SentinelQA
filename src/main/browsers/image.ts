import { compareImages, type Bitmap } from '../../shared/visual'
import { nativeImage, type NativeImage } from 'electron'
import type { Draft, Rect } from '../../shared/types'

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

export function cropTo(shot: NativeImage, box: Rect, viewportWidth: number): NativeImage | null {
  const size = shot.getSize()
  const ratio = size.width / viewportWidth
  const x = Math.max(0, Math.floor(box.x * ratio))
  const y = Math.max(0, Math.floor(box.y * ratio))
  const width = Math.min(size.width, Math.ceil((box.x + box.width) * ratio)) - x
  const height = Math.min(size.height, Math.ceil((box.y + box.height) * ratio)) - y
  return width > 0 && height > 0 ? shot.crop({ x, y, width, height }) : null
}

export const image = (name: string, label: string, picture: NativeImage): Draft['images'][number] => ({ name, label, dataUrl: picture.toDataURL() })

/** A página com o elemento contornado e, quando ele está na tela, a imagem só dele. */
export function elementImages(shot: NativeImage, box: Rect, viewportWidth: number): Draft['images'] {
  const crop = cropTo(shot, box, viewportWidth)
  return [image('pagina.png', 'Página com o elemento marcado', outline(shot, box, viewportWidth)), ...(crop ? [image('elemento.png', 'Elemento', crop)] : [])]
}

/** Miniatura para a lista. Com um elemento relatado, mostra a parte da página em volta dele. */
export function thumbnail(data: Buffer, box: Rect | null, viewportWidth: number): string {
  const shot = nativeImage.createFromBuffer(data)
  const { width, height } = shot.getSize()
  const ratio = 88 / 54
  const scale = width / viewportWidth
  const wanted = box ? Math.max(box.width * 1.5, box.height * 1.5 * ratio, 380) * scale : width
  const wide = Math.round(Math.min(wanted, width, height * ratio))
  const tall = Math.round(wide / ratio)
  const clamp = (value: number, max: number) => Math.round(Math.min(Math.max(value, 0), max))
  const x = box ? clamp((box.x + box.width / 2) * scale - wide / 2, width - wide) : 0
  const y = box ? clamp((box.y + box.height / 2) * scale - tall / 2, height - tall) : 0
  return `data:image/jpeg;base64,${shot.crop({ x, y, width: Math.max(wide, 1), height: Math.max(tall, 1) }).resize({ width: 176 }).toJPEG(82).toString('base64')}`
}
