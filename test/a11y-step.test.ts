import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { toStep } from '../src/main/agents/protocol'
import { ExternalBrowser } from '../src/main/browsers/external'
import { testCase } from '../src/main/checks'
import { Driver } from '../src/main/driver'
import { ProjectFolder } from '../src/main/project-files'
import { standardOf, toFound, wcagTags, type RawIssue } from '../src/shared/accessibility'
import { checkSteps } from '../src/shared/editing'
import {
  acceptedNow,
  checkAccepted,
  countProblems,
  judge,
  mergeProblems,
  spotsOf,
  problemBugText,
  problemsMessage,
  type Accepted,
  type Found,
  type Problem,
  type ProblemLevel,
} from '../src/shared/problems'
import { markOf, placeOf } from '../src/shared/accepted'
import type { ProjectContent, ProjectTest } from '../src/shared/project'
import type { ScreenElement } from '../src/shared/screens'
import { ACCESSIBILITY_CODE, describeStep, toPlaywright, type LeafStep, type Step } from '../src/shared/steps'
import { bugFromProblem } from '../src/shared/test-bug'
import { chrome } from './chrome'

process.env['SENTINELQA_CHROME'] ??= chrome ?? ''

const TODAY = '2026-12-23'
const found = (rule: string, level: ProblemLevel, places: string[]): Found => ({
  kind: 'acessibilidade',
  rule,
  standard: 'WCAG 1.1.1, nível A',
  level,
  title: `Título de ${rule}`,
  why: `Porque ${rule}`,
  elements: places.map((place) => ({ place, evidence: `<i id="${place}">`, fix: `Corrigir ${rule}` })),
})
const accept = (rule: string, elements: string[], more: Partial<Accepted> = {}): Accepted => ({ rule, title: rule, elements, reason: 'Conhecido', by: 'Ana', at: '2026-12-01', ...more })
const view = (problems: Omit<Problem, 'step' | 'part'>[]) => problems.map(({ rule, state, total, elements }) => ({ rule, state, total, places: elements.map(({ place }) => place) }))
const problem = (more: Partial<Problem> = {}): Problem => ({ ...judge([found('image-alt', 'critico', ['#a'])], 'serio', [], TODAY)[0]!, step: 1, ...more })
const many = (count: number, prefix = '#e') => Array.from({ length: count }, (_, index) => `${prefix}${index}`)

describe('o que derruba o teste', () => {
  it('um aceite vale para a regra e o elemento, e um elemento novo falha à parte', () => {
    const result = judge([found('image-alt', 'critico', ['#a', '#b']), found('label', 'critico', ['#a'])], 'serio', [accept('image-alt', ['#a'])], TODAY)
    expect(view(result)).toEqual([
      { rule: 'image-alt', state: 'falha', total: 1, places: ['#b'] },
      { rule: 'image-alt', state: 'aceito', total: 1, places: ['#a'] },
      { rule: 'label', state: 'falha', total: 1, places: ['#a'] },
    ])
    expect(result[0]!.accepted).toBeUndefined()
    expect(result[1]!.accepted).toMatchObject({ reason: 'Conhecido', by: 'Ana' })
  })

  it('a validade inclui o último dia, e vencida volta a falhar mostrando o aceite', () => {
    const run = (until: string) => judge([found('image-alt', 'critico', ['#a'])], 'serio', [accept('image-alt', ['#a'], { until })], TODAY)
    expect(run(TODAY)).toMatchObject([{ state: 'aceito', accepted: { until: TODAY } }])
    expect(run('2026-12-22')).toMatchObject([{ state: 'falha', accepted: { until: '2026-12-22', reason: 'Conhecido' } }])
  })

  it('um aceite vencido não explica a falha de um elemento que ele nunca cobriu', () => {
    const [first] = judge([found('image-alt', 'critico', ['#a', '#novo'])], 'serio', [accept('image-alt', ['#a'], { until: '2026-01-01' })], TODAY)
    expect(first).toMatchObject({ state: 'falha', total: 2 })
    expect(first!.accepted).toBeUndefined()
  })

  it('dois aceites da mesma regra não repetem nem perdem elemento', () => {
    const result = judge([found('image-alt', 'critico', ['#a', '#b', '#c'])], 'serio', [accept('image-alt', ['#a', '#b']), accept('image-alt', ['#b', '#c'], { by: 'Bia' })], TODAY)
    expect(result.every(({ state }) => state === 'aceito')).toBe(true)
    expect(result.flatMap(({ elements }) => elements.map(({ place }) => place)).sort()).toEqual(['#a', '#b', '#c'])
  })

  it('abaixo da gravidade escolhida aparece sem falhar, e o pior vem primeiro', () => {
    const list = [found('d', 'leve', ['#d']), found('c', 'moderado', ['#c']), found('b', 'serio', ['#b']), found('a', 'critico', ['#a'])]
    const states = (minimum: ProblemLevel) => judge(list, minimum, [], TODAY).map(({ rule, state }) => `${rule}:${state}`)
    expect(states('serio')).toEqual(['a:falha', 'b:falha', 'c:abaixo', 'd:abaixo'])
    expect(states('critico')).toEqual(['a:falha', 'b:abaixo', 'c:abaixo', 'd:abaixo'])
    expect(states('leve')).toEqual(['a:falha', 'b:falha', 'c:falha', 'd:falha'])
    expect(problemsMessage(judge(list.slice(0, 2), 'serio', [], TODAY), 'serio')).toBeNull()
    expect(judge([], 'leve', [accept('a', ['#a'])], TODAY)).toEqual([])
  })

  it('com mais de 50 elementos mostra 50, conta todos e aceitar vale para todos', () => {
    const [first] = judge([found('image-alt', 'critico', many(73))], 'serio', [], TODAY)
    expect(first!.elements).toHaveLength(50)
    expect(first!.total).toBe(73)
    expect(spotsOf(first!).map(({ place }) => place)).toEqual(many(73))
    const added = accept('image-alt', spotsOf(first!).map(({ place }) => place))
    expect(acceptedNow(first!, [added], TODAY)).toBe(true)
    expect(view(judge([found('image-alt', 'critico', many(73))], 'serio', [added], TODAY))).toMatchObject([{ state: 'aceito', total: 73 }])
    const [few] = judge([found('image-alt', 'critico', many(50))], 'serio', [], TODAY)
    expect(few!.rest).toBeUndefined()
  })

  describe('o aceite acompanha o elemento, e nunca um novo', () => {
    const at = (list: [string, string][]): Found => ({ ...found('image-alt', 'critico', []), elements: list.map(([place, mark]) => ({ place, mark, evidence: '', fix: '' })) })
    const run = (list: [string, string][], ...known: [string, string][][]) =>
      judge([at(list)], 'serio', known.map((items, index) => accept('image-alt', items.map(([place]) => place), { marks: items.map(([, mark]) => mark), reason: `Aceite ${index}` })), TODAY)
        .map(({ state, elements }) => `${state}:${elements.map(({ place }) => place)}`)

    it.each<[string, [string, string][], [string, string][], string[]]>([
      ['outro elemento parecido chega e muda o endereço', [['img[src="0"]', 'm0'], ['img[src="1"]', 'm1']], [['img', 'm0']], ['falha:img[src="1"]', 'aceito:img[src="0"]']],
      ['um novo toma o endereço do aceito', [['li:nth-child(1) > img', 'novo'], ['li:nth-child(2) > img', 'm0']], [['li:nth-child(1) > img', 'm0']], ['falha:li:nth-child(1) > img', 'aceito:li:nth-child(2) > img']],
      ['a única imagem foi trocada', [['img', 'outra']], [['img', 'm0']], ['falha:img']],
      ['duas cópias iguais, e só uma aceita', [['li:nth-child(1)', 'm'], ['li:nth-child(2)', 'm']], [['li', 'm']], ['falha:li:nth-child(1),li:nth-child(2)']],
      ['uma cópia igual em outro lugar', [['#a > button', 'm'], ['#b > button', 'm']], [['#a > button', 'm']], ['falha:#b > button', 'aceito:#a > button']],
      ['o texto muda em um endereço preciso', [['#preco', 'novo']], [['#preco', 'velho']], ['aceito:#preco']],
      ['a página muda de tema', [['html', 'novo']], [['html', 'velho']], ['aceito:html']],
      ['dois com o mesmo endereço e a mesma marca', [['input', 'm'], ['input', 'm']], [['input', 'm'], ['input', 'm']], ['aceito:input,input']],
    ])('%s', (_, page, known, expected) => expect(run(page, known)).toEqual(expected))

    it('o mesmo elemento em dois aceites não abre lugar para outro', () => {
      expect(run([['#a', 'm'], ['#b', 'm']], [['#a', 'm']], [['#a', 'm'], ['#c', 'x']])).toEqual(['falha:#b', 'aceito:#a'])
    })

    it('um problema novo pode ser aceito mesmo igual a um já aceito', () => {
      const old = accept('image-alt', ['#a > button'], { marks: ['m'] })
      const [fresh] = judge([at([['#a > button', 'm'], ['#b > button', 'm']])], 'serio', [old], TODAY)
      expect(acceptedNow(fresh!, [old], TODAY)).toBe(false)
      expect(acceptedNow(fresh!, [old, accept('image-alt', ['#b > button'], { marks: ['m'] })], TODAY)).toBe(true)
    })

    it('com exemplos, aceitar o resultado junto vale para todas as linhas', () => {
      const rows = [at([['img', 'um']]), at([['img', 'dois']])]
      const [all] = mergeProblems(rows.map((row) => judge([row], 'serio', [], TODAY).map((item) => ({ ...item, step: 1 }))))
      expect(all!.total).toBe(2)
      const known = accept('image-alt', spotsOf(all!).map(({ place }) => place), { marks: spotsOf(all!).map(({ mark = '' }) => mark) })
      for (const row of rows) expect(judge([row], 'serio', [known], TODAY).map(({ state }) => state)).toEqual(['aceito'])
    })

    it('o que está digitado não vai para o endereço nem para a marca', () => {
      const typed = randomUUID()
      expect(placeOf([`#f > input[type="password"][value="${typed}\\"]"]`])).toBe('#f > input[type="password"]')
      expect(markOf(`<input name="s" value="${typed}">`)).toBe(markOf('<input name="s" value="">'))
      expect(markOf('<img src="/a.png" xmlns="alvo-0">')).toBe(markOf('<img src="/a.png">'))
    })
  })

  it('a mensagem diz quantos problemas e elementos, e só cita os três primeiros', () => {
    expect(problemsMessage([{ state: 'falha', title: 'Um', total: 1 }], 'serio')).toBe('1 problema de acessibilidade de gravidade séria ou pior, em 1 elemento: Um.')
    const list = ['A', 'B', 'C', 'D', 'E'].map((title) => ({ state: 'falha' as const, title, total: 2 }))
    expect(problemsMessage([...list, { state: 'aceito', title: 'Z', total: 9 }], 'leve')).toBe('5 problemas de acessibilidade de qualquer gravidade, em 10 elementos: A; B; C e mais 2.')
    expect(problemsMessage([{ state: 'abaixo', title: 'x', total: 1 }], 'critico')).toBeNull()
  })

  it('o aceite de agora só vale quando cobre todos os elementos e não venceu', () => {
    const [first] = judge([found('image-alt', 'critico', ['#a', '#b'])], 'serio', [], TODAY)
    expect(acceptedNow(first!, [accept('image-alt', ['#a'])], TODAY)).toBe(false)
    expect(acceptedNow(first!, [accept('label', ['#a', '#b'])], TODAY)).toBe(false)
    expect(acceptedNow(first!, [accept('image-alt', ['#a', '#b'], { until: '2026-12-22' })], TODAY)).toBe(false)
    expect(acceptedNow(first!, [accept('image-alt', ['#a']), accept('image-alt', ['#b'], { by: 'Bia' })], TODAY)).toBe(true)
    expect(acceptedNow(first!, undefined, TODAY)).toBe(false)
  })

  it('juntar as linhas de exemplo não repete elemento, e separa passos e estados', () => {
    const round = (places: string[], step = 1) => judge([found('image-alt', 'critico', places)], 'serio', [], TODAY).map((item) => ({ ...item, step }))
    const merged = mergeProblems([round(['#a', '#b']), round(['#b', '#c']), round(['#a'], 3)])
    expect(merged.map(({ step, total, elements }) => [step, total, elements.map(({ place }) => place)])).toEqual([
      [1, 3, ['#a', '#b', '#c']],
      [3, 1, ['#a']],
    ])
    const [big] = mergeProblems([round(many(40)), round(many(40, '#f'))])
    expect([big!.total, big!.elements.length, spotsOf(big!).map(({ place }) => place).length]).toEqual([80, 50, 80])
    const flows = mergeProblems([[problem({ part: 0 })], [problem({ part: 1 })], [problem({ part: 0, state: 'aceito' })]])
    expect(flows).toHaveLength(3)
  })

  it('aceitar exige motivo, nome e datas que existem, e a validade não pode ter passado', () => {
    const base = accept('image-alt', ['#a'])
    expect(() => checkAccepted({ ...base, reason: '   ' })).toThrow('Escreva o motivo.')
    expect(() => checkAccepted({ ...base, by: ' ' })).toThrow('Informe quem aceita.')
    expect(() => checkAccepted({ ...base, elements: [] })).toThrow()
    expect(() => checkAccepted({ ...base, until: '2026-13-01' })).toThrow('A data não é válida.')
    expect(() => checkAccepted({ ...base, at: '01/12/2026' })).toThrow('A data não é válida.')
    expect(() => checkAccepted({ ...base, until: '2026-12-22' }, TODAY)).toThrow('A validade já passou')
    expect(checkAccepted({ ...base, reason: ' Motivo ', by: ' Ana ', until: TODAY }, TODAY)).toEqual({ ...base, reason: 'Motivo', by: 'Ana', until: TODAY })
    expect('until' in checkAccepted(base)).toBe(false)
  })

  it('a contagem olha só os testes que passaram por uma verificação', () => {
    const run = (problems: Problem[]) => ({ problems, checked: [{ kind: 'acessibilidade' as const, step: 1 }] })
    const count = countProblems('acessibilidade', [
      { id: 1, name: 'Falha', lastRun: run([problem(), problem({ rule: 'x', level: 'serio', state: 'abaixo' })]) },
      { id: 2, name: 'Só aceito', lastRun: run([problem({ state: 'aceito' })]) },
      { id: 3, name: 'Limpo', lastRun: run([]) },
      { id: 4, name: 'Sem o passo', lastRun: {} },
      { id: 5, name: 'Nunca rodou', lastRun: null },
    ])
    expect(count.tests).toBe(3)
    expect(count.accepted).toBe(1)
    expect(count.levels.map(({ level }) => level)).toEqual(['critico', 'serio', 'moderado', 'leve'])
    expect(count.failing).toEqual([{ id: 1, name: 'Falha' }])
  })

  it('o texto do bug leva regra, critério, elemento e correção, e resume listas longas', () => {
    const [first] = judge([found('image-alt', 'serio', many(12))], 'serio', [], TODAY)
    const text = problemBugText({ ...first!, step: 1 })
    for (const part of ['Porque image-alt', 'Gravidade: sério', 'image-alt', 'WCAG 1.1.1, nível A', '### Elementos (12)', '`#e0`', 'e mais 2', '- Corrigir image-alt']) expect(text).toContain(part)
    expect(text).not.toContain('`#e11`')
    expect(text.match(/- Corrigir image-alt/g)).toHaveLength(1)
  })
})

describe('o que vem do verificador', () => {
  it('o nível AA inclui o A, e o A não inclui o AA', () => {
    expect([...wcagTags('A')].sort()).toEqual(['wcag21a', 'wcag22a', 'wcag2a'])
    expect([...wcagTags('AA')].sort()).toEqual(['wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'wcag2a', 'wcag2aa'])
  })

  it('o critério é lido das etiquetas', () => {
    expect(standardOf(['cat.color', 'wcag2aa', 'wcag143'])).toBe('WCAG 1.4.3, nível AA')
    expect(standardOf(['wcag2a', 'wcag412', 'wcag244'])).toBe('WCAG 4.1.2 e 2.4.4, nível A')
    expect(standardOf(['wcag21aa', 'wcag1410'])).toBe('WCAG 1.4.10, nível AA')
    expect(standardOf(['best-practice'])).toBe('')
  })

  it('cada achado vira um problema com o endereço inteiro, mesmo em shadow DOM', () => {
    const raw: RawIssue[] = [
      { id: 'label', impact: null, help: 'Ajuda', description: 'Descrição', nodes: [{ target: [['x-caixa', '#nome']], html: 'a'.repeat(900), failureSummary: 'Corrija:\n  Um\n  Dois' }] },
      { id: 'image-alt', impact: 'critical', help: 'A', description: 'B', tags: ['wcag2a', 'wcag111'], nodes: [{ target: ['iframe', 'img'], html: '<img>' }] },
    ]
    const [first, second] = toFound(raw)
    expect(first).toMatchObject({ kind: 'acessibilidade', rule: 'label', level: 'leve', title: 'Ajuda', why: 'Descrição', standard: '', elements: [{ place: 'x-caixa #nome', fix: 'Um\nDois' }] })
    expect(first!.elements[0]!.evidence).toHaveLength(300)
    expect(second).toMatchObject({ level: 'critico', standard: 'WCAG 1.1.1, nível A', elements: [{ place: 'iframe img', fix: '' }] })
  })
})

const target = { label: 'Cupom', selectors: ['#cupom'] }
const step = (more: object = {}) => ({ action: 'ver-acessibilidade', level: 'AA', impact: 'serio', ...more }) as LeafStep

describe('o passo no editor, nos arquivos e no agente', () => {
  const open: Step = { action: 'abrir', url: 'http://127.0.0.1:1/loja' }

  it('o editor aceita a página ou o elemento e recusa nível, gravidade e aceite errados', () => {
    const accepted = [accept('image-alt', ['img'], { reason: ' Motivo ' })]
    expect(checkSteps([open, step()])[1]).toEqual(step())
    expect(checkSteps([open, step({ target, accepted })])[1]).toEqual(step({ target, accepted: [{ ...accepted[0]!, reason: 'Motivo' }] }))
    expect(checkSteps([open, step({ accepted: [] })])[1]).toEqual(step())
    expect(() => checkSteps([open, step({ level: 'AAA' })])).toThrow('nível')
    expect(() => checkSteps([open, step({ impact: 'grave' })])).toThrow('gravidade')
    expect(() => checkSteps([open, step({ accepted: [accept('image-alt', ['img'], { reason: '' })] })])).toThrow('motivo')
    // Um aceite vencido continua no teste.
    expect(() => checkSteps([open, step({ accepted: [accept('a', ['#a'], { until: '2020-01-01' })] })])).not.toThrow()
  })

  it('um arquivo ou perfil com o passo danificado é recusado', () => {
    const saved = (inner: unknown) => ({ id: 1, feature: 'F', name: 'N', steps: [open, inner], viewport: null, createdAt: '2026-12-23T10:00:00.000Z', lastRun: null })
    const read = (inner: unknown) => () => testCase([])(saved(inner), 'teste')
    expect(read(step({ accepted: [accept('a', ['#a'])] }))).not.toThrow()
    expect(read(step({ level: 'AAA' }))).toThrow()
    expect(read(step({ impact: undefined }))).toThrow()
    expect(read(step({ accepted: [{ ...accept('a', ['#a']), reason: '' }] }))).toThrow()
    expect(read(step({ accepted: [{ ...accept('a', ['#a']), elements: '#a' }] }))).toThrow()
    expect(read(step({ accepted: 'tudo' }))).toThrow()
  })

  it('a frase do passo diz o alvo, a gravidade e o nível', () => {
    expect(describeStep(step())).toBe('a página não tem problema de acessibilidade de gravidade séria ou pior, no nível AA da WCAG')
    expect(describeStep(step({ target, level: 'A', impact: 'leve' }))).toBe('"Cupom" não tem problema de acessibilidade de qualquer gravidade, no nível A da WCAG')
  })

  it('o código avulso importa a função só quando usa o passo, com aceitos e elemento', () => {
    const code = (inner: LeafStep) => toPlaywright({ feature: 'F', name: 'N', viewport: null, steps: [open, inner] })
    const text = code(step({ target, impact: 'serio', accepted: [accept('image-alt', ['img'], { until: '2027-01-31' })] }))
    expect(text).toContain("import { verAcessibilidade } from './acessibilidade'")
    expect(text).toContain('gravidades: ["critical","serious"]')
    expect(text).toMatch(/elemento: page\.locator\(.#cupom.\)/)
    expect(text).toContain('aceitos: [{"regra":"image-alt","elementos":["img"],"motivo":"Conhecido","ate":"2027-01-31"}]')
    expect(code({ action: 'ver-texto', value: 'x' })).not.toContain('Acessibilidade')
    expect(ACCESSIBILITY_CODE).toContain("import AxeBuilder from '@axe-core/playwright'")
    expect(ACCESSIBILITY_CODE).toContain('iframes: false')
  })

  it('o agente cria o passo para a página ou para um elemento', () => {
    const elements = [{ label: 'Cupom', selectors: ['#cupom'], kind: 'textbox' }] as never
    expect(toStep({ acao: 'ver-acessibilidade' }, elements)).toEqual(step())
    expect(toStep({ acao: 'ver-acessibilidade', ref: null, nivel: 'A', gravidade: 'leve' }, elements)).toEqual(step({ level: 'A', impact: 'leve' }))
    expect(toStep({ acao: 'ver-acessibilidade', ref: 0, nivel: 'AA', gravidade: 'critico' }, elements)).toEqual(step({ impact: 'critico', target }))
    expect(() => toStep({ acao: 'ver-acessibilidade', nivel: 'AAA' }, elements)).toThrow('nível')
    expect(() => toStep({ acao: 'ver-acessibilidade', gravidade: 'x' }, elements)).toThrow('gravidade')
    expect(() => toStep({ acao: 'ver-acessibilidade', ref: 7 }, elements)).toThrow()
  })

  it('o bug de um problema leva o título, a severidade pela gravidade e a regra', () => {
    const test = {
      id: 7,
      feature: 'F',
      name: 'N',
      viewport: null,
      createdAt: '2026-12-23T10:00:00.000Z',
      steps: [open, step()],
      lastRun: { startedAt: '2026-12-23T10:00:00.000Z', durationMs: 1, ok: true, failedStep: null, message: null, browser: 'chrome', problems: [problem({ level: 'moderado' })], checked: [{ step: 1, url: 'http://127.0.0.1:1/loja' }] },
    } as never
    const bug = bugFromProblem(test, [], 0, [], { width: 800, height: 600 })
    expect(bug).toMatchObject({ title: 'Título de image-alt', severity: 'media', evidence: { pageUrl: 'http://127.0.0.1:1/loja', test: { id: 7, rule: 'image-alt' } } })
    expect(bug.description).toContain('`#a`')
    expect(() => bugFromProblem(test, [], 3, [], { width: 800, height: 600 })).toThrow('não está mais')
  })
})

// ---- pasta do projeto, motor e código gerado

const CORE = 'core/acessibilidade.ts'
const element = (id: string, name: string, selector: string): ScreenElement => ({ id, name, kind: '', selectors: [selector], status: null, checkedAt: null })
const A = element('el-a', 'Bloco com problema', '#com')
const B = element('el-b', 'Bloco limpo', '#sem')
const SHADOW = element('el-s', 'Caixa do componente', '#caixa')
const on = ({ id, name, selectors }: ScreenElement) => ({ label: name, selectors, element: id })

const PAGE = `<!doctype html><html lang="pt-BR"><title>Loja</title><body>
<div id="com"><img src="/a.png" width="20" height="20"><p style="color:#aaa;background:#fff">Texto fraco</p></div>
<div id="sem"><p>Tudo certo</p></div>
<input id="solto">
<x-caixa></x-caixa>
<script>
  window.axe = 'da própria página'
  customElements.define('x-caixa', class extends HTMLElement {
    connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<div id="caixa"><img src="/b.png" width="20" height="20"><button></button></div>' }
  })
</script>`

let origin = ''
const server = createServer((request, response) => {
  if (request.url!.endsWith('.png')) return void response.writeHead(404).end()
  response.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    ...(request.url === '/restrita' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'none'" } : {}),
  })
  response.end(PAGE)
})
let browser: ExternalBrowser
const temps: string[] = []
const temp = (prefix: string) => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  temps.push(dir)
  return dir
}

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  browser = await ExternalBrowser.launch({ id: 'chrome', viewport: { width: 1000, height: 700 }, visible: false } as never)
}, 60_000)
afterAll(async () => {
  await browser?.close()
  server.closeAllConnections()
  server.close()
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

/** O que o motor do aplicativo acha na página. */
async function engine(inner: LeafStep, path = '/loja') {
  let problems: Omit<Problem, 'step' | 'part'>[] = []
  const driver = new Driver(browser, null, (list) => (problems = list))
  const signal = new AbortController().signal
  await driver.perform({ action: 'abrir', url: `${origin}${path}` }, signal)
  const message = await driver.perform(inner, signal).then(() => null, (error: Error) => error.message)
  return { problems, message }
}
const pairs = (problems: Omit<Problem, 'step' | 'part'>[], state = 'falha') => problems.filter((item) => item.state === state).flatMap((item) => spotsOf(item).map(({ place }) => place).map((place) => `${item.rule} ${place}`)).sort()
/** Aceites para tudo o que o motor achou. */
const acceptAll = (problems: Omit<Problem, 'step' | 'part'>[], more: Partial<Accepted> = {}) => problems.map((item) => accept(item.rule, spotsOf(item).map(({ place }) => place), { marks: spotsOf(item).map(({ mark = '' }) => mark), ...more }))

describe('o motor', () => {
  it('acha os problemas da página, do componente e respeita nível e gravidade', async () => {
    const all = await engine(step({ impact: 'leve' }))
    expect(all.message).toContain('de acessibilidade')
    expect(pairs(all.problems)).toEqual(expect.arrayContaining(['color-contrast #com > p', 'label #solto', 'image-alt x-caixa img[src="/b.png"]']))
    const levelA = await engine(step({ level: 'A', impact: 'leve' }))
    expect(levelA.problems.map(({ rule }) => rule)).not.toContain('color-contrast')
    const critical = await engine(step({ impact: 'critico' }))
    expect(critical.problems.find(({ rule }) => rule === 'color-contrast')!.state).toBe('abaixo')
    expect(await browser.evaluate('window.axe')).toBe('da própria página')
  }, 60_000)

  it('confere só o elemento, inclusive dentro de shadow DOM', async () => {
    const part = await engine(step({ target: on(A), impact: 'leve' }))
    expect(part.problems.map(({ rule }) => rule).sort()).toEqual(['color-contrast', 'image-alt'])
    const inside = await engine(step({ target: on(SHADOW), impact: 'leve' }))
    expect(inside.problems.map(({ rule }) => rule).sort()).toEqual(['button-name', 'image-alt'])
    expect(pairs(inside.problems).every((pair) => pair.includes('x-caixa '))).toBe(true)
    expect(await engine(step({ target: on(B), impact: 'leve' }))).toEqual({ problems: [], message: null })
  }, 60_000)

  it('aceitos passam, vencidos falham, e uma página com CSP restritiva é verificada', async () => {
    const first = await engine(step({ impact: 'leve' }))
    const known = await engine(step({ impact: 'leve', accepted: acceptAll(first.problems) }))
    expect(known.message).toBeNull()
    expect(known.problems.every(({ state }) => state === 'aceito')).toBe(true)
    const old = await engine(step({ impact: 'leve', accepted: acceptAll(first.problems, { until: '2020-01-01' }) }))
    expect(old.message).not.toBeNull()
    expect(pairs(old.problems)).toEqual(pairs(first.problems))
    const strict = await engine(step({ impact: 'leve' }), '/restrita')
    expect(strict.problems.map(({ rule }) => rule)).toContain('image-alt')
  }, 60_000)
})

function content(tests: [string, Step[]][], methods: ProjectContent['methods'] = []): ProjectContent {
  return {
    id: randomUUID(),
    name: 'Loja de exemplo',
    tests: tests.map(([name, steps], index): ProjectTest => ({
      uid: randomUUID(),
      feature: 'Acesso',
      name,
      steps: [{ action: 'abrir', url: `${origin}/loja` }, ...steps],
      examples: null,
      tags: [],
      covers: [],
      viewport: null,
      folder: '',
      createdAt: `2026-12-23T10:${String(index).padStart(2, '0')}:00.000Z`,
    })),
    screens: [{ id: 'tela', name: 'Loja', url: '/loja', elements: [A, B, SHADOW] }],
    methods,
    suites: [],
    environments: [{ name: 'Um', site: origin, api: '', data: [] }],
    data: [],
    login: null,
  }
}
const options = () => ({ secrets: { get: () => '', set: () => {} }, copies: temp('sentinel-copias-') })
const create = (all: ProjectContent) => {
  const dir = temp('sentinel-a11y-')
  return { dir, folder: ProjectFolder.create(dir, all, options()) }
}
const packageOf = (dir: string) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; scripts: object; devDependencies: Record<string, string>; meu?: string }
const plain: [string, Step[]] = ['Sem o passo', [{ action: 'ver-texto', value: 'Tudo certo' }]]

describe('a pasta do projeto', () => {
  it('o passo vai e volta pela pasta, com os aceitos', () => {
    const inner = step({ target: on(A), accepted: [accept('image-alt', ['img'], { until: '2027-02-01' })] })
    const { dir } = create(content([['Com o passo', [inner, step()]]]))
    const read = new ProjectFolder(dir, options()).read()
    expect(read.damaged).toEqual([])
    expect(read.edited).toEqual([])
    expect(read.content.tests[0]!.steps.slice(1)).toEqual([expect.objectContaining({ action: 'ver-acessibilidade', level: 'AA', impact: 'serio', accepted: (inner as { accepted: Accepted[] }).accepted }), step()])
  })

  it('um arquivo de teste com aceite sem motivo é apontado como danificado', () => {
    const { dir } = create(content([['Com o passo', [step({ accepted: [accept('image-alt', ['img'])] })]]]))
    const base = join(dir, '.sentinelqa', 'testes')
    const file = join(base, readdirSync(base)[0]!)
    writeFileSync(file, readFileSync(file, 'utf8').replace('Conhecido', ''))
    expect(new ProjectFolder(dir, options()).read().damaged).toHaveLength(1)
  })

  it('a base de acessibilidade e a dependência só existem quando o passo é usado', () => {
    const without = create(content([plain]))
    expect(existsSync(join(without.dir, CORE))).toBe(false)
    expect(packageOf(without.dir).devDependencies).not.toHaveProperty('@axe-core/playwright')
    const from = create(content([['Com o passo', [step()]]]))
    expect(existsSync(join(from.dir, CORE))).toBe(true)
    expect(packageOf(from.dir).devDependencies).toHaveProperty('@axe-core/playwright')
  })

  it('usado só por um fluxo, a base também vai e o projeto importa o fluxo', () => {
    const flow = { uid: randomUUID(), name: 'Conferir tela', params: [], steps: [step()] }
    const { dir } = create(content([['Pelo fluxo', [{ action: 'usar', method: 'Conferir tela', values: {} }]]], [flow]))
    expect(existsSync(join(dir, CORE))).toBe(true)
    expect(packageOf(dir).devDependencies).toHaveProperty('@axe-core/playwright')
    const flows = readdirSync(join(dir, 'flows')).map((file) => readFileSync(join(dir, 'flows', file), 'utf8')).join('')
    expect(flows).toContain("from '../core/acessibilidade'")
  })

  it('ao passar a usar o passo, o package.json ganha a dependência sem perder o resto', () => {
    const { dir, folder } = create(content([plain]))
    const mine = { ...packageOf(dir), meu: 'campo da pessoa' }
    mine.devDependencies['outra'] = '1.0.0'
    writeFileSync(join(dir, 'package.json'), JSON.stringify(mine, null, 4))
    folder.update((all) => ({ ...all, tests: all.tests.map((item) => ({ ...item, steps: [...item.steps, step()] })) }))
    const next = packageOf(dir)
    expect(next).toEqual({ ...mine, devDependencies: { ...mine.devDependencies, '@axe-core/playwright': expect.any(String) } })
    expect(readFileSync(join(dir, 'package.json'), 'utf8')).toContain('\n    "name"')
    expect(existsSync(join(dir, CORE))).toBe(true)
    // Quando o passo sai, a base gerada sai junto.
    folder.update((all) => ({ ...all, tests: all.tests.map((item) => ({ ...item, steps: item.steps.filter(({ action }) => action !== 'ver-acessibilidade') })) }))
    expect(existsSync(join(dir, CORE))).toBe(false)
  })

  it('um package.json que não dá para ler fica como está', () => {
    const { dir, folder } = create(content([plain]))
    writeFileSync(join(dir, 'package.json'), '{ "name": "pela metade",')
    folder.update((all) => ({ ...all, tests: all.tests.map((item) => ({ ...item, steps: [...item.steps, step()] })) }))
    expect(readFileSync(join(dir, 'package.json'), 'utf8')).toBe('{ "name": "pela metade",')
    expect(existsSync(join(dir, CORE))).toBe(true)
  })
})

/** O código gerado precisa do pacote que o projeto exportado declara. */
const installed = existsSync(resolve('node_modules/@axe-core/playwright'))

describe.skipIf(!installed)('o código gerado, executado com @playwright/test', () => {
  /** Roda o projeto e devolve, por teste, se passou e os problemas que apontou. */
  async function run(all: ProjectContent) {
    const { dir } = create(all)
    symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'dir')
    writeFileSync(join(dir, 'aqui.config.ts'), `import base from './playwright.config'\nexport default { ...base, use: { ...base.use, launchOptions: ${JSON.stringify(chrome ? { executablePath: chrome } : { channel: 'chrome' })} } }\n`)
    const node = (args: string[]) =>
      new Promise<string>((done) => {
        const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(QA_|CI$|NODE_OPTIONS$|VITEST|FORCE_COLOR)/.test(name))) as Record<string, string>
        execFile(process.execPath, args, { cwd: dir, env, timeout: 120_000, maxBuffer: 20 * 1024 * 1024 }, (_error, stdout, stderr) => done(`${stdout}\n${stderr}`))
      })
    expect((await node([join(dir, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', dir])).trim()).toBe('')
    await node([join(dir, 'node_modules/@playwright/test/cli.js'), 'test', '--config=aqui.config.ts', '--reporter=json', '--workers=1', '--retries=0']).then((out) => writeFileSync(join(dir, 'saida.json'), out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)))
    interface Suite {
      suites?: Suite[]
      specs?: { title: string; tests: { results: { status: string; error?: { message: string } }[] }[] }[]
    }
    const results = new Map<string, { ok: boolean; found: string[]; error: string }>()
    const walk = (suite: Suite) => {
      for (const spec of suite.specs ?? []) {
        const [result] = spec.tests[0]!.results
        const error = (result!.error?.message ?? '').replace(/\u001b\[[\d;]*m/g, '')
        const found = [...error.matchAll(/"([\w-]+): .* \(((?:[^"\\]|\\.)*)\)",?$/gm)].map((match) => `${match[1]} ${match[2]!.replace(/\\"/g, '"')}`).sort()
        results.set(spec.title, { ok: result!.status === 'passed', found, error })
      }
      suite.suites?.forEach(walk)
    }
    ;(JSON.parse(readFileSync(join(dir, 'saida.json'), 'utf8')) as { suites: Suite[] }).suites.forEach(walk)
    return results
  }

  it('acha os mesmos elementos que o motor, com o mesmo nível, gravidade, aceitos e validade', async () => {
    const whole = await engine(step({ impact: 'leve' }))
    const cases = {
      'página inteira': step({ impact: 'leve' }),
      'só o nível A': step({ level: 'A', impact: 'leve' }),
      'só os críticos': step({ impact: 'critico' }),
      'um elemento': step({ target: on(A), impact: 'leve' }),
      'dentro do componente': step({ target: on(SHADOW), impact: 'leve' }),
      'aceitos vencidos': step({ impact: 'leve', accepted: acceptAll(whole.problems, { until: '2020-01-01' }) }),
    }
    /** Os elementos mudaram de endereço depois do aceite: só a marca diz que são os mesmos. */
    const moved = (list: Accepted[]) => list.map((item) => ({ ...item, elements: item.elements.map((_, index) => `#antigo-${index}`) }))
    const part = await engine(step({ target: on(A), impact: 'leve' }))
    const passing = {
      'aceitos em outro endereço': step({ impact: 'leve', accepted: moved(acceptAll(whole.problems)) }),
      'elemento em outro endereço': step({ target: on(A), impact: 'leve', accepted: moved(acceptAll(part.problems)) }),
      'tudo aceito': step({ impact: 'leve', accepted: acceptAll(whole.problems) }),
      'elemento limpo': step({ target: on(B), impact: 'leve' }),
    }
    const results = await run(content([...Object.entries(cases), ...Object.entries(passing)].map(([name, inner]) => [name, [inner]])))
    for (const [name, inner] of Object.entries(cases)) {
      const expected = pairs((await engine(inner)).problems)
      expect(expected.length, name).toBeGreaterThan(0)
      expect([name, results.get(name)!.ok, results.get(name)!.found]).toEqual([name, false, expected])
    }
    for (const [name, inner] of Object.entries(passing)) expect([name, (await engine(inner)).message]).toEqual([name, null])
    for (const name of Object.keys(passing)) expect([name, results.get(name)!.error]).toEqual([name, ''])
  }, 240_000)

  it('conferir um elemento depois de outro, na mesma página, olha só o segundo', async () => {
    const first = await engine(step({ target: on(A), impact: 'leve' }))
    const inside = await engine(step({ target: on(SHADOW), impact: 'leve' }))
    const results = await run(
      content([
        ['um depois do outro', [step({ target: on(A), impact: 'leve', accepted: acceptAll(first.problems) }), step({ target: on(B), impact: 'leve' })]],
        ['depois do componente', [step({ target: on(SHADOW), impact: 'leve', accepted: acceptAll(inside.problems) }), step({ target: on(B), impact: 'leve' })]],
      ]),
    )
    for (const [name, result] of results) expect([name, result.error]).toEqual([name, ''])
    expect(results.size).toBe(2)
  }, 240_000)
})
