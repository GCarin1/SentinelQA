import { randomBytes, randomInt } from 'node:crypto'
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { ErrorLog } from '../src/main/diagnostic'
import { cleanMessage, cleanStack, diagnosticText, vocabulary } from '../src/shared/diagnostic'

// O próprio código do aplicativo faz o papel do arquivo compilado.
const code = ['projects', 'index', 'vault', 'store', 'automation', 'project-files', 'http'].map((name) => readFileSync(join(__dirname, `../src/main/${name}.ts`), 'utf8')).join('\n')
const word = () => Array.from(randomBytes(9), (byte) => String.fromCharCode(97 + (byte % 26))).join('')
const secret = () => `${word()}${randomInt(1000, 9999)}!${word().toUpperCase()}`
const cpf = () => {
  const digits = Array.from({ length: 9 }, () => randomInt(10))
  for (const size of [10, 11]) digits.push(((digits.reduce((sum, digit, at) => sum + digit * (size - at), 0) * 10) % 11) % 10)
  return digits.join('')
}
const newLog = (names: () => string[] = () => []) => {
  const dir = mkdtempSync(join(tmpdir(), 'erros-'))
  writeFileSync(join(dir, 'codigo.js'), code)
  const file = join(dir, 'erros.log')
  return { file, log: new ErrorLog(file, { code: join(dir, 'codigo.js'), names }) }
}

it('nada do que a pessoa escreveu chega ao arquivo', () => {
  const { file, log } = newLog()
  const [person, project, password, host] = [word(), word(), secret(), `${word()}.${word()}.test`]
  const document = cpf()
  const dotted = document.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  const spaced = document.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1 $2 $3 $4')
  const mail = `${person}@${host}`
  const samples = [
    `O projeto em C:\\Users\\${person} ${project}\\${project} não abriu, e o aplicativo mostra os testes deste computador.`,
    `O projeto em /home/${person}/${project} não abriu.`,
    `ENOENT: no such file or directory, open '/home/${person}/${project}.json'`,
    `net::ERR_CONNECTION_REFUSED at https://${host}/${person}?senha=${password}`,
    `${project}: escolha uma cor da lista.`,
    `Preencha o dado ${project} em Testes, na parte Dados.`,
    `${project}.docx passa de 20 MB. Divida o arquivo.`,
    `O teste "${project} ${person}" não existe mais.`,
    `O teste “${project}” e o '${person}' e o \`${password}\``,
    `aspas "abertas ${project} ${person}`,
    `${mail} ${document} ${dotted} ${spaced} ${password} senha: ${password}`,
    `Senha ${password} de ${person.toUpperCase()} em ${host}:8080/${project}`,
    `${project}-${person}_${project} (${person}) [${project}], ${person};${project}`,
    `linha\nseguinte ${project}\n    at ${person} (/home/${person}/${project}.js:1:2)\n    at ${person} (https://${host}/index.js:3:4)`,
  ]
  samples.forEach((text, index) => log.add(`parte ${index}`, Object.assign(new Error(text), { stack: `Error: ${text}\n    at Projects.open (C:\\Users\\${person} ${project}\\resources\\app.asar\\out\\main\\index.js:10:20)\n    at ${project} (/opt/${person}/main/index.js:5:6)` })))
  log.add('texto', `${person} ${project}`)
  const text = readFileSync(file, 'utf8')
  expect(log.entries()).toHaveLength(samples.length + 1)
  for (const value of [person, project, password, host, mail, document, dotted, spaced, document.slice(0, 5), password.slice(-9)]) expect(text.toLowerCase(), value).not.toContain(value.toLowerCase())
  // O que explica o erro continua.
  expect(text).toContain('O projeto em <pasta>')
  expect(text).toContain('ENOENT: no such file or directory, open <pasta>')
  expect(text).toContain('net::ERR_CONNECTION_REFUSED at <endereço>')
  expect(text).toContain('O teste <texto> não existe mais.')
  expect(log.entries()[0]!.stack).toEqual(['Projects.open (index.js:10:20)', '(index.js:5:6)'])
})

it('um nome feito de palavras comuns também sai, quando está guardado', () => {
  const words = vocabulary(code)
  const names = ['Abrir o teste', 'senha', 'Função']
  expect(cleanMessage('O projeto abrir  o teste não abriu.', names, words)).toBe('O projeto <nome> não abriu.')
  expect(cleanMessage('Dê um nome ao dado Função.'.normalize('NFD'), names, words)).toBe('Dê um nome ao dado <nome>.')
  expect(cleanMessage('O projeto não abriu.', ['', ' ', 'o'], words)).toBe('O projeto não abriu.')
  expect(cleanMessage('.*', ['.*', '(['], words)).not.toContain('.*')
})

it('a pilha só leva funções e arquivos do aplicativo', () => {
  const words = vocabulary(code)
  expect(cleanStack('Error: x\n    at async Projects.open (file:///C:/a/index-AbCd1234.js:1:2)\n    at node:internal/process/task_queues:95:5\n    at eval (eval at evaluate (:1:1), <anonymous>:1:1)\n    at ana.js:3:4', words)).toEqual(['Projects.open (index-AbCd1234.js:1:2)', '(node:internal/process/task_queues:95:5)', '(<pasta>:?)', '(<pasta>:?)'])
  expect(cleanStack(`Error\n${'    at open (/a/index.js:1:1)\n'.repeat(40)}`, words)).toHaveLength(12)
})

it('o arquivo tem tamanho limitado, junta repetições e aceita estar danificado', () => {
  const { file, log } = newLog()
  const start = Date.now()
  for (let index = 0; index < 400; index++) log.add(`parte ${index}`, Object.assign(new Error('O projeto não abriu. '.repeat(5_000)), { stack: `Error\n${'    at Projects.open (/a/index.js:1:1)\n'.repeat(500)}` }), new Date(start + index))
  expect(log.entries()).toHaveLength(50)
  expect(log.entries().at(-1)!.place).toBe('parte 399')
  expect(statSync(file).size).toBeLessThanOrEqual(64 * 1024)
  log.add('parte 399', new Error('O projeto não abriu. '.repeat(5_000)), new Date(start + 500))
  expect(log.entries().at(-2)!.place).toBe('parte 398')
  writeFileSync(file, `lixo\n{"at":1}\n${JSON.stringify({ at: new Date().toISOString(), place: 'a', message: 'b', stack: [] })}\n`)
  expect(log.entries()).toHaveLength(1)
  expect(() => new ErrorLog(join(file, 'nada', 'erros.log'), { code: '', names: () => { throw new Error('banco fechado') } }).add('x', new Error('y'))).not.toThrow()
})

it('o diagnóstico tem só a lista combinada', () => {
  const at = new Date(2026, 11, 24, 10, 0, 0)
  const info = { now: at, version: '1.2.3', testVersion: false, beta: true, system: 'win32 10.0, x64', memory: { total: '16 GB', free: '5 GB' }, language: 'pt-BR', window: { width: 1440, height: 900 }, theme: 'proprio' as const, tests: 12, bugs: 3, connections: [{ name: 'Claude', state: 'pronto' as const, detail: `https://${word()}.test` }], errors: [] }
  expect(diagnosticText(info)).toBe(
    'Diagnóstico do SentinelQA\nGerado em 24/12/2026, 10:00:00\n\nVersão: 1.2.3, estável\nVersões oferecidas: também as de teste\nSistema: win32 10.0, x64\nMemória: 16 GB, com 5 GB livres\nIdioma: pt-BR\nJanela: 1440 x 900\nTema: próprio\nTestes: 12\nBugs: 3\n\nConexões de IA\n  Claude: conectada\n\nNenhum erro registrado.\n',
  )
  expect(diagnosticText({ ...info, errors: [{ at: at.toISOString(), place: 'openProject', message: 'O projeto não abriu.', stack: ['(index.js:1:2)'] }] })).toContain('Últimos erros: 1\n\n24/12/2026, 10:00:00, openProject\n  O projeto não abriu.\n    (index.js:1:2)')
})
