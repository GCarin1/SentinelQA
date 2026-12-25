/** Arquivo que um passo envia. Ele é gerado na hora: o teste não carrega nenhum arquivo da pessoa. */
export interface TestFile {
  name: string
  /** Tamanho em KB, completado com espaços no fim. Zero deixa só o conteúdo. */
  size: number
  /** Texto do arquivo. Sem ele, o conteúdo é o menor que serve para o tipo. */
  content?: string
}

/** O Playwright não aceita um arquivo gerado maior que 50 MB. */
export const MAX_FILE_KB = 50_000

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaGgAAAMEAYFL09IQAAAAAElFTkSuQmCC'
const JPG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AAA//2Q=='
const GIF = 'R0lGODlhAQABAIAAAICAgAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw=='
const PDF = 'JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+IGVuZG9iagoyIDAgb2JqPDwvVHlwZS9QYWdlcy9LaWRzWzMgMCBSXS9Db3VudCAxPj4gZW5kb2JqCjMgMCBvYmo8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCAyMDAgMjAwXT4+IGVuZG9iagp4cmVmCjAgNAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1MyAwMDAwMCBuIAowMDAwMDAwMTAzIDAwMDAwIG4gCnRyYWlsZXI8PC9TaXplIDQvUm9vdCAxIDAgUj4+CnN0YXJ0eHJlZgoxNjcKJSVFT0YK'
const START: Record<string, string> = { png: PNG, jpg: JPG, jpeg: JPG, gif: GIF, pdf: PDF }

const kindOf = (name: string): string => /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''

/** Tipos cujo conteúdo é gerado e abre de verdade. Os outros são texto. */
export const isGenerated = (name: string): boolean => kindOf(name) in START

/** Conteúdo antes de completar o tamanho. */
export const fileStart = ({ name, content }: TestFile): { base64: string } | { text: string } =>
  isGenerated(name) ? { base64: START[kindOf(name)]! } : { text: content || 'Arquivo de teste' }

/** O nome vira um arquivo no computador de quem executa, então não pode ter caminho. */
export const isFileName = (name: string): boolean => /^[^\\/:*?"<>|\u0000-\u001f]{1,150}$/.test(name) && !/^\.+$/.test(name.trim()) && name.trim() !== ''
