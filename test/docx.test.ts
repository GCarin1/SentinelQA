import { strToU8, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { docxToText } from '../src/main/docx'

const styles = `<w:styles>
<w:style w:type="paragraph" w:styleId="Ttulo2"><w:name w:val="heading 2"/></w:style>
<w:style w:type="paragraph" w:styleId="Titre"><w:name w:val="Title"/></w:style>
<w:style w:type="paragraph" w:styleId="Marcada"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:numId w:val="2"/></w:numPr></w:pPr></w:style></w:styles>`
const docx = (body: string) => zipSync({ 'word/document.xml': strToU8(`<w:document><w:body>${body}</w:body></w:document>`), 'word/styles.xml': strToU8(styles) })
const p = (text: string, properties = '') => `<w:p><w:pPr>${properties}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
const item = (text: string, level: number) => p(text, `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="1"/></w:numPr>`)

it('mantém títulos, listas e tabelas', () => {
  const cell = (text: string) => `<w:tc>${p(text)}</w:tc>`
  const body = [
    p('Login', '<w:pStyle w:val="Titre"/>'),
    p('Regras', '<w:pStyle w:val="Ttulo2"/>'),
    item('Senha com 8 &lt; n &amp; n &lt; 64', 0),
    item('Bloqueia na 3&#170; tentativa', 1),
    p('Pede motivo', '<w:pStyle w:val="Marcada"/>'),
    '<w:p/>',
    `<w:tbl><w:tr>${cell('Perfil')}${cell('Aprova')}</w:tr><w:tr>${cell('Gerente')}${cell('Sim | até 10 mil')}</w:tr></w:tbl>`,
    p('Fim'),
  ].join('')
  expect(docxToText(docx(body)).split('\n')).toEqual([
    '# Login', '', '## Regras', '', '- Senha com 8 < n & n < 64', '  - Bloqueia na 3ª tentativa', '- Pede motivo', '',
    '| Perfil | Aprova |', '| --- | --- |', '| Gerente | Sim \\| até 10 mil |', '', 'Fim',
  ])
})

it('junta trechos do mesmo parágrafo e ignora texto excluído e repetido', () => {
  const body = `<w:p><w:r><w:t>Valor </w:t></w:r><w:del><w:r><w:delText>antigo</w:delText></w:r></w:del><w:ins><w:r><w:t>novo</w:t><w:br/><w:t>linha 2</w:t></w:r></w:ins>
<w:r><w:instrText>PAGE</w:instrText></w:r></w:p><w:p><w:r><mc:AlternateContent><mc:Choice><w:t>Caixa</w:t></mc:Choice><mc:Fallback><w:t>Caixa</w:t></mc:Fallback></mc:AlternateContent></w:r></w:p>`
  expect(docxToText(docx(body))).toBe('Valor novo\nlinha 2\n\nCaixa')
})

it('explica o que não consegue ler', () => {
  expect(() => docxToText(strToU8('não é zip'))).toThrow('não é um documento do Word válido')
  expect(() => docxToText(zipSync({ 'outro.txt': strToU8('x') }))).toThrow('não é um documento do Word válido')
  expect(() => docxToText(docx('<w:p/>'))).toThrow('não tem texto')
})
