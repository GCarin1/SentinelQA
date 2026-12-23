import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { FakeAndroid, HEIGHT, WIDTH } from './fake-android'

/** Responde pelo pedido e pelo que já está no histórico. */
const MODEL = String.raw`
const past = prompt.split('<historico>')[1].split('</historico>')[0]
const did = (text) => past.includes(text)
const ref = (name) => Number((prompt.match(new RegExp('\\[(\\d+)\\] [^"\\n]*"' + name)) || [])[1])
const say = (mensagem, acoes, more) => ({ mensagem, acoes, bugs: [], teste: null, concluido: false, ...more })
const open = { acao: 'abrir-app' }
if (prompt.includes('rode a lista')) {
  if (!did('Feito: abro')) return say('Abro a loja.', [open])
  if (!isFinite(ref('Item 9'))) return say('Procuro o item.', [{ acao: 'rolar', sentido: 'baixo' }])
  return say('Achei.', [{ acao: 'ver-texto', valor: 'Item 9' }], { teste: { funcionalidade: 'Lista', cenario: 'Mostra o item 9' }, concluido: true })
}
if (prompt.includes('entre com a minha conta')) {
  if (!did('A pessoa terminou')) return say('Preciso de você.', [], { aguardar: 'Entre com a sua conta.' })
  return say('Obrigado.', [], { concluido: true })
}
if (prompt.includes('abra o banco')) {
  if (!did('Falhou')) return say('Abro o banco.', [{ acao: 'abrir-app', valor: 'exemplo.banco' }])
  return say('Não posso.', [], { concluido: true })
}
if (!did('Feito: abro')) return say('Abro a loja.', [open])
if (!did('toco em "Ver carrinho"')) return say('Vou ao carrinho.', [{ acao: 'tocar', ref: ref('Ver carrinho') }])
return say('Aplico o cupom.', [
  { acao: 'preencher', ref: ref('Cupom'), valor: 'QA10' },
  { acao: 'tocar', ref: ref('Aplicar cupom') },
  { acao: 'ver-texto', valor: 'Cupom QA10 aplicado' },
], { bugs: [{ titulo: 'O desconto não aparece', descricao: 'O total continua igual.', severidade: 'media' }], teste: { funcionalidade: 'Compra', cenario: 'Aplica o cupom' }, concluido: true })`

const phone = new FakeAndroid()
const sentinel = new TestApp(MODEL)
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 15_000, interval: 100 })
const log = () => ui.getByRole('log').innerText()
const tap = async (x: number, y: number) => {
  const box = (await ui.locator('.device').boundingBox())!
  await ui.locator('.device').click({ position: { x: (x / WIDTH) * box.width, y: (y / HEIGHT) * box.height } })
}
const start = async (goal: string, clear = false) => {
  await button('Agente').click()
  if (await button('Novo agente').count()) await button('Novo agente').click()
  await ui.getByRole('group', { name: 'O que testar' }).getByRole('button', { name: 'Aplicativo' }).click()
  await ui.getByLabel('Pedido ao agente').fill(goal)
  await ui.getByRole('combobox', { name: 'Aplicativo' }).selectOption('exemplo.loja')
  if (clear) await ui.getByLabel(/^Limpar os dados do aplicativo/).check()
  await button('Iniciar agente').click()
  await ui.getByRole('log').waitFor()
}
const ended = () => ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 25_000 })

beforeAll(async () => {
  phone.full = true
  await phone.start()
  phone.plug()
  process.env['SENTINELQA_ADB'] = phone.adb
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  delete process.env['SENTINELQA_ADB']
  await sentinel.app?.close()
  phone.stop()
}, 20_000)

it('quem começa a escutar tarde ainda recebe o estado do celular', async () => {
  const tool = await ui.evaluate(() => new Promise((done) => {
    ;(window as any).sentinel.on('android', (state: { tool: string }) => done(state.tool))
    setTimeout(() => done('não chegou'), 1000)
  }))
  expect(tool).toBe('pronta')
})

it('o agente usa o aplicativo, cria o bug do defeito e salva o teste', async () => {
  await button('Agente').click()
  await ui.getByRole('group', { name: 'O que testar' }).getByRole('button', { name: 'Aplicativo' }).click()
  await ui.locator('.device img').waitFor()
  await sentinel.uiShot('android-agente-novo')
  await start('confira o cupom no carrinho')
  await ui.getByText('O agente está usando este aparelho.').waitFor()
  const refused = await ui.evaluate(() => (window as any).sentinel.androidInput({ type: 'tecla', key: 'voltar' }).then(() => 'aceitou', (error: Error) => error.message))
  expect(refused).toContain('Um agente está usando o celular.')
  await ended()
  const text = await log()
  expect(text).toMatch(/Bug \d+ criado: O desconto não aparece/)
  expect(text).toContain('Deixou 1 teste, 1 bug e 0 dúvidas.')
  const bugs = await ui.evaluate(() => (window as any).sentinel.listBugs())
  expect(bugs).toHaveLength(1)
  expect(bugs[0]).toMatchObject({
    unseen: true, severity: 'media', origin: { name: expect.stringContaining('exemplo.loja') }, images: [{ name: 'tela.png' }],
    evidence: { viewport: { width: WIDTH, height: HEIGHT }, app: { package: 'exemplo.loja', version: '3.4.1', activity: 'exemplo.loja.CarrinhoActivity', device: 'Nimbo X2, Android 15', crash: null, notice: null } },
  })
  expect(bugs[0].evidence.app.steps).toEqual(['Dado que abro o aplicativo "exemplo.loja"', 'Quando toco em "Ver carrinho"'])
  expect(await ui.locator('.agent-list').innerText()).toContain('Concluído, Nimbo X2, Android 15, exemplo.loja')
  expect(phone.cleared).toBe(0)
  await sentinel.uiShot('android-agente')
  const asked = readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8')
  expect(asked).toContain('[1] botão "Ver carrinho"')
  expect(asked).not.toContain('Atalhos')
})

it('o teste salvo roda sem IA', async () => {
  const asked = readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8').length
  await button('Abrir o teste salvo').click()
  expect(await ui.locator('.steps').innerText()).toContain('Dado que abro o aplicativo "exemplo.loja"')
  await ui.locator('.detail-head').getByRole('button', { name: 'Executar', exact: true }).click()
  await ui.locator('.detail-head').getByText('Passou', { exact: true }).waitFor({ timeout: 25_000 })
  expect(readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8').length).toBe(asked)
})

it('depura o teste salvo com o celular ao lado, um passo por vez', async () => {
  await ui.locator('.detail-head').getByRole('button', { name: 'Depurar', exact: true }).click()
  const panel = ui.getByRole('complementary', { name: 'Depuração' })
  const status = () => panel.getByRole('status').first().innerText()
  await expect.poll(status, { timeout: 20_000 }).toMatch(/Parado antes do passo 1/)
  await panel.locator('.stage img').waitFor()
  await panel.getByRole('button', { name: 'Avançar' }).click()
  await expect.poll(status, { timeout: 20_000 }).toMatch(/Parado antes do passo 2/)
  await sentinel.uiShot('depurar-aplicativo')
  await panel.getByRole('button', { name: 'Ir até o fim' }).click()
  await expect.poll(status, { timeout: 30_000 }).toMatch(/Todos os passos rodaram/)
  await panel.getByRole('button', { name: 'Encerrar' }).click()
  await panel.waitFor({ state: 'detached' })
  await button('Voltar aos testes').click()
}, 60_000)

it('o que ele achou rolando entra no teste com a rolagem, e a limpeza é só a pedida', async () => {
  await start('rode a lista', true)
  await ended()
  expect(phone.cleared).toBe(1)
  await button('Abrir o teste salvo').click()
  expect(await ui.locator('.steps').innerText()).toMatch(/rolo até "Item 9"[\s\S]*vejo o texto "Item 9"/)
})

it('a senha que o aplicativo escreve no registro não entra no bug do agente', async () => {
  const hidden = randomUUID().slice(0, 12)
  await ui.evaluate((value) => (window as any).sentinel.saveTest({
    id: null, feature: 'Conta', name: 'Entra', folder: '', tags: [], covers: [], examples: null,
    steps: [{ action: 'abrir-app', app: 'exemplo.loja' }, { action: 'preencher', target: { label: 'Senha', selectors: ['app-id=exemplo.loja:id/senha'] }, value, secret: true }],
  }), hidden)
  await button('Agente').click()
  await start('confira o cupom no carrinho')
  await ui.getByText('O agente está usando este aparelho.').waitFor()
  const { front, notice } = phone
  phone.crash(`senha ${hidden} recusada`)
  Object.assign(phone, { front, notice })
  await ended()
  const bugs = await ui.evaluate(() => (window as any).sentinel.listBugs())
  const crashed = bugs.filter((item: any) => item.evidence.app.crash)
  expect(crashed).toHaveLength(1)
  expect(crashed[0].evidence.app.crash).toContain('senha a senha de teste recusada')
  expect(JSON.stringify(bugs)).not.toContain(hidden)
})

it('espera a pessoa usar o celular e só então aceita os toques dela', async () => {
  await start('entre com a minha conta')
  await ui.getByRole('alert', { name: 'O agente espera você' }).waitFor()
  phone.front = 'exemplo.loja'
  phone.screen = 'inicio'
  await tap(100, 120)
  await until(() => expect(phone.screen).toBe('carrinho'))
  // O celular continua reservado para este agente.
  const refusals = await ui.evaluate(async () => {
    const api = (window as any).sentinel
    const [test] = await api.listTests()
    const reason = (work: Promise<unknown>) => work.then(() => 'aceitou', (error: Error) => error.message)
    return [
      await reason(api.runTest(test.id)),
      await reason(api.startAgent({ goal: 'outro', mode: 'teste', context: '', docs: [], browser: 'embutido', viewport: null, app: { package: 'exemplo.loja', clear: false } })),
    ]
  })
  for (const reason of refusals) expect(reason).toContain('Um agente está usando o celular.')
  await button('Já entrei, continuar').click()
  await ended()
  expect(await log()).toContain('Continuando do ponto em que você deixou a tela.')
})

it('não sai do aplicativo escolhido', async () => {
  await start('abra o banco')
  await ended()
  expect(await log()).toContain('exemplo.banco não é o aplicativo em teste.')
  expect(phone.commands.some((line) => line.includes('exemplo.banco'))).toBe(false)
})

it('para quando o celular é desconectado', async () => {
  await start('entre com a minha conta')
  await ui.getByRole('alert', { name: 'O agente espera você' }).waitFor()
  phone.unplug()
  await ui.getByText('O celular foi desconectado enquanto o agente o usava.').waitFor()
})
