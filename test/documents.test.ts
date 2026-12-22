import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { expect, it } from 'vitest'
import { exportTest } from '../src/main/exporter'
import { exportProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { documentsIn, isCnpj, withoutDocuments } from '../src/shared/documents'
import { maskText } from '../src/shared/mask'
import { testReport } from '../src/shared/report'
import { startsClean } from '../src/shared/session'
import { toGherkin, toPlaywright, type Step } from '../src/shared/steps'

const CPF = '529.982.247-25'
const CNPJ = '11222333000181'
const field = (name: string) => ({ label: name, selectors: [`input[name="${name}"]`] })
const steps: Step[] = [
  { action: 'abrir', url: 'https://loja.exemplo/entrar' },
  { action: 'preencher', target: field('cpf-cnpj'), value: CNPJ },
  { action: 'preencher', target: field('senha'), value: 'abc', secret: true },
  { action: 'clicar', target: { label: `Empresa ${CNPJ}`, selectors: [`#tab-${CNPJ}`] } },
  { action: 'preencher', target: field('responsavel'), value: CPF },
  { action: 'ver-texto', value: `Empresa ${CNPJ}, pedido 12345678901` },
]
const saved = { feature: 'Acesso', name: 'Entrar', steps, viewport: null }

it('reconhece documentos pelos dígitos, com e sem pontuação e com letras', () => {
  expect(isCnpj('12ABC34501DE35')).toBe(true)
  expect(isCnpj('11222333000182')).toBe(false)
  expect(documentsIn(`${CPF} 11.222.333/0001-81 ${CNPJ} 12.ABC.345/01DE-35 12345678901 11111111111`)).toEqual([CPF, '11.222.333/0001-81', '12.ABC.345/01DE-35', CNPJ])
  expect(maskText(`doc ${CNPJ} e 12.ABC.345/01DE-35`)).toBe('doc [mascarado] e [mascarado]')
})

it('troca o documento por um nome no Gherkin e no código, sem mudar o teste', () => {
  const { test, names } = withoutDocuments(saved)
  expect(names).toEqual(['CNPJ_DE_TESTE', 'CPF_DE_TESTE'])
  const gherkin = toGherkin(test)
  expect(gherkin).toContain('preencho "cpf-cnpj" com "<CNPJ_DE_TESTE>"')
  expect(gherkin).toContain('vejo o texto "Empresa <CNPJ_DE_TESTE>, pedido 12345678901"')
  const code = toPlaywright(test, names)
  expect(code).toContain('.fill((process.env["CNPJ_DE_TESTE"] ?? \'\'))')
  expect(code).toContain('page.locator("#tab-" + (process.env["CNPJ_DE_TESTE"] ?? \'\'))')
  expect(gherkin + code).not.toMatch(/11222333000181|529\.982/)
  expect(saved.steps[1]).toMatchObject({ value: CNPJ })
})

it('num campo de documento, o valor é protegido mesmo com dígitos errados, e um nome de dado fica', () => {
  const fill = (name: string, value: string) => withoutDocuments({ steps: [{ action: 'preencher', target: field(name), value }] as Step[] }).test.steps[0]
  expect(fill('CPF do titular', '123.456.789-00')).toMatchObject({ value: '<CPF_DE_TESTE>' })
  expect(fill('cnpj', '05000005000138')).toMatchObject({ value: '<CNPJ_DE_TESTE>' })
  expect(fill('cpf', '<cpf do ambiente>')).toMatchObject({ value: '<cpf do ambiente>' })
  expect(fill('telefone', '123456789')).toMatchObject({ value: '123456789' })
})

it('protege exemplos e métodos com o mesmo nome no teste e no arquivo comum', () => {
  const method = { name: 'Entrar', params: ['cpf'], steps: [{ action: 'preencher', target: field('cnpj'), value: CNPJ }] as Extract<Step, { action: 'preencher' }>[] }
  const { test, methods, names } = withoutDocuments(
    { steps: [{ action: 'usar', method: 'Entrar', values: { cpf: '<cpf>' } }] as Step[], examples: { columns: ['cpf'], rows: [[CPF], ['11144477735']] } },
    [method],
  )
  expect(names).toEqual(['CNPJ_DE_TESTE', 'CPF_DE_TESTE', 'CPF_DE_TESTE_2'])
  expect(methods[0]!.steps[0]).toMatchObject({ value: '<CNPJ_DE_TESTE>' })
  expect(test.examples!.rows).toEqual([['<CPF_DE_TESTE>'], ['<CPF_DE_TESTE_2>']])
  expect(toPlaywright({ ...test, feature: 'a', name: 'b', viewport: null }, names, methods)).toContain('{"cpf":(process.env["CPF_DE_TESTE"] ?? \'\')}')
})

it('a exportação e o relatório seguem o mascaramento, e o perfil leva o teste que roda', () => {
  const dir = mkdtempSync(join(tmpdir(), 'documentos-'))
  const store = new Store(join(dir, 'dados'))
  const { id } = store.addTest({ ...saved, folder: 'Loja/Acesso', session: 'atual' })
  const read = () => {
    const file = exportTest(store, id, dir)
    return readFileSync(file, 'utf8') + readFileSync(file.replace('.feature', '.spec.ts'), 'utf8')
  }
  expect(read()).not.toMatch(/11222333000181|529\.982/)
  expect(testReport(store.tests(), true)).not.toMatch(/11222333000181|529\.982/)
  const files = unzipSync(exportProfile(store))
  const text = (end: string) => strFromU8(Object.entries(files).find(([name]) => name.endsWith(end))![1])
  expect(text('.feature') + text('.spec.ts')).not.toContain(CNPJ)
  expect(text('perfil.json')).toContain(CNPJ)
  expect(JSON.parse(text('perfil.json')).testes[0]).toMatchObject({ folder: 'Loja/Acesso', session: 'atual' })
  store.saveSettings({ mask: false })
  expect(read()).toContain(CNPJ)
  store.close()
})

it('só o teste que faz login começa em sessão limpa, e a escolha da pessoa vale mais', () => {
  expect(startsClean('', steps)).toBe(true)
  expect(startsClean('atual', steps)).toBe(false)
  expect(startsClean('', steps.slice(0, 2))).toBe(false)
  expect(startsClean('limpa', [])).toBe(true)
  const change = [...steps, { action: 'preencher', target: field('nova senha'), value: 'x', secret: true } as Step]
  expect(startsClean('', change)).toBe(false)
})
