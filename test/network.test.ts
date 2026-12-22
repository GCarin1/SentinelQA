import { expect, it } from 'vitest'
import { matchesFilter, matchesLog, NO_FILTER, requestToTest, toCurl, toHar, type NetworkFilter } from '../src/shared/network'
import { maskRequest } from '../src/shared/mask'
import { checkSteps } from '../src/shared/editing'
import { toGherkin, toPlaywright, type TestCase } from '../src/shared/steps'
import type { NetworkDetail } from '../src/shared/types'
import { evidence, SECRETS } from './fixtures'

const base = evidence.request!
const call = (patch: Partial<NetworkDetail>): NetworkDetail => ({ ...base, ...patch })
const list = [
  call({ id: 1, type: 'Document', method: 'GET', url: 'https://app.test/inicio', status: 200, durationMs: 20 }),
  call({ id: 2, type: 'Fetch', method: 'GET', url: 'https://app.test/api/pedidos', status: 200, durationMs: 1500 }),
  call({ id: 3, type: 'XHR', method: 'POST', url: 'https://pagamento.test/api/cobrança', status: 404, durationMs: 10 }),
  call({ id: 4, type: 'Fetch', method: 'GET', url: 'https://app.test/api/lento', status: null, error: 'net::ERR_FAILED', durationMs: 5 }),
  call({ id: 5, type: 'Fetch', method: 'GET', url: 'https://app.test/api/aberta', status: null, error: null, durationMs: null }),
  call({ id: 6, type: 'Image', method: 'GET', url: 'https://app.test/logo.png', status: 304, durationMs: 1 }),
  call({ id: 7, type: 'Document', method: 'POST', url: 'https://app.test/entrar', status: 302, durationMs: 1 }),
]
const ids = (patch: Partial<NetworkFilter>, search = '') => list.filter((entry) => matchesFilter(entry, { ...NO_FILTER, ...patch }, search)).map(({ id }) => id)

it('filtra por tipo, método, status, domínio, duração e endereço, e combina os filtros', () => {
  expect(ids({})).toHaveLength(7)
  // Um formulário enviado também é uma chamada de dados.
  expect(ids({ api: true })).toEqual([2, 3, 4, 5, 7])
  expect(ids({ method: 'POST' })).toEqual([3, 7])
  expect(ids({ status: '2' })).toEqual([1, 2])
  expect(ids({ status: '3' })).toEqual([6, 7])
  expect(ids({ status: 'falha' })).toEqual([3, 4])
  // A chamada em andamento ainda pode responder.
  expect(ids({ status: 'sem' })).toEqual([4])
  expect(ids({ host: 'pagamento.test' })).toEqual([3])
  expect(ids({ slow: 1000 })).toEqual([2])
  expect(ids({}, ' COBRANÇA ')).toEqual([3])
  expect(ids({}, 'pedidos')).toEqual([2])
  expect(ids({ api: true, method: 'GET', status: '2' }, 'api')).toEqual([2])
})

it('filtra o console por tipo e texto, sem diferenciar acentos', () => {
  const log = { id: 1, level: 'error' as const, text: 'Falha na cobrança', source: 'app.js:3', at: '' }
  expect(matchesLog(log as never, 'error', 'COBRANCA')).toBe(true)
  expect(matchesLog(log as never, '', 'app.js')).toBe(true)
  expect(matchesLog(log as never, 'warning', '')).toBe(false)
  expect(matchesLog(log as never, '', 'outro')).toBe(false)
})

it('cURL e HAR mascarados não levam nenhum segredo', () => {
  const masked = maskRequest(base)
  const curl = toCurl(masked)
  const har = toHar([masked], '1.0.0')
  for (const secret of SECRETS) {
    expect(curl).not.toContain(secret)
    expect(har).not.toContain(secret)
  }
  const { log } = JSON.parse(har)
  expect(log.version).toBe('1.2')
  expect(log.entries[0]).toMatchObject({ startedDateTime: base.startedAt, time: 42, request: { method: 'POST' }, response: { status: 500 } })
})

it('o cURL protege aspas do terminal e deixa de fora o que o curl calcula', () => {
  const text = toCurl(call({ url: 'https://a.test/x', requestHeaders: { ':method': 'POST', 'Content-Length': '9', 'X-Nome': "d'água" }, requestBody: "it's" }))
  expect(text).toBe("curl -X POST 'https://a.test/x' \\\n  -H 'X-Nome: d'\\''água' \\\n  --data-raw 'it'\\''s'")
})

it('uma requisição vira um teste que esconde as credenciais em exemplos', () => {
  const made = requestToTest(call({ status: 201, requestHeaders: { ...base.requestHeaders, 'Content-Type': 'application/json', 'X-Loja': '7' }, requestBody: '{"senha":"s3nh4!","valor":10}' }), 65536)
  const step = made.steps[0] as Extract<TestCase['steps'][number], { action: 'requisicao' }>
  expect(step).toMatchObject({ method: 'POST', status: 201, body: '{"senha":"<senha>","valor":10}' })
  expect(step.url).toBe('https://app.test/api/pagar?api_key=<api_key>')
  // O que o navegador escreve sozinho não vai para o teste.
  expect(Object.keys(step.headers ?? {}).sort()).toEqual(['Authorization', 'X-Loja'])
  expect(made.examples!.rows[0]).toContain('s3nh4!')
  const whole = { ...made, steps: checkSteps([{ action: 'abrir', url: 'https://app.test/' }, ...made.steps]) }
  expect(toGherkin(whole).split('Exemplos:')[0]).not.toMatch(/s3nh4!|xyz987|segredo-do-usuario/)
  expect(toPlaywright({ ...whole, examples: null })).not.toMatch(/s3nh4!|xyz987|segredo-do-usuario/)
})

it('não cria teste de uma chamada sem resposta, simulada ou com um segredo que não dá para separar', () => {
  expect(() => requestToTest(call({ status: null }), 65536)).toThrow('não teve resposta')
  expect(() => requestToTest(call({ simulated: true }), 65536)).toThrow('simulada')
  expect(() => requestToTest(call({ requestBody: 'x'.repeat(10) }), 10)).toThrow('grande demais')
  expect(() => requestToTest(call({ requestBody: '<login>ana@empresa.com</login>' }), 65536)).toThrow('dados sigilosos')
  expect(requestToTest(call({ requestBody: 'usuario=ana&senha=s3nh4!' }), 65536).steps[0]).toMatchObject({ body: 'usuario=ana&senha=<senha>' })
})
