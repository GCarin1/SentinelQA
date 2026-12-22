import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { evidence } from './fixtures'

const sentinel = new TestApp('return {}')
const data = join(sentinel.dir, 'dados')
let ui: TestApp['ui']
let server: Server
let origin = ''
/** O sistema testado, antes e depois da correção. */
let fixed = false
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const listed = () => ui.locator('.bug-list li:not(.folder) span').allInnerTexts()
const open = (title: string) => ui.locator('.bug-list button', { hasText: title }).click()
const statusOf = (id: number) => {
  const store = new Store(data)
  try {
    return store.bug(id).status
  } finally {
    store.close()
  }
}

beforeAll(async () => {
  server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<title>Pagamento</title><p>${fixed ? 'Pago' : 'Erro'}</p>`)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(data)
  store.addTest({ feature: 'Pagamento', name: 'Paga com cartão', viewport: null, steps: [{ action: 'abrir', url: `${origin}/pagar` }, { action: 'ver-texto', value: 'Pago' }] })
  const page = { ...evidence, request: null, consoleErrors: [], pageUrl: `${origin}/pagina-do-bug` }
  const test = { id: 1, name: 'Paga com cartão', feature: 'Pagamento', steps: [], message: 'Falhou', environment: '', example: null }
  store.addBug({ evidence: { ...page, test }, images: [] }, { title: 'Pagamento falha', description: '', severity: 'alta' }, { unseen: false })
  store.addBug({ evidence: page, images: [] }, { title: 'Botão torto', description: '', severity: 'baixa' }, { unseen: false })
  store.addBug({ evidence: page, images: [] }, { title: 'Já conferido', description: '', severity: 'baixa' }, { unseen: false })
  store.setBugStatus(3, 'validado')
  store.addBug({ evidence: { ...page, pageUrl: 'http://127.0.0.1:1/x' }, images: [] }, { title: 'Fora do ar', description: '', severity: 'baixa' }, { unseen: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await button('Bugs').click()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.close()
}, 20_000)

it('abre nos bugs não validados e filtra por status', async () => {
  await expect.poll(listed).toEqual(['Fora do ar', 'Botão torto', 'Pagamento falha'])
  const filter = ui.getByLabel('Filtrar por status')
  await filter.selectOption('')
  await expect.poll(listed).toEqual(['Fora do ar', 'Já conferido', 'Botão torto', 'Pagamento falha'])
  await filter.selectOption('validado')
  await expect.poll(listed).toEqual(['Já conferido'])
  await filter.selectOption('corrigido')
  await ui.getByText('Nenhum bug corresponde ao filtro.').waitFor()
  await button('Mostrar todos').click()
  await expect.poll(listed).toHaveLength(4)
  await filter.selectOption('pendentes')
})

it('um reteste que falha mantém o bug aberto', async () => {
  await open('Pagamento falha')
  await button('Retestar').click()
  const result = ui.getByRole('group', { name: 'Resultado do reteste' })
  await result.getByText('O teste falhou').waitFor({ timeout: 20_000 })
  expect(await result.innerText()).toContain('O bug continua aberto.')
  expect(await result.getByRole('button').allInnerTexts()).toEqual(['Fechar'])
  await result.getByRole('button', { name: 'Fechar' }).click()
  expect(statusOf(1)).toBe('aberto')
}, 30_000)

it('um reteste que passa sugere validado e só grava depois da confirmação', async () => {
  fixed = true
  await button('Retestar').click()
  // A sugestão espera por quem saiu da página.
  await button('Conhecimento').click()
  await ui.getByText('Reteste do bug 1 terminou: o teste passou.').waitFor({ timeout: 20_000 })
  await button('Bugs').click()
  await open('Pagamento falha')
  const result = ui.getByRole('group', { name: 'Resultado do reteste' })
  await result.getByText('Sugestão: marcar como validado.').waitFor()
  await sentinel.uiShot('reteste')
  expect(statusOf(1)).toBe('aberto')
  await result.getByRole('button', { name: 'Deixar como está' }).click()
  expect(statusOf(1)).toBe('aberto')
  await button('Retestar').click()
  await result.getByRole('button', { name: 'Marcar como validado' }).click({ timeout: 20_000 })
  await ui.getByText('Bug 1: validado.').waitFor()
  expect(statusOf(1)).toBe('validado')
  // O bug aberto não some da frente de quem acabou de mudar o status.
  await ui.getByRole('heading', { name: 'Pagamento falha' }).waitFor()
  await open('Botão torto')
  await expect.poll(listed).toEqual(['Fora do ar', 'Botão torto'])
}, 60_000)

it('um resultado mais novo do teste tira a sugestão antiga', async () => {
  fixed = true
  await ui.getByLabel('Filtrar por status').selectOption('')
  await open('Pagamento falha')
  await button('Retestar').click()
  const result = ui.getByRole('group', { name: 'Resultado do reteste' })
  await result.getByText('O teste passou').waitFor({ timeout: 20_000 })
  await button('Testes').click()
  fixed = false
  await button('Executar').click()
  await ui.locator('.detail-head .badge', { hasText: 'Falhou' }).waitFor({ timeout: 20_000 })
  await button('Bugs').click()
  await open('Pagamento falha')
  await ui.getByLabel('Status do bug').waitFor()
  expect(await result.count()).toBe(0)
  await ui.getByLabel('Filtrar por status').selectOption('pendentes')
}, 60_000)

it('avisa quando a página do bug não abre', async () => {
  await open('Fora do ar')
  await button('Retestar').click()
  await ui.getByText('A página do bug não abriu.', { exact: false }).waitFor()
  await button('Bugs').click()
  await open('Botão torto')
})

it('sem teste ligado, retestar abre a página do bug', async () => {
  await button('Retestar').click()
  await ui.getByText('Página do bug 2 aberta. O relato foi feito em 390 x 844.', { exact: false }).waitFor()
  await expect.poll(() => ui.getByLabel('Endereço').inputValue()).toBe(`${origin}/pagina-do-bug`)
  expect(statusOf(2)).toBe('aberto')
  await button('Bugs').click()
  await open('Botão torto')
  await ui.getByLabel('Status do bug').selectOption('corrigido')
  await ui.getByText('Bug 2: corrigido.').waitFor()
  expect(statusOf(2)).toBe('corrigido')
})
