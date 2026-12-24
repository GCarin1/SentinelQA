// Conferências de texto do código exportado. Leem a tela como o aplicativo lê: só o que aparece, sem diferenciar maiúsculas.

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
`

export const PAGE_CODE = `// Gerado pelo SentinelQA a cada exportação. O que for mudado aqui é substituído.
import { expect, type Locator, type Page } from '@playwright/test'

${PAGE_CHECKS}`

const NAMES = ['verTexto', 'naoVerTexto', 'verValor'] as const
/** Importação do que o código usa, ou nada. */
export function pageImport(code: string): string[] {
  const used = NAMES.filter((name) => code.includes(`await ${name}(`))
  return used.length ? [`import { ${used.join(', ')} } from ${PAGE_IMPORT}`] : []
}
