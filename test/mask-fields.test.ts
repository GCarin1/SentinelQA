import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { buildPrompt } from '../src/main/agents/organize'
import { exportBug } from '../src/main/exporter'
import { createIdeSession } from '../src/main/ide/tools'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { bugReport } from '../src/shared/markdown'
import { MASK, maskBody, maskEvidence, maskHeaders, maskRequest, maskText } from '../src/shared/mask'
import { checkMaskFields, MAX_MASK_FIELDS, setMaskFields, withMaskFields } from '../src/shared/mask-fields'
import { batchNotice } from '../src/shared/notices'
import { testReport } from '../src/shared/report'
import { isCpf } from '../src/shared/documents'
import type { TestCase } from '../src/shared/steps'
import { evidence } from './fixtures'

const newStore = () => new Store(mkdtempSync(join(tmpdir(), 'mascara-')))
const random = (size: number) => Array.from({ length: size }, () => Math.floor(Math.random() * 10)).join('')
/** Completa com o dígito verificador. */
const withLuhn = (start: string) => {
  const sum = [...start].reverse().reduce((total, char, index) => total + (index % 2 ? Number(char) : Number(char) * 2 > 9 ? Number(char) * 2 - 9 : Number(char) * 2), 0)
  return start + ((10 - (sum % 10)) % 10)
}
const card = (start = '4', size = 16) => withLuhn(start + random(size - 1 - start.length))
/** Troca o dígito verificador por outro. */
const broken = (digits: string) => digits.slice(0, -1) + ((Number(digits.at(-1)) + 1) % 10)
const VALUE = `77${random(6)}`
afterEach(() => setMaskFields([]))

it('confere os nomes, tira os repetidos e explica o que não serve', () => {
  expect(checkMaskFields([' matrícula ', '', 'MATRICULA', 'número-do contrato', 'numero_do_contrato'])).toEqual(['matrícula', 'número-do contrato'])
  expect(() => checkMaskFields(['id'])).toThrow('id é curto demais. Use pelo menos 3 letras.')
  expect(() => checkMaskFields(['...'])).toThrow('curto demais')
  expect(() => checkMaskFields([`matrícula: ${VALUE}`])).toThrow('Escreva só o nome do campo, sem o valor: matrícula.')
  expect(() => checkMaskFields(['x'.repeat(61)])).toThrow('longo demais')
  expect(() => checkMaskFields(Array.from({ length: MAX_MASK_FIELDS + 1 }, (_, index) => `campo ${index}`))).toThrow('São no máximo 50 campos.')
})

it('cobre os campos informados em JSON, formulário, XML, endereço, cabeçalho e texto livre', () => {
  const texts = [
    `{"matricula": "${VALUE}", "nome": "Ana"}`, `{"MATRÍCULA_ALUNO": [${VALUE}], "x": 1}`, `{"dados":{"numeroMatricula":{"v":"${VALUE}"}}`, `{"matr\\u00edcula":"${VALUE}"`,
    `{\\"matricula\\":\\"${VALUE}\\",\\"x\\":1}`, `{\\"matricula\\":${VALUE},\\"x\\":1}`, `[{"name":"matricula","value":"${VALUE}"}]`, `[{"name":"matricula","value":"${VALUE}`,
    `matricula=${VALUE}&x=1`, `x=1&numero+da+matricula=${VALUE}`, `aluno%5Bmatr%C3%ADcula%5D=${VALUE}`, `matr%EDcula=${VALUE}&x=1`, `d=%7B%22matricula%22%3A%22${VALUE}%22%7D`,
    `Content-Disposition: form-data; name="matrícula"\r\n\r\n${VALUE}\r\n--x`,
    `<matricula>${VALUE}</matricula>`, `<a:matricula-aluno t="1"><![CDATA[${VALUE}]]></a:matricula-aluno>`, `<matricula><v>${VALUE}</v></matricula>`, `<aluno matricula="${VALUE}"/>`, `<span id="matricula">${VALUE}</span>`, `<input placeholder="Matrícula" value="${VALUE}">`, `<td>Matrícula</td><td>${VALUE}</td>`,
    `https://a.test/x?matricula=${VALUE}`, `https://a.test/x?volta=%2Fb%3Fmatricula%3D${VALUE}`, `https://a.test/matriculas/${VALUE}/notas`,
    `X-Matricula: ${VALUE}`, `Matrícula: ${VALUE}`, `A matrícula do aluno: ${VALUE} foi recusada`, `Matrícula nº ${VALUE}`, `Matrícula\n${VALUE}\nNome`, `matrícula | ${VALUE}`,
    `preencho "Matrícula" com "${VALUE}"`, `vejo "${VALUE}" em "Matrícula"`, `[3] campo "Matrícula", valor: ${VALUE}, desabilitado`,
  ]
  for (const text of texts) expect(`${maskText(text)} ${maskBody(text)}`, text).toContain(VALUE)
  setMaskFields(['Matrícula'])
  for (const text of texts) {
    expect(maskText(text), text).not.toContain(VALUE)
    expect(maskBody(text), text).not.toContain(VALUE)
    expect(maskText(text), text).toContain(MASK)
  }
  expect(maskHeaders({ 'x-matricula': VALUE, accept: '*/*' })).toEqual({ 'x-matricula': MASK, accept: '*/*' })
})

it('o valor sai inteiro, e o resto do texto fica', () => {
  setMaskFields(['nome do cliente', 'número do contrato'])
  expect(maskText('Nome do cliente: Ana Souza, da loja\nTurma: B')).toBe(`Nome do cliente: ${MASK}\nTurma: B`)
  expect(maskText('nome_do_cliente=Ana Souza status=500')).toBe(`nome_do_cliente=${MASK} status=500`)
  expect(maskText('Número do contrato: 2023 1234 com erro')).toBe(`Número do contrato: ${MASK} com erro`)
  expect(maskText('Número do contrato:\nStatus: 500')).toBe('Número do contrato:\nStatus: 500')
  expect(maskText('{"erro":"Número do contrato inválido","codigo":12345}')).toBe('{"erro":"Número do contrato inválido","codigo":12345}')
  expect(JSON.parse(maskText('{"numeroDoContrato":12,"x":"\\"y\\""}'))).toEqual({ numeroDoContrato: MASK, x: '"y"' })
})

it('o nome entra como texto, sem lentidão com nomes longos e textos grandes', () => {
  setMaskFields(['a.*b(c)+', '(a+)+$', ...Array.from({ length: 48 }, (_, index) => `campo comprido de exemplo para medir o tempo ${index}`)])
  expect(maskText('axxbc: 1234567')).toBe('axxbc: 1234567')
  expect(maskText('a.*b(c)+')).toBe('a.*b(c)+')
  const started = performance.now()
  for (const piece of ['campo comprido de exemplo para medir o tempo 1: ', 'campo comprido de exemplo para medir o tempo 1: [', '"campo', '1 ', '<campo ', '?a=%', 'a'.repeat(50)]) maskText(piece.repeat(Math.ceil(300_000 / piece.length)))
  expect(performance.now() - started).toBeLessThan(5_000)
})

it('cobre o cartão com e sem espaços, e deixa números do mesmo tamanho', () => {
  for (const [start, size] of [['4', 16], ['4', 13], ['4', 19], ['51', 16], ['2221', 16], ['37', 15], ['36', 14], ['6011', 16], ['5067', 16], ['6062', 16]] as const) {
    const digits = card(start, size)
    for (const text of [digits, `Cartão ${digits}.`, `{"n":${digits}}`, `n=${digits}&x=1`, digits.replace(/(\d{4})(?=\d)/g, '$1 '), digits.replace(/(\d{4})(?=\d)/g, '$1-')]) {
      for (const safe of [maskText(text), maskBody(text)!]) {
        expect(safe, text).toContain(MASK)
        expect(safe.replace(/\D/g, ''), text).toBe(text.replace(/[\d -]{13,}/, '').replace(/\D/g, ''))
      }
    }
    // Um número maior e um decimal não são partidos.
    for (const text of [`9${digits}${digits}`, `0.${digits}`, `${digits}.5`]) expect(coversOnlyKnown(text), text).toBe(true)
    if (size !== 14) expect(maskText(`Pedido ${broken(digits)}`), digits).toBe(`Pedido ${broken(digits)}`)
  }
  const amex = card('37', 15)
  expect(maskText(`${amex.slice(0, 4)} ${amex.slice(4, 10)} ${amex.slice(10)}`)).toBe(MASK)
  const now = Date.now()
  for (let index = 0; index < 2_000; index++) {
    // Horário em milissegundos, código que começa pela data e número com outro começo.
    for (const text of [String(now + index * 7_919), `20261224${String(index).padStart(8, '0')}`, withLuhn(`1${random(14)}`)]) expect(maskText(text)).toBe(text)
  }
})
/** CPF e CNPJ também são números soltos: aqui só importa que o cartão não tenha partido o número. */
const coversOnlyKnown = (text: string) => maskText(text) === text

it('cobre o celular com DDD escrito de vários jeitos', () => {
  const [a, b] = [`9${random(4)}`, random(4)]
  for (const text of [`(11) ${a}-${b}`, `(11)${a}${b}`, `11 ${a}-${b}`, `11 ${a}${b}`, `11${a}${b}`, `+55 11 ${a}-${b}`, `+55(11)${a}-${b}`, `+5511${a}${b}`, `5511${a}${b}`, `(011) ${a}-${b}`, `11 9 ${a.slice(1)}-${b}`, `11-${a}-${b}`, `11.${a}.${b}`, `(11)\u00a0${a}-${b}`, `11 ${a.slice(0, 3)} ${a.slice(3)}${b[0]} ${b.slice(1)}`])
    for (const place of [text, `Ligue ${text}.`, `{"obs":"${text}"}`]) expect(maskText(place), place).toBe(place.replace(text, MASK))
  expect(maskBody(`{"contato":11${a}${b}}`)).toContain(MASK)
  expect(maskText(`https://a.test/?tel=%2B55%2011%20${a}-${b}`)).not.toContain(b)
  // DDD que não existe, sem o 9, dentro de um número maior, decimal e código que começa pela data.
  for (const text of [`20${a}${b}`, `11 3${random(3)}-${b}`, `7${random(1)}11${a}${b}1`, `0.11${a}${b}`, `11.${a}${b}`, `20261224${random(3)}`.replace(/^20261224/, '20101224'), `00000${random(6)}`])
    if (!/^\d{11}$/.test(text) || !isDocument(text)) expect(maskText(text), text).toBe(text)
})
const isDocument = (digits: string) => withMaskFields([], () => maskText(digits)) !== digits

it('telefone e celular contam também como parte do nome do campo', () => {
  const home = `3${random(3)}-${random(4)}`
  for (const text of [`{"telefone_contato":"${home}"`, `celularDoCliente=${home}&x=1`, `?celular2=${home}`, `<telefoneFixo>${home}</telefoneFixo>`, `Telefone fixo: (11) ${home}`, `"Telefone", valor: ${home}`]) {
    expect(maskText(text), text).not.toContain(home.slice(-4))
    expect(maskBody(text), text).not.toContain(home.slice(-4))
  }
  expect(maskText('No celular: a tela travou')).toBe('No celular: a tela travou')
})

it('o que já era coberto continua, mesmo com campos próprios', () => {
  setMaskFields(['matrícula'])
  const secret = `s${random(8)}`
  for (const text of [`{"senha":"${secret}"}`, `token=${secret}`, `Bearer ${secret}`, `${secret}@loja.test`, `<senha>${secret}</senha>`, `matrícula: 1 senha: ${secret}`, `<input name="token" value="${secret}">`]) expect(maskText(text), text).not.toContain(secret)
  const numbers = [random(4), random(4), random(4), random(4)]
  expect(maskText(numbers.join(' '))).toBe(MASK)
})

it('a regra vale no pedido à IA, na exportação, no envio, no aviso e na ponte da IDE', async () => {
  const store = newStore()
  store.saveSettings({ maskFields: ['matrícula'] })
  const request = { id: 1, method: 'POST', url: `https://a.test/x?matricula=${VALUE}`, type: 'fetch', status: 500, statusText: 'Erro', error: null, startedAt: '', durationMs: 1, requestHeaders: { 'x-matricula': VALUE }, requestBody: `{"matricula":${VALUE}}`, responseHeaders: {}, responseBody: `<matricula>${VALUE}</matricula>` }
  const full = { ...evidence, request, consoleErrors: [`Matrícula: ${VALUE}`], element: { selector: '#matricula', tag: 'span', text: VALUE, html: `<span id="matricula">${VALUE}</span>`, box: { x: 0, y: 0, width: 1, height: 1 }, styles: {} } }
  const bug = store.addBug({ evidence: full, images: [] }, { title: `Matrícula ${VALUE} recusada`, description: `Matrícula: ${VALUE}`, severity: 'media' })
  const outputs = {
    ia: buildPrompt(`matrícula ${VALUE}`, full, true),
    envio: JSON.stringify(bugReport(bug, true)),
    exportacao: readFileSync(exportBug(store, bug.id, mkdtempSync(join(tmpdir(), 'saida-')), true), 'utf8'),
    curl: JSON.stringify(maskRequest(request)),
    aviso: JSON.stringify(batchNotice({ passed: 0, failed: [`Matrícula ${VALUE}`], failedIds: [1] } as never)),
    aplicativo: JSON.stringify(maskEvidence({ ...evidence, app: { package: 'a', version: '1', activity: '', device: '', steps: [], crash: null, notice: null, element: { kind: 'campo', label: VALUE, className: '', resourceId: 'a:id/matricula', description: '', text: VALUE, locator: `text=${VALUE}`, xpath: `//*[@text="${VALUE}"]`, box: { x: 0, y: 0, width: 1, height: 1 } } } }).app),
  }
  const desk = { join: () => ({}), leave: () => {} }
  const ide = createIdeSession(store, {} as never, { bugChanged: () => {}, windowPosition: () => ({ x: 0, y: 0 }) }, desk as never, 'teste')
  const call = (name: string, args = {}) => ide.call(name, args, vi.fn())
  Object.assign(outputs, { ideBug: await call('ver_bug', { id: bug.id }), ideLista: await call('listar_bugs') })
  for (const [name, text] of Object.entries(outputs)) {
    expect(text, name).toContain(MASK)
    expect(text, name).not.toContain(VALUE)
  }
  // Desligado, nada é coberto.
  store.saveSettings({ mask: false })
  expect(await call('ver_bug', { id: bug.id })).toContain(VALUE)
  store.close()
  // Quem abre o banco de novo já sai com a lista.
  setMaskFields([])
  expect(maskText(`Matrícula: ${VALUE}`)).toContain(VALUE)
})

it('o texto de teste usa outra lista só enquanto calcula', () => {
  const text = `{"matricula":"${VALUE}"}`
  setMaskFields(['contrato'])
  expect(withMaskFields(['matrícula'], () => maskText(text))).toBe(`{"matricula":"${MASK}"}`)
  expect(maskText(text)).toBe(text)
  expect(() => withMaskFields(['matrícula'], () => { throw new Error('x') })).toThrow('x')
  expect(maskText(`contrato: ${VALUE}`)).toBe(`contrato: ${MASK}`)
})

it('importar um perfil só acrescenta campos', () => {
  const [source, target] = [newStore(), newStore()]
  source.saveSettings({ maskFields: ['MATRICULA', 'contrato', 'id'] })
  target.saveSettings({ maskFields: ['matrícula', 'apelido'] })
  const read = () => importProfile(target, exportProfile(source)).settings
  expect(read().maskFields).toEqual(['matrícula', 'apelido', 'contrato'])
  source.saveSettings({ maskFields: [] })
  expect(read().maskFields).toEqual(['matrícula', 'apelido'])
  // Com a lista cheia, os daqui ficam.
  const mine = Array.from({ length: MAX_MASK_FIELDS }, (_, index) => `campo ${index}`)
  target.saveSettings({ maskFields: mine })
  source.saveSettings({ maskFields: ['outro campo'] })
  expect(read().maskFields).toEqual(mine)
  source.saveSettings({ maskFields: ['outro campo', 'CAMPO 1', 'contrato'] })
  expect(importProfile(target, exportProfile(source)).summary.maskLeft).toBe(2)
  source.close()
  target.close()
})

it('a coluna de uma tabela com o nome só no cabeçalho sai coberta, também no relatório', () => {
  setMaskFields(['matrícula'])
  expect(maskText(`Exemplos:\n  | nome | matricula |\n  | Ana | ${VALUE} |\n  | Bia | ${VALUE} |\nEntão vejo "Ana"`)).toBe(`Exemplos:\n  | nome | matricula |\n  | Ana | ${MASK} |\n  | Bia | ${MASK} |\nEntão vejo "Ana"`)
  expect(maskText('| matricula | nota |\n|---|---|')).toBe('| matricula | nota |\n|---|---|')
  const test = { id: 1, feature: 'Escola', name: 'Buscar', viewport: null, lastRun: null, steps: [{ action: 'ver-texto', value: '<matricula>' }], examples: { columns: ['nome', 'matricula'], rows: [['Ana', VALUE]] } } as unknown as TestCase
  expect(testReport([test], true)).toContain(`<td>Ana</td><td>${MASK}</td>`)
  expect(testReport([test], false)).toContain(VALUE)
})

it('cobre o valor em uma frase, com separadores e com o nome em outro par', () => {
  setMaskFields(['matrícula', 'apelido'])
  for (const text of [`A matrícula é ${VALUE}`, `{"value":"${VALUE}","name":"matricula"} enviado`, `{\\"valor\\":\\"${VALUE}\\",\\"campo\\":\\"matricula\\"}`, `name=matricula&value=${VALUE}`, `x=1&value=${VALUE}&name=matr%C3%ADcula`]) expect(maskText(text), text).not.toContain(VALUE)
  for (const text of ['apelido: Ana;Segredo', 'apelido: Ana & Segredo', 'apelido=Ana|Segredo']) expect(maskText(text), text).not.toContain('Segredo')
  expect(maskText('apelido=Ana; tela=login')).toBe(`apelido=${MASK}; tela=login`)
  expect(maskText('apelido=; tela=login')).toBe('apelido=; tela=login')
})

it('o nome não vale montado com duas palavras nem, se é curto, no meio de outra', () => {
  setMaskFields(['rota', 'cor', 'matrícula'])
  for (const text of ['erro tamanho: 123456', 'código do socorro: 4411']) expect(maskText(text)).toBe(text)
  for (const text of [`numRota: ${VALUE}`, `num_rota=${VALUE}`, `codmatriculaaluno=${VALUE}`, `Rota: ${VALUE}`]) expect(maskText(text), text).not.toContain(VALUE)
})

it('onze dígitos depois de "pedido" ou "protocolo" continuam legíveis, e depois de "celular" não', () => {
  const digits = `219${random(8)}`.replace(/^2190/, '2198')
  const shown = isCpf(digits) ? expect.any(String) : expect.stringContaining(digits)
  for (const text of [`Pedido ${digits}`, `/pedidos/${digits}/itens`, `protocolo nº ${digits}`, `"numero_pedido": "${digits}"`]) expect(maskText(text), text).toEqual(shown)
  expect(maskBody(`{"pedido":"${digits}","contato":"${digits}"}`)).toContain(`"contato": "${MASK}"`)
  expect(maskBody(`{"pedido":"${digits}"}`)).toEqual(shown)
  for (const text of [`celular ${digits}`, `Fale com ${digits}`, `Pedido 21 9${digits.slice(3, 7)}-${digits.slice(7)}`]) expect(maskText(text), text).not.toContain(digits.slice(3, 7))
})

it('três dígitos depois de um cartão ficam, e um texto repetitivo não trava', () => {
  expect(maskText(`pago ${card().replace(/(.{4})(?!$)/g, '$1 ')} 200`)).toMatch(/^pago \[mascarado\]( 200)?$/)
  const plain = card('55').replace(/(.{4})(?!$)/g, '$1 ')
  expect(maskText(`pago ${plain} 200`)).toBe(`pago ${MASK} 200`)
  const started = performance.now()
  maskText('celular'.repeat(30_000))
  expect(performance.now() - started).toBeLessThan(3000)
})
