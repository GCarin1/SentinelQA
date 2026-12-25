import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { TestApp } from './app'

vi.setConfig({ testTimeout: 60_000 })
const sentinel = new TestApp(`return { title: 'x', description: 'y', severity: 'media' }`)
let ui: TestApp['ui']
let origin = ''
const server = createServer((request, response) => {
  if (request.url!.startsWith('/api')) return void response.writeHead(500).end('{}')
  response.setHeader('content-type', 'text/html; charset=utf-8').end(`<!doctype html><title>Loja</title><h1>${request.url}</h1><script>fetch('/api/cupom?t=1')</script>`)
})
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const nav = (name: string) => ui.getByRole('group', { name: 'Testar' }).getByRole('button', { name, exact: true }).click()
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const shot = async (name: string) => void (process.env['SHOTS_DIR'] && (await ui.waitForTimeout(400), await ui.screenshot({ path: join(process.env['SHOTS_DIR'], `${name}.png`) })))

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await api('navigate', `${origin}/carrinho`)
}, 60_000)
afterAll(async () => {
  await sentinel.app.close()
  server.closeAllConnections()
  server.close()
})

it('escreve um roteiro, executa ao lado do site e relata o bug no passo', async () => {
  await nav('Testes manuais')
  await shot('manual-vazio')
  await button('Novo roteiro').click()
  await ui.getByLabel('Nome').fill('Comprar com cupom vencido')
  await ui.getByLabel('Funcionalidade').fill('Carrinho')
  await ui.getByLabel('Antes de começar').fill('Um produto no carrinho')
  await ui.getByLabel('O que fazer no passo 1').fill('Aplicar o cupom vencido')
  await ui.getByLabel('Resultado esperado do passo 1').fill('A loja recusa o cupom')
  await button('Adicionar passo').click()
  await ui.getByLabel('O que fazer no passo 2').fill('Finalizar a compra')
  await shot('manual-editor')
  await button('Salvar roteiro').click()
  await button('Executar').click()

  const panel = ui.getByRole('complementary', { name: 'Teste manual em andamento' })
  await panel.getByText('0 de 2 passos').waitFor()
  await panel.getByLabel('O que aconteceu').fill('O total ficou negativo')
  await panel.getByRole('button', { name: 'Falhou' }).click()
  await panel.getByText('1 de 2 passos').waitFor()
  await shot('manual-executando')
  await panel.getByRole('button', { name: 'Relatar bug' }).click()
  const form = ui.locator('aside.report', { hasText: 'Novo bug' })
  expect(await form.getByLabel('Título').inputValue()).toBe('Comprar com cupom vencido: passo 1')
  await form.getByRole('button', { name: 'Salvar bug' }).click()
  await panel.getByText('1 bug relatado até aqui.').waitFor()
  await panel.getByRole('button', { name: 'Próximo passo' }).click()
  await panel.getByRole('button', { name: 'Passou' }).click()
  await panel.getByText('2 de 2 passos').waitFor()
  await panel.getByRole('button', { name: 'Concluir' }).click()

  const done = ui.getByRole('region', { name: 'Trabalho concluído' })
  await done.getByText('Falhou: O total ficou negativo').waitFor()
  await done.getByRole('button', { name: /^Bug 1:/ }).waitFor()
  await shot('manual-feito')
  expect((await api<any[]>('listBugs'))[0].description).toContain('Resultado atual: O total ficou negativo')
})

it('a sessão exploratória junta notas, telas, páginas e chamadas no resumo', async () => {
  await nav('Testes manuais')
  await button('Nova sessão exploratória').click()
  await ui.getByLabel('Objetivo').fill('Explorar cupons')
  await button('Começar').click()
  const panel = ui.getByRole('complementary', { name: 'Sessão exploratória em andamento' })
  await panel.getByRole('textbox', { name: 'Nota' }).fill('O campo aceita letras')
  await panel.getByRole('textbox', { name: 'Nota' }).press('Enter')
  await panel.getByText('O campo aceita letras').waitFor()
  await api('navigate', `${origin}/pagamento?pedido=1`)
  await panel.getByRole('button', { name: 'Problema' }).click()
  await panel.getByRole('textbox', { name: 'Nota' }).fill('Sem aviso de erro')
  await panel.getByRole('button', { name: 'Guardar tela' }).click()
  await panel.getByRole('img', { name: 'Sem aviso de erro' }).waitFor()
  await shot('sessao')
  await panel.getByRole('button', { name: 'Concluir' }).click()
  await panel.getByLabel('Conclusão').fill('Falta validar o pagamento')
  await panel.getByRole('button', { name: 'Salvar e concluir' }).click()
  const done = ui.getByRole('region', { name: 'Trabalho concluído' })
  await done.getByText('Falta validar o pagamento').waitFor()
  await done.getByText(`GET ${origin}/api/cupom -> 500`).waitFor()
  await done.getByText(`${origin}/pagamento`, { exact: true }).waitFor()
  await shot('sessao-feita')
  await done.getByRole('button', { name: 'Exportar' }).click()
  await vi.waitFor(() => expect(existsSync(sentinel.exports) && readdirSync(sentinel.exports).some((name) => name.startsWith('sessao-'))).toBe(true))
  const folder = join(sentinel.exports, readdirSync(sentinel.exports).find((name) => name.startsWith('sessao-'))!)
  expect(readdirSync(folder).filter((name) => name.endsWith('.png'))).toHaveLength(1)
  expect(readFileSync(join(folder, 'resumo.md'), 'utf8')).toContain('## Problemas')
  expect(sentinel.errors).toEqual([])
})
