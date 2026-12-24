import { stripTypeScriptTypes } from 'node:module'
import { chromium, expect as playwright, type Browser, type Page } from '@playwright/test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { HAS_TEXT, LOCATE, SELECT_OPTION, TARGET_HAS } from '../src/main/driver-scripts'
import { PAGE_CODE } from '../src/shared/page-code'
import { COMMON } from '../src/shared/project-code'
import { toPlaywright, type Step } from '../src/shared/steps'
import { launchOptions } from './chrome'

let browser: Browser
let page: Page
beforeAll(async () => {
  browser = await chromium.launch(launchOptions)
  page = await browser.newPage()
  page.setDefaultTimeout(1000)
})
afterAll(() => browser?.close())

const HTML = `<h1>Pedidos</h1><p style="text-transform:uppercase">pedido enviado</p><table><tr><td>Total</td><td>R$ 10,00</td></tr></table>
<div style="display:none">Erro ao salvar</div><script>var x = 'Cupom inválido'</script>
<ul><li id="item">Camiseta <b>azul</b></li></ul><input id="nome" value="Ana Souza"><button id="ok" value="v1">Salvar</button>
<select id="tam"><option value="">Escolha</option><option value="p">Pequeno</option><option value="g" selected>Grande</option></select>
<select id="vazia"><option value="x">Um</option><option value=""></option></select>
<x-aviso><span>Joana</span></x-aviso>
<script>document.querySelector('x-aviso').attachShadow({ mode: 'open' }).innerHTML = '<style>p { color: red }</style><p>Bem-vinda, <slot></slot></p><p hidden>Segredo</p>'</script>`
const target = (selector: string) => ({ label: 'Alvo', selectors: [selector] })

/** O que o motor do aplicativo responde a cada passo. */
async function inApp(step: Step): Promise<boolean> {
  if (step.action === 'ver-texto') return page.evaluate<boolean>(HAS_TEXT(step.value))
  if (step.action === 'nao-ver-texto') return !(await page.evaluate<boolean>(HAS_TEXT(step.value)))
  if (step.action !== 'ver-valor' && step.action !== 'selecionar') throw new Error('Passo fora desta prova.')
  await page.evaluate(LOCATE(step.target.selectors))
  if (step.action === 'ver-valor') return page.evaluate<boolean>(TARGET_HAS(step.value))
  return (await page.evaluate(SELECT_OPTION(step.value))) === 'pronto'
}
const quick = playwright.configure({ timeout: 700 })
const plain = (code: string) => stripTypeScriptTypes(code).replace(/^import.*$/gm, '').replace(/^export /gm, '')
async function inCode(step: Step): Promise<boolean> {
  const body = /=> \{\n([\s\S]*)\n\}\)/.exec(toPlaywright({ feature: 'F', name: 'C', viewport: null, steps: [step] }))![1]!
  return new Function('page', 'expect', `${plain(PAGE_CODE)}\nreturn (async () => {${body}})()`)(page, quick).then(
    () => true,
    () => false,
  )
}

const CASES: [string, Step, boolean][] = [
  ['texto igual', { action: 'ver-texto', value: 'Pedidos' }, true],
  ['maiúsculas diferentes', { action: 'ver-texto', value: 'PEDIDOS' }, true],
  ['texto que o CSS põe em maiúsculas', { action: 'ver-texto', value: 'Pedido enviado' }, true],
  ['texto de duas células', { action: 'ver-texto', value: 'Total R$ 10,00' }, true],
  ['texto escondido', { action: 'ver-texto', value: 'Erro ao salvar' }, false],
  ['ausência de texto escondido', { action: 'nao-ver-texto', value: 'Erro ao salvar' }, true],
  ['ausência de texto que só está em um script', { action: 'nao-ver-texto', value: 'Cupom inválido' }, true],
  ['ausência de texto que aparece', { action: 'nao-ver-texto', value: 'pedidos' }, false],
  ['texto dentro de um componente web', { action: 'ver-texto', value: 'Bem-vinda, Joana' }, true],
  ['texto escondido no componente', { action: 'ver-texto', value: 'Segredo' }, false],
  ['item de lista', { action: 'ver-valor', target: target('#item'), value: 'camiseta azul' }, true],
  ['valor de um campo', { action: 'ver-valor', target: target('#nome'), value: 'ana' }, true],
  ['texto de um botão que tem value', { action: 'ver-valor', target: target('#ok'), value: 'Salvar' }, true],
  ['opção escolhida, pelo texto', { action: 'ver-valor', target: target('#tam'), value: 'Grande' }, true],
  ['outra opção', { action: 'ver-valor', target: target('#tam'), value: 'Pequeno' }, false],
  ['selecionar pelo texto', { action: 'selecionar', target: target('#tam'), value: 'Pequeno' }, true],
  ['selecionar pelo valor', { action: 'selecionar', target: target('#tam'), value: 'p' }, true],
  ['selecionar a opção vazia', { action: 'selecionar', target: target('#vazia'), value: '' }, true],
  ['selecionar uma opção que não existe', { action: 'selecionar', target: target('#tam'), value: 'Médio' }, false],
]

describe('o código exportado confere o mesmo que o aplicativo', () => {
  it.each(CASES)('%s', async (_name, step, expected) => {
    await page.setContent(HTML)
    expect(await inApp(step)).toBe(expected)
    await page.setContent(HTML)
    expect(await inCode(step)).toBe(expected)
  })

  it('o projeto em pasta usa as mesmas conferências', () => {
    const checks = PAGE_CODE.slice(PAGE_CODE.indexOf('const arrumar'))
    expect(COMMON['core/pagina.ts']).toContain(checks)
    expect(COMMON['pages/navegador.ts']).not.toContain('toContainText')
  })
})
