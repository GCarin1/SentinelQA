import { expect, it } from 'vitest'
import { hostsIn } from '../src/main/automation'
import { parseTurn, toStep } from '../src/main/agents/protocol'
import { describePath, pickPath, relatedPaths, samePathSoFar, savedPassword, savedPaths } from '../src/shared/reuse'
import type { LeafStep, TestCase } from '../src/shared/steps'

const target = (label: string) => ({ label, selectors: [`rotulo=${label}`] })
const login = (documento: string, senha: string, host = 'app.test'): LeafStep[] => [
  { action: 'abrir', url: `https://${host}/entrar` },
  { action: 'preencher', target: target('Documento'), value: documento },
  { action: 'preencher', target: target('Senha'), value: senha, secret: true },
  { action: 'clicar', target: target('Entrar') },
]
const test = (id: number, name: string, steps: TestCase['steps'], patch: Partial<TestCase> = {}) => ({ id, feature: 'Acesso', name, steps, viewport: null, lastRun: null, ...patch }) as TestCase
const passed = { lastRun: { ok: true } as TestCase['lastRun'] }
const paths = (...tests: TestCase[]) => savedPaths(tests, [])
const password = (list: ReturnType<typeof paths>, documento: string, host = 'app.test') => savedPassword(list, target('Senha'), login(documento, '', host).slice(0, 2), '')

it('um CPF, um valor ou uma data no pedido não viram endereço', () => {
  expect(hostsIn('Entre com 123.456.789-09, saldo 1.250 em 10.12.2026, arquivo regras.pdf')).toEqual([])
  expect(hostsIn('Em app.exemplo.com.br e https://x.test/a ou localhost:3000 e 10.0.0.5:8080')).toEqual(['app.exemplo.com.br', 'x.test', 'localhost:3000', '10.0.0.5:8080'])
  // Um e-mail, uma frase sem espaço depois do ponto e o nome de uma tecnologia não liberam nenhum servidor.
  expect(hostsIn('Entre com ana.silva@exemplo.com e confira o carrinho.Depois saia. O site usa Vue.js, Node.js e dados.xml. Abra a lista.Com calma')).toEqual([])
  expect(hostsIn('Abra LOJA.COM.BR, intranet.empresa:8080, painel.empresa/pedidos e http://sistema.empresa')).toEqual(['loja.com.br', 'intranet.empresa:8080', 'painel.empresa', 'sistema.empresa'])
})

it('mostra à IA os passos do teste mais próximo, marca o dado do pedido e nunca a senha', () => {
  const list = paths(test(1, 'Consulta saldo', login('12345678909', 's3nh4'), passed), test(2, 'Outro sistema', login('1', 'x', 'outro.test')))
  const goal = 'Validar o extrato do cliente 123.456.789-09'
  const related = relatedPaths(list, goal, new Set(['app.test']))
  expect(related.map(({ id }) => id)).toEqual([1])
  const text = describePath(related[0]!, goal)
  expect(text).toContain('Teste 1. Acesso: Consulta saldo (passou)')
  expect(text).toContain('2. preencho "Documento" com "12345678909" (o mesmo dado do pedido)')
  expect(text).toContain('3. preencho "Senha" com a senha de teste')
  expect(text).not.toContain('s3nh4')
})

it('repete um trecho e recusa o que não existe', () => {
  const list = paths(test(1, 'Entra', login('1', 'x')))
  expect(pickPath(list, 1, null, 3).steps).toHaveLength(3)
  expect(pickPath(list, 1, null, null).steps).toHaveLength(4)
  expect(() => pickPath(list, 1, 2, 9)).toThrow('passos 1 a 4')
  expect(() => pickPath(list, 7, null, null)).toThrow('O teste 7 não existe')
})

it('usa a senha salva só para os mesmos dados, no mesmo sistema', () => {
  const list = paths(test(1, 'Ana entra', login('123.456.789-09', 'da-ana')), test(2, 'Bia entra', login('222', 'da-bia')))
  expect(password(list, '12345678909')).toBe('da-ana')
  expect(password(list, '222')).toBe('da-bia')
  expect(() => password(list, '333')).toThrow('Nenhum teste salvo tem a senha')
  expect(() => password(list, '222', 'outro.test')).toThrow('Nenhum teste salvo tem a senha')
})

it('não pega a senha errada de um teste de recusa, e pergunta quando há dúvida', () => {
  const wrong = test(1, 'Recusa senha inválida', login('1', 'errada'), passed)
  expect(password(paths(wrong, test(2, 'Entra', login('1', 'certa'))), '1')).toBe('certa')
  expect(() => password(paths(wrong), '1')).toThrow('teste 1, Acesso: Recusa senha inválida')
  const old = test(3, 'Antigo', login('1', 'velha'))
  expect(() => password(paths(old, test(2, 'Entra', login('1', 'certa'))), '1')).toThrow('usar-passos')
  expect(password(paths(old, test(2, 'Entra', login('1', 'certa'), passed)), '1')).toBe('certa')
})

it('um teste com exemplos é repetido com a primeira linha', () => {
  const steps = login('<doc>', '<senha>')
  const [path] = paths(test(1, 'Perfis', steps, { examples: { columns: ['doc'], rows: [['42'], ['43']] } }))
  // <senha> não é coluna: é um dado do ambiente, que entra na execução.
  expect(path!.steps.slice(1, 3)).toMatchObject([{ value: '42' }, { value: '<senha>' }])
})

it('percebe que o caminho feito passo a passo já está salvo', () => {
  const list = paths(test(1, 'Entra', login('1', 'x')))
  expect(samePathSoFar(list, login('1', 'x').slice(0, 1))).toBeUndefined()
  expect(samePathSoFar(list, login('1', 'x').slice(0, 2))?.id).toBe(1)
  expect(samePathSoFar(list, login('2', 'x').slice(0, 2))).toBeUndefined()
})

it('lê os testes que já existem e recusa digitar um valor que a IA só viu mascarado', () => {
  const read = (value: unknown) => parseTurn(JSON.stringify({ concluido: true, ja_existe: value })).covered
  expect([read([3, '4', 'x']), read(5), read(null), read({})]).toEqual([[3, 4], [5], undefined, undefined])
  const field = { kind: 'input text', label: 'Documento', value: '', options: [], disabled: false, selectors: ['#d'] }
  expect(() => toStep({ acao: 'preencher', ref: 0, valor: '[mascarado]' }, [field])).toThrow('usar-passos')
})
