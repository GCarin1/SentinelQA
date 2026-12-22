const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PREFIX = 'data:image/png;base64,'

function pngSize(data: Buffer): string | null {
  if (data.length < 45 || !data.subarray(0, 8).equals(SIGNATURE) || data.toString('latin1', 12, 16) !== 'IHDR') return null
  return `${data.readUInt32BE(16)} x ${data.readUInt32BE(20)}`
}

/** Lê a imagem marcada que veio da interface. Só aceita um PNG do mesmo tamanho da captura que ele substitui. */
export function markedPng(dataUrl: string, before: Buffer): Buffer {
  const data = Buffer.from(dataUrl.startsWith(PREFIX) ? dataUrl.slice(PREFIX.length) : '', 'base64')
  const size = pngSize(data)
  if (!size) throw new Error('A imagem marcada não é um PNG válido.')
  if (size !== pngSize(before)) throw new Error('A imagem marcada precisa ter o mesmo tamanho da captura.')
  return data
}

export const pngUrl = (data: Buffer): string => PREFIX + data.toString('base64')
