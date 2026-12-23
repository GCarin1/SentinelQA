import { describe, expect, it } from 'vitest'
import { readAppTags, TagLog, tagBugText, tagFields } from '../src/shared/analytics'
import { readHits, tagProblem } from '../src/shared/analytics-rules'
import { checkLeaf } from '../src/shared/editing'
import { nameValues, resolveSteps } from '../src/shared/data'
import { steps as readSteps } from '../src/main/checks'
import { describeStep, toPlaywright, worksInApp, type LeafStep, type TestCase } from '../src/shared/steps'
import { buildAgentPrompt, toStep, type PromptInput } from '../src/main/agents/protocol'
import { AppDriver, type Phone } from '../src/main/android/driver'

const GA = 'https://region1.google-analytics.com/g/collect?v=2&tid=G-LOJA123&gcs=G110&dl=https%3A%2F%2Floja.exemplo%2Fcarrinho&dt=Carrinho'

describe('eventos da web', () => {
  it('lê um evento do endereço e vários do corpo, com os dados que valem para todos', () => {
    expect(readHits(`${GA}&en=page_view`, null)).toMatchObject([{ name: 'page_view', property: 'G-LOJA123', params: { page_location: 'https://loja.exemplo/carrinho', page_title: 'Carrinho' }, consent: { ads: true, analytics: false } }])
    const [first, second] = readHits(GA, 'en=add_to_cart&cu=BRL&epn.value=12.5&ep.origem=busca%20r%C3%A1pida&up.plano=ouro&pr2nmL%C3%A1pis\r\nen=purchase&pr2=nmL%C3%A1pis~qt2&pr1=idSKU1~nmCaneta~pr10.00~k0cor~v0azul&ep.transaction_id=T1')
    expect(first).toMatchObject({ name: 'add_to_cart', params: { currency: 'BRL', value: '12.5', origem: 'busca rápida', page_title: 'Carrinho' }, user: { plano: 'ouro' }, items: [] })
    expect(second!.items).toEqual([{ item_id: 'SKU1', item_name: 'Caneta', price: '10.00', cor: 'azul' }, { item_name: 'Lápis', quantity: '2' }])
  })

  it('reconhece o servidor de tags próprio e ignora qualquer outra chamada', () => {
    expect(readHits('https://dados.loja.exemplo/g/collect?v=2&tid=G-LOJA123&en=scroll', null)).toMatchObject([{ name: 'scroll', host: 'dados.loja.exemplo' }])
    for (const url of ['https://loja.exemplo/api?v=2&en=x', 'https://www.google-analytics.com/collect?v=1&tid=UA-1-1&t=pageview', `${GA}`, 'nada']) expect(readHits(url, null)).toEqual([])
    expect(readHits(GA, '{"en":"x"}')).toEqual([])
  })

  it('guarda os eventos à parte, com teto, e separa os de antes', () => {
    const log = new TagLog()
    for (let id = 0; id < 510; id++) log.add({ id, url: `${GA}&en=e${id}`, requestBody: null, startedAt: new Date(id * 1000).toISOString() })
    expect(log.list()).toHaveLength(500)
    expect(log.list(505_000).map(({ name }) => name)).toEqual(['e505', 'e506', 'e507', 'e508', 'e509'])
    log.clear()
    expect(log.list()).toEqual([])
  })
})

describe('eventos do aplicativo', () => {
  const line = (text: string, pid = 77) => `1766500000.250  ${pid}  4350 V FA      : ${text}`
  it('lê os formatos do Firebase, com itens e valores com vírgula, só do processo do aplicativo', () => {
    const output = [
      '--------- beginning of main',
      line('Logging event (FE): purchase(_x), Bundle[{ga_event_origin(_o)=app, currency=BRL, value=12.5, items=[Bundle[{item_id=SKU1, item_name=Caneta, azul}], Bundle[{item_id=SKU2, quantity=2}]], ga_screen_class(_sc)=CarrinhoActivity, cupom=A, B=1}]'),
      line('Logging event: origin=app,name=screen_view(_vs),params=Bundle[{firebase_screen(_sn)=Início}]'),
      line('Logging event (FE): vazio, Bundle[{}]'),
      line('Logging event (FE): de_outro, Bundle[{a=1}]', 99),
      line('Event not sent since app measurement is disabled'),
    ].join('\r\n')
    const events = readAppTags(output, new Set(['77']))
    expect(events.map(({ name }) => name)).toEqual(['purchase', 'screen_view', 'vazio'])
    expect(events[0]).toMatchObject({ params: { currency: 'BRL', value: '12.5', screen_class: 'CarrinhoActivity' }, items: [{ item_id: 'SKU1', item_name: 'Caneta, azul' }, { item_id: 'SKU2', quantity: '2' }], at: '2025-12-23T14:26:40.250Z' })
    expect(events[0]!.params).not.toHaveProperty('ga_event_origin')
    expect(events[2]!.params).toEqual({})
  })
})

describe('passo ver-evento', () => {
  const hits = readHits(GA, 'en=add_to_cart&cu=BRL&epn.value=12.50&pr1=nmCaneta~qt1\nen=add_to_cart&cu=USD')
  it('diz o que faltou, e aceita o mesmo número escrito de outro jeito', () => {
    expect(tagProblem(hits, 'add_to_cart', [{ path: 'value', value: '12.5' }, { path: 'items[0].item_name', value: 'Caneta' }, { path: 'items[0].quantity', value: '*' }])).toBeNull()
    expect(tagProblem(hits, 'purchase', [])).toBe('O evento "purchase" não foi enviado. Foram enviados: add_to_cart.')
    expect(tagProblem([], 'purchase', [])).toContain('Nenhum evento foi enviado.')
    expect(tagProblem(hits, 'add_to_cart', [{ path: 'currency', value: 'BRL' }, { path: 'value', value: '10' }])).toBe('O evento "add_to_cart" foi enviado com value "12.50", e o esperado era "10".')
    expect(tagProblem(hits, 'add_to_cart', [{ path: 'coupon', value: '*' }])).toBe('O evento "add_to_cart" foi enviado sem coupon.')
    expect(tagProblem(hits, 'add_to_cart', [{ path: 'constructor', value: '*' }])).toContain('sem constructor')
  })

  it('confere o que a pessoa escreve, vale no aplicativo e aparece no Gherkin', () => {
    const step = checkLeaf({ action: 'ver-evento', event: ' purchase ', params: [{ path: ' currency', value: 'BRL ' }, { path: 'transaction_id', value: '*' }] }, 0)
    expect(step).toEqual({ action: 'ver-evento', event: 'purchase', params: [{ path: 'currency', value: 'BRL' }, { path: 'transaction_id', value: '*' }] })
    expect(describeStep(step)).toBe('o evento do Analytics "purchase" é enviado com currency "BRL", transaction_id preenchido')
    expect(worksInApp(step)).toBe(true)
    expect(() => checkLeaf({ action: 'ver-evento', event: '' }, 0)).toThrow('informe o nome do evento')
    expect(() => checkLeaf({ action: 'ver-evento', event: 'x', params: [{ path: 'a b', value: '1' }] }, 0)).toThrow('não é válido')
    expect(() => checkLeaf({ action: 'ver-evento', event: 'x', params: [{ path: 'a', value: '' }] }, 0)).toThrow('informe o valor de a')
    expect(readSteps([])([step], "teste")[0]).toEqual(step)
  })

  it('usa os dados do ambiente e dos exemplos', () => {
    const step: LeafStep = { action: 'ver-evento', event: 'login', params: [{ path: 'perfil', value: '<perfil>' }] }
    expect(resolveSteps({ steps: [step], examples: { columns: ['perfil'], rows: [['Gerente']] } }, [], '')).toEqual([[{ ...step, params: [{ path: 'perfil', value: 'Gerente' }] }]])
    expect(nameValues([{ ...step, params: [{ path: 'perfil', value: 'Gerente' }] }], [{ name: 'perfil', value: 'Gerente' }])).toEqual([step])
  })

  it('vai para o código exportado, com a escuta antes do primeiro endereço', () => {
    const test = { feature: 'Loja', name: 'Compra', viewport: null, steps: [{ action: 'abrir', url: 'https://loja.exemplo/' }, { action: 'ver-evento', event: 'purchase', params: [{ path: 'value', value: '10' }] }] } as unknown as TestCase
    const code = toPlaywright(test)
    expect(code).toContain("import { verEvento, vigiarEventos } from './eventos'")
    expect(code.indexOf('vigiarEventos(page)')).toBeLessThan(code.indexOf('page.goto'))
    expect(code).toContain('await verEvento(page, "purchase", [{ path: "value", value: "10" }])')
  })

  it('no aplicativo, só vale o que saiu depois de o cenário abrir o aplicativo', async () => {
    const asked: number[] = []
    let turn = 0
    const phone = {
      read: async () => ({ package: 'exemplo.loja', width: 100, height: 100, webview: false, elements: [{ package: 'exemplo.loja', className: 'a', box: { x: 0, y: 0, width: 1, height: 1 } }] }),
      launch: async () => 1000 + turn++,
      process: async () => '7',
      hideKeyboard: async () => false,
      tags: async (_app: string, since: number) => (asked.push(since), hits),
    } as unknown as Phone
    const driver = new AppDriver(phone, false)
    const run = (steps: LeafStep[]) => driver.runAll(steps, new AbortController().signal)
    const open: LeafStep = { action: 'abrir-app', app: 'exemplo.loja' }
    expect(await run([open, open, { action: 'ver-evento', event: 'add_to_cart' }])).toEqual({ failedStep: null, message: null })
    driver.restart()
    expect(await run([open, { action: 'ver-evento', event: 'add_to_cart' }])).toEqual({ failedStep: null, message: null })
    expect(asked).toEqual([1000, 1002])
  }, 30_000)
})

it('o relato mostra o que foi enviado, ou o que não foi', () => {
  const [hit] = readHits(GA, 'en=purchase&cu=USD&pr1=nmCaneta')
  const event = { ...hit!, id: 1, at: '', request: 1 }
  expect(tagFields(event).map(({ path }) => path)).toContain('items[0].item_name')
  expect(tagBugText('purchase', event, [])).toContain('- `currency`: USD')
  expect(tagBugText('purchase', null, ['page_view', 'scroll'])).toContain('O evento `purchase` não foi enviado ao Google Analytics.\n\nForam enviados: `page_view`, `scroll`.')
})

it('o agente só recebe a ação de tags quando o pedido fala delas', () => {
  const prompt = (goal: string) => buildAgentPrompt({ mode: 'teste', goal, context: '', site: null, base: '', mask: true, limit: 15_000, turnsLeft: 9, docs: [], doubts: [], methods: [], tests: [], related: [], lessons: [], history: [], page: null, failures: [], consoleErrors: [] } as unknown as PromptInput).text
  expect(prompt('Confira as tags do GA4 na compra')).toContain('"acao":"ver-evento"')
  expect(prompt('Teste a compra')).not.toContain('ver-evento')
  expect(toStep({ acao: 'ver-evento', evento: 'purchase', campos: { value: 89.9 } }, [])).toEqual({ action: 'ver-evento', event: 'purchase', params: [{ path: 'value', value: '89.9' }] })
  expect(toStep({ acao: 'ver-evento', evento: 'purchase', campos: null }, [], [], [], 'exemplo.loja')).toEqual({ action: 'ver-evento', event: 'purchase' })
})
