import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { checkCells, checkExamples, pasteCells, redact, resolveSteps, secretColumns, withExamples, withoutSecrets, type Datum } from '../src/shared/data'
import { checkEnvironments, inEnvironment } from '../src/shared/environments'
import { testReport } from '../src/shared/report'
import { toGherkin, toPlaywright, type LeafStep, type Step, type TestCase } from '../src/shared/steps'

const target = (label: string) => ({ label, selectors: [`#${label}`] })
const steps: LeafStep[] = [
  { action: 'abrir', url: 'https://hml.app/<rota>' },
  { action: 'preencher', target: target('Usuário'), value: '<usuário>' },
  { action: 'preencher', target: target('Senha'), value: '<chave>', secret: true },
  { action: 'preencher', target: target('Busca'), value: '<script>alert(1)</script>' },
  { action: 'requisicao', method: 'POST', url: '/api', body: '{"nome":"<usuário>"}', status: 200 },
]
const examples = { columns: ['usuário', 'chave', 'rota'], rows: [['ana', 'segredo-1', 'a'], ['a "b" | c', '', 'b']] }
const test: TestCase & { steps: LeafStep[] } = { id: 1, feature: 'Acesso', name: 'Entra', steps, examples, viewport: null, createdAt: '', lastRun: null }
const secret = (value: string): Datum => ({ name: 'chave', value, secret: true })
const environments = checkEnvironments([
  { name: 'Homologação', site: 'https://hml.app', api: '', data: [secret('hml-123'), { name: 'usuário', value: 'ana', secret: false }] },
  { name: 'Produção', site: 'https://app', api: '', data: [secret('')] },
])

it('gera uma lista de passos por linha e mantém textos que não são dados', () => {
  const [first, second] = resolveSteps(test, [], '')
  expect(first!.map((step) => ('url' in step ? step.url : 'value' in step ? step.value : ''))).toEqual([
    'https://hml.app/a', 'ana', 'segredo-1', '<script>alert(1)</script>', '/api',
  ])
  expect(second![2]).toMatchObject({ value: '' })
  // O corpo continua sendo um JSON válido.
  expect(JSON.parse((second![4] as { body: string }).body)).toEqual({ nome: 'a "b" | c' })
  expect(resolveSteps({ steps: steps.slice(3, 4) }, [], '')).toEqual([steps.slice(3, 4)])
})

it('usa os dados do ambiente, e a linha de exemplo vale mais', () => {
  const only = { steps: steps.slice(1, 3) }
  expect(resolveSteps(only, environments, 'Homologação')[0]!.map((step) => 'value' in step && step.value)).toEqual(['ana', 'hml-123'])
  expect(resolveSteps(test, environments, 'Homologação')[0]![2]).toMatchObject({ value: 'segredo-1' })
  expect(() => resolveSteps(only, environments, '')).toThrow('Escolha um ambiente')
  expect(() => resolveSteps(only, environments, 'Produção')).toThrow('Informe o dado usuário do ambiente Produção')
  expect(() => resolveSteps({ steps: steps.slice(2, 3) }, environments, 'Produção')).toThrow('Informe o dado chave')
})

it('troca o ambiente sem codificar o nome do dado no endereço', () => {
  expect(inEnvironment(steps, environments, 'Produção')[0]).toEqual({ action: 'abrir', url: 'https://app/<rota>' })
})

it('recusa tabela que não muda nada ou com nomes inválidos', () => {
  const cases: [{ columns: string[]; rows: string[][] }, string][] = [
    [{ columns: [], rows: [[]] }, 'ao menos uma coluna'],
    [{ columns: ['usuário'], rows: [] }, 'ao menos uma linha'],
    [{ columns: ['usuário', 'usuário '], rows: [['a', 'b']] }, 'repetida'],
    [{ columns: ['idade'], rows: [['1']] }, 'Nenhum passo usa a coluna idade'],
    [{ columns: ['a|b'], rows: [['1']] }, 'não pode ter'],
  ]
  for (const [table, reason] of cases) expect(() => checkExamples(table, steps)).toThrow(reason)
  expect(checkExamples({ columns: ['usuário'], rows: [[]] }, steps)).toEqual({ columns: ['usuário'], rows: [['']] })
})

it('não deixa as senhas saírem, mas mantém o nome do dado', () => {
  expect(secretColumns(test)).toEqual(['chave'])
  const safe = withoutSecrets(test)
  expect(safe.steps[2]).toMatchObject({ value: '<chave>' })
  expect(safe.examples!.rows).toEqual([['ana', '', 'a'], ['a "b" | c', '', 'b']])
  expect(test.examples!.rows[0]![1]).toBe('segredo-1')
  // Sem um dado com esse nome, o texto pode ser a própria senha.
  expect(withoutSecrets({ steps: steps.slice(2, 3) }).steps[0]).toMatchObject({ value: '' })
  expect(withoutSecrets({ steps: steps.slice(2, 3) }, ['chave']).steps[0]).toMatchObject({ value: '<chave>' })
  expect(testReport([test], false)).not.toContain('segredo-1')
  expect(redact('falhou com segredo-1 e hml-123', test, [secret('hml-123')])).toBe('falhou com a senha de teste e a senha de teste')
})

it('exporta o Esquema do Cenário em Gherkin', () => {
  expect(toGherkin(withoutSecrets(test))).toContain(`  Esquema do Cenário: Entra
    Dado que abro "https://hml.app/<rota>"`)
  expect(toGherkin(withoutSecrets(test))).toContain(`
    Exemplos:
      | usuário    | chave | rota |
      | ana        |       | a    |
      | a "b" \\| c |       | b    |
`)
})

it('exporta código que roda um teste por linha', () => {
  const code = toPlaywright(withoutSecrets(test), ['chave'])
  // Executa o código gerado com um Playwright de mentira e confere o que ele faria.
  const calls: unknown[] = []
  const locator = (selector: string) => ({ fill: async (value: string) => calls.push([selector, value]) })
  const page = {
    goto: async (url: string) => calls.push(url),
    locator,
    request: { fetch: async (_: string, { data }: { data: string }) => (calls.push(JSON.parse(data)), { status: () => 200 }) },
  }
  const titles: string[] = []
  const runs: Promise<void>[] = []
  const run = (title: string, body: (fixtures: { page: unknown }) => Promise<void>) => {
    titles.push(title)
    runs.push(body({ page }))
  }
  new Function('test', 'expect', 'process', code.replace(/^import.*$/m, ''))(run, () => ({ toBe: () => {} }), { env: {} })
  return Promise.all(runs).then(() => {
    expect(titles).toEqual(['Entra, exemplo 1', 'Entra, exemplo 2'])
    expect(calls).toContain('https://hml.app/a')
    expect(calls).toContainEqual(['#Usuário', 'a "b" | c'])
    expect(calls).toContainEqual(['#Busca', '<script>alert(1)</script>'])
    expect(calls).toContainEqual({ nome: 'a "b" | c' })
  })
})

it('cola células do Excel e aumenta a tabela', () => {
  const empty = { columns: [''], rows: [['']] }
  expect(pasteCells(empty, 'usuário\tidade\r\nana\t17\r\nbia\t18\r\n', -1, 0)).toEqual({ columns: ['usuário', 'idade'], rows: [['ana', '17'], ['bia', '18']] })
  const table = { columns: ['a', 'b'], rows: [['1', '2'], ['3', '4']] }
  expect(pasteCells(table, 'x\ny\nz', 1, 1)).toEqual({ columns: ['a', 'b'], rows: [['1', '2'], ['3', 'x'], ['', 'y'], ['', 'z']] })
  // Célula vazia no fim, aspas do próprio texto e célula com quebra de linha.
  expect(pasteCells(empty, 'p\t\n"duas\nlinhas ""ok"""\tdisse "oi"', 0, 0)!.rows).toEqual([['p', ''], ['duas\nlinhas "ok"', 'disse "oi"']])
  expect(pasteCells(table, 'um texto só', 0, 0)).toBeNull()
  expect(pasteCells(table, 'uma célula do Excel\r\n', 0, 0)).toBeNull()
})

it('transforma o caminho percorrido pela IA em esquema', () => {
  const target = { label: 'Campo', selectors: ['#x'] }
  const walked: Step[] = [
    { action: 'abrir', url: 'https://x.test/Gerente' },
    { action: 'selecionar', target, value: 'Gerente' },
    { action: 'preencher', target, value: 's3nh4', secret: true },
    { action: 'preencher', target, value: 'Gerente de contas' },
    { action: 'ver-texto', value: 'Olá, Gerente. Gerentes veem tudo.' },
    { action: 'requisicao', method: 'POST', url: '/api', status: 200, body: '{"perfil":"Gerente"}' },
  ]
  const table = { columns: ['perfil', 'senha'], rows: [['Gerente', 's3nh4'], ['Cliente', 'outra']] }
  const result = withExamples(walked, table)
  expect(result.steps.map((step) => ('value' in step ? step.value : step.action === 'requisicao' ? step.body : step.action === 'abrir' ? step.url : ''))).toEqual([
    'https://x.test/Gerente', '<perfil>', '<senha>', 'Gerente de contas', 'Olá, <perfil>. Gerentes veem tudo.', '{"perfil":"<perfil>"}',
  ])
  // A primeira linha refaz exatamente o caminho percorrido, e a senha segue protegida.
  expect(resolveSteps({ ...result, steps: result.steps as LeafStep[] }, [], '')[0]).toEqual(walked)
  expect(secretColumns(result)).toEqual(['senha'])

  const cases: [string[], string[][], string][] = [
    [['perfil'], [['Gerente']], 'duas linhas'],
    [['perfil'], [['Diretor'], ['Cliente']], 'Nenhum passo usa a coluna perfil'],
    [['perfil', 'outro'], [['Gerente', 'Gerente'], ['a', 'b']], 'repete um valor'],
    [['perfil', 'senha'], [['Gerente', 's3nh4'], ['Cliente']], 'A linha 2'],
    [['perfil'], [[''], ['a']], 'vazio'],
  ]
  for (const [columns, rows, reason] of cases) expect(() => withExamples(walked, { columns, rows })).toThrow(reason)
})

it('uma senha no endereço ou no corpo de um passo de API não sai com o teste', () => {
  const [first, second, third] = [1, 2, 3].map(() => randomUUID().slice(0, 12)) as [string, string, string]
  const url = `https://loja.teste/api?pagina=2&token=${first}`
  const steps: Step[] = [
    { action: 'abrir', url: `https://loja.teste/entrar?access_token=${first}#topo` },
    { action: 'requisicao', method: 'POST', url, body: JSON.stringify({ email: 'joana', password: second, pin: 4821 }), status: 200 },
    { action: 'requisicao', method: 'POST', url: 'https://loja.teste/api', body: `senha=${third}&item=7`, status: 200 },
  ]
  const safe = JSON.stringify(withoutSecrets({ steps, examples: null }).steps)
  for (const secret of [first, second, third, '4821']) expect(safe).not.toContain(secret)
  for (const kept of ['pagina=2', '#topo', 'joana', 'item=7']) expect(safe).toContain(kept)
  expect(redact(`Falhou em ${url} com ${second}`, { steps, examples: null }, [])).toBe('Falhou em https://loja.teste/api?pagina=2&token=a senha de teste com a senha de teste')
  // O nome de um dado continua.
  const named: Step[] = [{ action: 'requisicao', method: 'POST', url: 'https://loja.teste/api?token=<chave>', body: '{"password":"<senha>"}', status: 200 }]
  const test = { steps: named, examples: { columns: ['senha'], rows: [[second]] } }
  expect(withoutSecrets(test, ['chave']).steps).toEqual(named)
  expect(secretColumns({ steps: [{ ...named[0]!, body: '{"password":"<valor>"}' } as Step], examples: { columns: ['valor'], rows: [[second]] } })).toEqual(['valor'])
})

it('ao exportar, a senha sai também de listas, objetos, JSON em texto e XML', () => {
  const body = (text: string) => withoutSecrets({ steps: [{ action: 'requisicao', method: 'POST', url: '/api', status: 200, body: text }], examples: null }, ['chave']).steps[0]
  expect(body('{"senhas": ["um", 22], "item": 3}')).toMatchObject({ body: '{"senhas": ["", ""], "item": 3}' })
  expect(body('{"senha": {"valor": "um"}, "ok": true}')).toMatchObject({ body: '{"senha": {"valor": ""}, "ok": true}' })
  expect(body(JSON.stringify({ dados: '{"senha":"um"}' }))).toMatchObject({ body: JSON.stringify({ dados: '{"senha":""}' }) })
  expect(body('<senha>um</senha><nome>Ana</nome>')).toMatchObject({ body: '<senha></senha><nome>Ana</nome>' })
  expect(body('{"senha": "<chave>", "pin": <chave>}')).toMatchObject({ body: '{"senha": "<chave>", "pin": <chave>}' })
})

it('uma linha sem o texto que o passo confere é recusada, e um campo pode ficar vazio', () => {
  const see: LeafStep[] = [{ action: 'ver-texto', value: '<mensagem>' }]
  const type: LeafStep[] = [{ action: 'preencher', target: { label: 'Nome', selectors: ['#nome'] }, value: '<mensagem>' }]
  const examples = { columns: ['mensagem'], rows: [['Salvo'], [' ']] }
  expect(() => checkCells(examples, see)).toThrow('Linha 2 dos exemplos: preencha mensagem, que o passo 1 confere.')
  expect(() => resolveSteps({ steps: see, examples }, [], '')).toThrow('Linha 2 dos exemplos: o passo 1 ficou sem texto. Preencha <mensagem>.')
  expect(checkCells(examples, type)).toBe(examples)
  expect(resolveSteps({ steps: type, examples }, [], '')).toHaveLength(2)
})
