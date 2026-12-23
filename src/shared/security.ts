import { expandSteps, type Method } from './methods'
import { reaches, PROBLEM_LEVELS, type Accepted, type Found, type ProblemLevel } from './problems'
import type { SecurityFinding } from './security-rules'
import RULES from './security-rules.ts?raw'
import type { Step } from './steps'

/** O que o passo de segurança exige. */
export interface SecurityCheck {
  /** Gravidade a partir da qual o passo falha. */
  impact: ProblemLevel
  accepted?: Accepted[]
}

/** Resultado da análise de uma página. */
export interface SecurityReport {
  /** Servidor e caminho, sem nenhum valor que o endereço traga. */
  url: string
  /** Dia da base de bibliotecas. */
  base: string
  findings: SecurityFinding[]
}

export const toProblems = (findings: SecurityFinding[]): Found[] => findings.map((finding) => ({ kind: 'seguranca', ...finding }))

/** O endereço de uma página pode trazer dados: só o caminho interessa. */
export const plainUrl = (url: string): string => url.replace(/[?#].*$/s, '')

export const usesSecurity = (steps: Step[], methods: Method[]): boolean =>
  expandSteps(
    steps.filter((step) => step.action !== 'usar' || methods.some(({ name }) => name === step.method)),
    methods,
  ).steps.some(({ action }) => action === 'ver-seguranca')

export function securityOptions({ impact, accepted = [] }: SecurityCheck): string {
  const known = accepted
    // As bibliotecas são conferidas só pelo aplicativo.
    .filter(({ rule }) => !rule.startsWith('biblioteca-'))
    .map(({ rule, elements, reason, until }) => ({ regra: rule, lugares: elements, motivo: reason, ...(until ? { ate: until } : {}) }))
  return `{ ${[
    `gravidades: ${JSON.stringify(PROBLEM_LEVELS.filter((item) => reaches(item, impact)))}`,
    ...(known.length ? [`aceitos: ${JSON.stringify(known)}`] : []),
  ].join(', ')} }`
}

/** Arquivo da verificação de segurança no código exportado. */
export const SECURITY_FILE = 'seguranca.ts'
export const SECURITY_IMPORT = `from './${SECURITY_FILE.replace('.ts', '')}'`

/** Marca de um arquivo avulso, que a próxima exportação pode trocar. */
export const GENERATED = '// Gerado pelo SentinelQA a cada exportação. O que for mudado aqui é substituído.\n'

export const SECURITY_CODE = `import { expect, type Page } from '@playwright/test'

${RULES.trim()}

// ---- Uso nos testes ----

export interface Seguranca {
  gravidades: SecurityLevel[]
  /** Problemas conhecidos. Em um lugar novo, ou depois da validade, voltam a falhar. */
  aceitos?: { regra: string; lugares: string[]; motivo: string; ate?: string }[]
}

const vigiadas = new WeakMap<Page, { resposta: PageResponse; pronta: Promise<unknown> }[]>()

/** Guarda o que a página recebe. Chame antes de abrir a primeira página. */
export function vigiarSeguranca(page: Page): void {
  const lista: { resposta: PageResponse; pronta: Promise<unknown> }[] = []
  vigiadas.set(page, lista)
  page.on('response', (chegou) => {
    const pedido = chegou.request()
    const type = pedido.resourceType()
    if (!/^(document|xhr|fetch|script|stylesheet)$/.test(type)) return
    const resposta: PageResponse = { url: chegou.url(), method: pedido.method(), type, status: chegou.status(), headers: chegou.headers(), body: null }
    const comTexto = /^(document|xhr|fetch)$/.test(type) || chegou.status() >= 400
    const ler = async () => {
      // Uma resposta simulada pelo teste não vem de servidor nenhum, e não diz nada sobre o site.
      if (/^(xhr|fetch)$/.test(type) && !(await chegou.serverAddr())) return void lista.splice(lista.indexOf(item), 1)
      if (comTexto) resposta.body = (await chegou.text()).slice(0, ${64 * 1024})
    }
    const item = { resposta, pronta: Promise.resolve() as Promise<unknown> }
    lista.push(item)
    item.pronta = ler().catch(() => {})
  })
}

/** Só lê o que a página já recebeu. Encontra parte dos problemas, e as bibliotecas são conferidas pelo SentinelQA. */
export async function verSeguranca(page: Page, { gravidades, aceitos = [] }: Seguranca): Promise<void> {
  const lista = vigiadas.get(page)
  if (!lista) throw new Error('Chame vigiarSeguranca(page) no começo do teste.')
  await page.waitForLoadState('load')
  // Uma página que nunca para de pedir dados não segura o teste.
  const limite = (espera: Promise<unknown>) => Promise.race([espera, new Promise((resolve) => setTimeout(resolve, 5000))])
  await limite(page.waitForLoadState('networkidle').catch(() => {}))
  await limite(Promise.all(lista.map(({ pronta }) => pronta)))
  const { loaded, ...estado } = await page.evaluate<PageState & { loaded: string }>(READ_PAGE)
  const respostas = lista.map(({ resposta }) => resposta)
  const primeira = pageResponse(respostas, loaded)
  const cookies = await page.context().cookies(siteUrls(page.url(), respostas))
  const achados = findSecurity({ ...estado, responses: primeira ? respostas.slice(respostas.indexOf(primeira)) : [], cookies }, loaded)
  const agora = new Date()
  const hoje = [agora.getFullYear(), agora.getMonth() + 1, agora.getDate()].map((parte) => String(parte).padStart(2, '0')).join('-')
  const problemas = achados
    .filter(({ level }) => gravidades.includes(level))
    .flatMap(({ rule, title, elements }) =>
      elements
        .filter(({ place }) => !aceitos.some(({ regra, lugares, ate }) => regra === rule && lugares.includes(place) && (!ate || ate >= hoje)))
        .map(({ evidence }) => \`\${title}: \${evidence}\`),
    )
  expect(problemas, 'Problemas de segurança').toEqual([])
}
`
