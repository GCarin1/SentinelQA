import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { wcagTags, type RawIssue, type WcagLevel } from '../shared/accessibility'

/** O verificador tem 1,5 MB, então só é lido quando alguém pede. */
const fromHere = createRequire(__filename)
let loaded: { source: string; locale: string } | null = null
export const axe = () => (loaded ??= { source: readFileSync(fromHere.resolve('axe-core/axe.min.js'), 'utf8'), locale: readFileSync(fromHere.resolve('axe-core/locales/pt_BR.json'), 'utf8') })

/** Só o que o resultado usa sai da página. */
export type { RawIssue }

/**
 * Verifica a página, ou só o elemento encontrado por último, e devolve os problemas.
 * Um axe que a página já tenha continua no lugar. Como na verificação avulsa, não entra em iframes.
 */
export function AUDIT(level: WcagLevel, element: boolean): string {
  const { source, locale } = axe()
  return `(async () => {
  const had = Object.getOwnPropertyDescriptor(window, 'axe')
  const module = { exports: {} }
  const define = undefined
  ${source}
  ;
  if (had) Object.defineProperty(window, 'axe', had)
  else delete window.axe
  const axe = module.exports
  axe.configure({ locale: ${locale} })
  const { violations } = await axe.run(${element ? 'window.__sentinelTarget' : 'document'}, { iframes: false, resultTypes: ['violations'], runOnly: { type: 'tag', values: ${JSON.stringify(wcagTags(level))} } })
  return violations.map(({ id, impact, help, description, tags, nodes }) => ({ id, impact, help, description, tags, nodes: nodes.map(({ target, html, failureSummary }) => ({ target, html: html.slice(0, 1000), failureSummary })) }))
})()`
}
