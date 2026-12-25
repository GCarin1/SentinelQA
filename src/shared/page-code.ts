// Conferências de texto do código exportado. Leem a tela como o aplicativo lê: só o que aparece, sem diferenciar maiúsculas.

import { measureTime } from './page-time'

/** Arquivo das conferências, ao lado dos testes exportados um a um. */
export const PAGE_FILE = 'pagina.ts'
export const PAGE_IMPORT = `'./${PAGE_FILE.replace('.ts', '')}'`

/** Sem as importações, para também fazer parte da base comum do projeto. */
export const PAGE_CHECKS = `const arrumar = (texto: string): string => texto.replace(/\\s+/g, ' ').trim().toLowerCase()

/** O texto que aparece no elemento. Em um campo, o que está escrito nele; em uma lista, a opção escolhida. */
const lerTexto = (elemento: Locator): Promise<string> =>
  elemento.evaluate((el: HTMLElement) => {
    if (el instanceof HTMLSelectElement) return el.selectedOptions[0]?.text ?? ''
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value
    // O innerText não entra em componentes web, então o texto deles é lido parte por parte.
    const temComponente = (no: Element): boolean => no.localName === 'slot' || no.shadowRoot !== null || [...no.children].some(temComponente)
    const ler = (no: Element): string => {
      if (/^(script|style|noscript|template)$/.test(no.localName)) return ''
      const estilo = getComputedStyle(no)
      if (!estilo.display || estilo.display === 'none') return ''
      let texto = (no as HTMLElement).innerText ?? ''
      if (temComponente(no)) {
        const filhos = no instanceof HTMLSlotElement ? no.assignedNodes({ flatten: true }) : [...(no.shadowRoot ?? no).childNodes]
        texto = filhos.map((filho) => (filho instanceof Element ? ler(filho) : filho instanceof Text && estilo.visibility === 'visible' ? filho.data : '')).join('')
      }
      return /^(inline|contents)/.test(estilo.display) ? texto : \`\\n\${texto}\\n\`
    }
    return temComponente(el) ? ler(el) : el.innerText
  })

/** Null quando a página está trocando e ainda não dá para ler. */
const mostra = (elemento: Locator, texto: string): Promise<boolean | null> =>
  lerTexto(elemento).then(
    (lido) => arrumar(lido).includes(arrumar(texto)),
    () => null,
  )

export async function verTexto(page: Page, texto: string): Promise<void> {
  await expect.poll(() => mostra(page.locator('body'), texto), \`O texto "\${texto}" aparece na página\`).toBe(true)
}

export async function naoVerTexto(page: Page, texto: string): Promise<void> {
  // A ausência só vale depois que a página terminou de carregar.
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
  await expect.poll(() => mostra(page.locator('body'), texto), \`O texto "\${texto}" não aparece na página\`).toBe(false)
}

export async function verValor(elemento: Locator, valor: string): Promise<void> {
  await expect.poll(() => mostra(elemento, valor), \`O elemento mostra "\${valor}"\`).toBe(true)
}

const TIPOS: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', csv: 'text/csv', txt: 'text/plain', json: 'application/json', xml: 'application/xml' }

export interface Arquivo {
  /** Tamanho em KB, completado com espaços no fim. */
  kb?: number
  texto?: string
  base64?: string
}

/** Envia um arquivo gerado na hora. O elemento é o campo de arquivo, ou o botão e o rótulo que o abrem. */
export async function enviarArquivo(elemento: Locator, nome: string, { kb = 0, texto = '', base64 = '' }: Arquivo): Promise<void> {
  const inicio = base64 ? Buffer.from(base64, 'base64') : Buffer.from(texto)
  const campo = await elemento.evaluateHandle((el: HTMLElement) => {
    const rotulo = el.closest('label')
    if (rotulo?.control) return rotulo.control
    for (let no: Element | null = el; no; no = no.parentElement) {
      if (no.matches('input[type=file]')) return no as HTMLElement
      const campos = no.querySelectorAll<HTMLElement>('input[type=file]')
      if (campos.length) return campos.length === 1 ? campos[0]! : null
    }
    return null
  })
  const achado = campo.asElement()
  if (!achado) throw new Error('Não há um campo de arquivo ligado a este elemento.')
  await achado.setInputFiles({
    name: nome,
    mimeType: TIPOS[nome.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream',
    buffer: Buffer.concat([inicio, Buffer.alloc(Math.max(0, kb * 1024 - inicio.length), ' ')]),
  })
}

export type Medida = 'conteudo' | 'carregamento' | 'servidor'

/** Falha quando a última página aberta passou do limite, em segundos. */
export async function verTempo(page: Page, medida: Medida, limite: number): Promise<void> {
  await page.waitForLoadState('networkidle')
  const tempo = await page.evaluate<number | null>(\`${measureTime('${JSON.stringify(medida)}')}\`)
  if (tempo === null || tempo < 0) throw new Error('O navegador não mediu o tempo da página.')
  expect(tempo, 'tempo da página em milissegundos').toBeLessThanOrEqual(limite * 1000)
}

const guardados = new WeakMap<Page, Map<string, string>>()
/** Guarda um valor de uma resposta para os passos seguintes do mesmo teste. */
export function guardar(page: Page, nome: string, valor: unknown): void {
  if (valor === undefined || valor === null || valor === '') throw new Error(\`A resposta não trouxe o valor de \${nome}.\`)
  guardados.set(page, (guardados.get(page) ?? new Map()).set(nome, typeof valor === 'object' ? JSON.stringify(valor) : String(valor)))
}

export function guardado(page: Page, nome: string): string {
  const valor = guardados.get(page)?.get(nome)
  if (valor === undefined) throw new Error(\`Nenhum passo anterior guardou \${nome}.\`)
  return valor
}
`

export const PAGE_CODE = `// Gerado pelo SentinelQA a cada exportação. O que for mudado aqui é substituído.
import { expect, type Locator, type Page } from '@playwright/test'

${PAGE_CHECKS}`

const NAMES = { verTexto: 'await verTexto(', naoVerTexto: 'await naoVerTexto(', verValor: 'await verValor(', enviarArquivo: 'await enviarArquivo(', verTempo: 'await verTempo(', guardar: ' guardar(page, ', guardado: 'guardado(page, ' }
/** Importação do que o código usa, ou nada. */
export function pageImport(code: string): string[] {
  const used = Object.entries(NAMES).flatMap(([name, call]) => (code.includes(call) ? [name] : []))
  return used.length ? [`import { ${used.join(', ')} } from ${PAGE_IMPORT}`] : []
}
