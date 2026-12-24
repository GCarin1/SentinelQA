import { randomUUID } from 'node:crypto'
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it } from 'vitest'
import { EditedByHand, ProjectFolder, secretKey, type SecretValues } from '../src/main/project-files'
import type { ProjectContent, ProjectTest } from '../src/shared/project'
import type { ScreenElement } from '../src/shared/screens'
import { resolveSteps } from '../src/shared/data'
import type { LeafStep, Step } from '../src/shared/steps'

const temp = (label = 'projeto') => mkdtempSync(join(tmpdir(), `sentinel-${label}-`))
const vault = () => {
  const values = new Map<string, string>()
  const secrets: SecretValues = { get: (key) => values.get(key) ?? '', set: (key, value) => void values.set(key, value) }
  return { values, secrets }
}

/** Todos os arquivos da pasta, com o conteúdo. Um atalho aparece pelo destino. */
function files(dir: string, base = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of readdirSync(join(dir, base)).sort()) {
    const path = base ? `${base}/${name}` : name
    const info = lstatSync(join(dir, path))
    if (info.isSymbolicLink()) out[path] = `-> ${readlinkSync(join(dir, path))}`
    else if (info.isDirectory()) Object.assign(out, files(dir, path))
    else out[path] = readFileSync(join(dir, path), 'utf8')
  }
  return out
}
const changed = (before: Record<string, string>, after: Record<string, string>) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((path) => before[path] !== after[path]).sort()

const element = (id: string, name: string, kind: string, ...selectors: string[]): ScreenElement => ({
  id,
  name,
  kind,
  selectors,
  status: null,
  checkedAt: null,
})
const USER = element('el-usuario', 'Usuário', 'textbox', 'rotulo=Usuário')
const PASS = element('el-senha', 'Senha', 'textbox', 'rotulo=Senha')
const ENTER = element('el-entrar', 'Entrar', 'button', 'papel=button|Entrar')
const COUPON = element('el-cupom', 'Cupom', 'textbox', 'rotulo=Cupom', '#cupom')
const APPLY = element('el-aplicar', 'Aplicar', 'button', 'papel=button|Aplicar')
const on = ({ id, name, selectors }: ScreenElement) => ({ label: name, selectors, element: id })

const SITE = 'http://127.0.0.1:4010'
const FLOW = 'Entrar no sistema'
const uid = { coupon: randomUUID(), table: randomUUID(), other: randomUUID() }

const test = (id: string, name: string, steps: Step[], minute: number, more: Partial<ProjectTest> = {}): ProjectTest => ({
  uid: id,
  feature: 'Promoções',
  name,
  steps,
  examples: null,
  tags: [],
  covers: [],
  viewport: null,
  folder: '',
  createdAt: `2026-12-23T10:0${minute}:00.000Z`,
  ...more,
})

function sample(): ProjectContent {
  return {
    id: randomUUID(),
    name: 'Loja de exemplo',
    tests: [
      test(
        uid.coupon,
        'Cupom dá desconto',
        [
          { action: 'abrir', url: `${SITE}/loja` },
          { action: 'preencher', target: on(COUPON), value: 'PROMO10' },
          { action: 'clicar', target: on(APPLY) },
          { action: 'ver-texto', value: '90,00' },
        ],
        1,
        { tags: ['fumaça'], folder: 'Loja/Compras', covers: [{ doc: 'Regras', rule: 'O cupom dá 10%' }] },
      ),
      test(
        uid.table,
        'Cada cupom',
        [
          { action: 'abrir', url: `${SITE}/loja` },
          { action: 'preencher', target: on(COUPON), value: '<cupom>' },
          { action: 'ver-texto', value: '<total>' },
        ],
        2,
        {
          examples: {
            columns: ['cupom', 'total'],
            rows: [
              ['PROMO10', '90,00'],
              ['NADA', '100,00'],
            ],
          },
        },
      ),
      test(
        uid.other,
        'Entra e vê a conta',
        [
          { action: 'usar', method: FLOW, values: { usuario: 'ana' } },
          { action: 'ver-url', value: '/conta' },
          { action: 'ver-estado', target: on(APPLY), state: 'habilitado' },
        ],
        3,
        { feature: 'Acesso', viewport: { width: 1280, height: 720 } },
      ),
    ],
    screens: [
      { id: 'tela-acesso', name: 'Acesso', url: '/entrar', elements: [USER, PASS, ENTER] },
      { id: 'tela-loja', name: 'Loja', url: '/loja', elements: [COUPON, APPLY] },
    ],
    methods: [
      {
        uid: randomUUID(),
        name: FLOW,
        params: ['usuario'],
        steps: [
          { action: 'abrir', url: `${SITE}/entrar` },
          { action: 'preencher', target: on(USER), value: '<usuario>' },
          { action: 'clicar', target: on(ENTER) },
        ],
      },
    ],
    suites: [{ id: randomUUID(), name: 'Fumaça da loja', goal: 'fumaca', tags: ['fumaça'] }],
    environments: [
      { name: 'Homologação', site: SITE, api: '', data: [{ name: 'PERFIL', value: 'cliente', secret: false }] },
      {
        name: 'Produção',
        site: 'http://127.0.0.1:4020',
        api: 'http://127.0.0.1:4021',
        data: [{ name: 'PERFIL', value: 'gerente', secret: false }],
      },
    ],
    data: [{ name: 'MOEDA', value: 'BRL', secret: false }],
    login: { method: FLOW, values: { usuario: 'ana' } },
  }
}

const make = (content = sample()) => {
  const dir = temp()
  const copies = temp('copias')
  const { values, secrets } = vault()
  const folder = ProjectFolder.create(dir, content, { secrets, copies })
  return { dir, copies, values, secrets, folder, content, reopen: () => new ProjectFolder(dir, { secrets, copies }) }
}

/** `manual: false` é o mesmo que ausente, e a sessão pode ser vazia ou ausente. */
const clean = <T>(value: T): T =>
  JSON.parse(
    JSON.stringify(value, (key, item) => ((key === 'manual' && item === false) || (key === 'session' && item === '') ? undefined : item)),
  ) as T
const byName = <T extends { name: string }>(list: T[]) => [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
const edit = (content: ProjectContent, id: string, change: (test: ProjectTest) => ProjectTest): ProjectContent => ({
  ...content,
  tests: content.tests.map((item) => (item.uid === id ? change(item) : item)),
})
const specOf = (all: Record<string, string>, text: string) =>
  Object.keys(all).find((path) => path.endsWith('.spec.ts') && all[path]!.includes(text))!
const slashed = (list: { file: string }[]) => list.map(({ file }) => file.replaceAll('\\', '/'))

it('gravar e reler devolve testes, telas, fluxos, dados e suítes iguais', () => {
  const content = sample()
  const shuffled = {
    ...content,
    tests: [...content.tests].reverse(),
    screens: [...content.screens].reverse(),
    environments: content.environments,
  }
  const { dir, reopen } = make(shuffled)
  expect(ProjectFolder.isProject(dir)).toBe(true)
  const read = reopen().read()
  expect(read.damaged).toEqual([])
  expect(read.edited).toEqual([])
  expect(clean(read.content)).toEqual({ ...content, screens: byName(content.screens), suites: byName(content.suites) })
})

it('o projeto traz as camadas, os arquivos da raiz e nomes sem acento', () => {
  const { dir } = make()
  const all = Object.keys(files(dir))
  for (const path of [
    'playwright.config.ts',
    'package.json',
    'tsconfig.json',
    '.env.example',
    '.gitignore',
    '.gitattributes',
    'README.md',
    '.sentinelqa/projeto.json',
    'data/ambientes.json',
    'data/dados.json',
    'tests/entrar.setup.ts',
  ])
    expect(all).toContain(path)
  for (const layer of [
    /^tests\/.+\/.+\.spec\.ts$/,
    /^features\/.+\.feature$/,
    /^pages\/.+\.ts$/,
    /^flows\/.+\.ts$/,
    /^core\//,
    /^data\/.+\/.+\.json$/,
    /^\.sentinelqa\/testes\//,
    /^\.sentinelqa\/telas\//,
    /^\.sentinelqa\/fluxos\//,
    /^\.sentinelqa\/suites\//,
  ])
    expect(
      all.some((path) => layer.test(path)),
      String(layer),
    ).toBe(true)
  const odd = all.filter((path) => /^(tests|features|pages|flows|data)\//.test(path) && !/^[a-z0-9._/-]+$/.test(path))
  expect(odd).toEqual([])
  expect(all).toContain(`.sentinelqa/testes/${uid.coupon}.json`)
  expect(all.filter((path) => path.startsWith('.github/'))).toEqual([])
  expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toMatch(/^\/?\.auth\/?/m)
})

it('o mesmo conteúdo gera os mesmos arquivos', () => {
  const content = sample()
  expect(files(make(content).dir)).toEqual(files(make(content).dir))
})

it('salvar sem mudança não altera nenhum arquivo', () => {
  const { dir, folder, reopen } = make()
  const before = files(dir)
  folder.update((content) => content)
  reopen().update((content) => ({ ...content, tests: [...content.tests].reverse(), screens: [...content.screens].reverse() }))
  expect(changed(before, files(dir))).toEqual([])
})

it('mudar um teste altera só os arquivos dele', () => {
  const { dir, folder } = make()
  const before = files(dir)
  const spec = specOf(before, 'Cupom dá desconto')
  const own = [`.sentinelqa/testes/${uid.coupon}.json`, spec, spec.replace(/^tests\//, 'features/').replace(/\.spec\.ts$/, '.feature')]
  folder.update((content) =>
    edit(content, uid.coupon, (item) => ({ ...item, steps: item.steps.with(3, { action: 'ver-texto', value: '89,90' }) })),
  )
  const after = files(dir)
  expect(changed(before, after)).toEqual([...own].sort())

  // Mudar só a tabela de exemplos mexe apenas no teste dela.
  const table = specOf(after, 'Cada cupom')
  const data = table.replace(/^tests\//, 'data/').replace(/\.spec\.ts$/, '.json')
  folder.update((content) =>
    edit(content, uid.table, (item) => ({ ...item, examples: { columns: ['cupom', 'total'], rows: [['PROMO10', '90,00']] } })),
  )
  const allowed = [
    `.sentinelqa/testes/${uid.table}.json`,
    table,
    table.replace(/^tests\//, 'features/').replace(/\.spec\.ts$/, '.feature'),
    data,
  ]
  const touched = changed(after, files(dir))
  expect(touched.filter((path) => !allowed.includes(path))).toEqual([])
  expect(touched).toContain(data)
})

it('renomear mantém a identidade e tira os arquivos antigos', () => {
  const { dir, folder, reopen } = make()
  const before = files(dir)
  const spec = specOf(before, 'Cupom dá desconto')
  folder.update((content) => edit(content, uid.coupon, (item) => ({ ...item, name: 'Cupom aplica desconto' })))
  const after = files(dir)
  expect(after[spec]).toBeUndefined()
  expect(after[`.sentinelqa/testes/${uid.coupon}.json`]).toBeDefined()
  expect(specOf(after, 'Cupom aplica desconto')).not.toBe(spec)
  expect(
    reopen()
      .read()
      .content.tests.map(({ uid }) => uid),
  ).toEqual([uid.coupon, uid.table, uid.other])
})

it('excluir um teste tira só os arquivos dele', () => {
  const { dir, folder, reopen } = make()
  const before = files(dir)
  const spec = specOf(before, 'Cada cupom')
  folder.update((content) => ({ ...content, tests: content.tests.filter((item) => item.uid !== uid.table) }))
  const own = [
    `.sentinelqa/testes/${uid.table}.json`,
    spec,
    spec.replace(/^tests\//, 'features/').replace(/\.spec\.ts$/, '.feature'),
    spec.replace(/^tests\//, 'data/').replace(/\.spec\.ts$/, '.json'),
  ]
  expect(changed(before, files(dir))).toEqual(own.sort())
  expect(own.filter((path) => existsSync(join(dir, path)))).toEqual([])
  expect(
    reopen()
      .read()
      .content.tests.map(({ uid }) => uid),
  ).toEqual([uid.coupon, uid.other])
})

it('dois testes de mesmo nome recebem arquivos diferentes', () => {
  const content = sample()
  const twin = [randomUUID(), randomUUID()]
  const [first] = content.tests
  content.tests.push(
    { ...first!, uid: twin[0]!, createdAt: '2026-12-23T10:04:00.000Z' },
    { ...first!, uid: twin[1]!, name: 'CUPOM DA DESCONTO', createdAt: '2026-12-23T10:05:00.000Z' },
  )
  const { dir, reopen } = make(content)
  const specs = Object.keys(files(dir)).filter((path) => path.endsWith('.spec.ts'))
  expect(specs).toHaveLength(5)
  expect(new Set(specs.map((path) => path.toLowerCase())).size).toBe(5)
  expect(
    reopen()
      .read()
      .content.tests.map(({ name }) => name),
  ).toEqual(content.tests.map(({ name }) => name))
})

it('uma senha, um token, um CPF e um CNPJ escritos não aparecem em nenhum arquivo', () => {
  const secret = () => `zq${randomUUID().slice(0, 8)}`
  const written = {
    field: secret(),
    header: secret(),
    body: secret(),
    query: secret(),
    column: secret(),
    environment: secret(),
    flow: secret(),
    login: secret(),
  }
  const cpf = '529.982.247-25'
  const cnpj = '11.222.333/0001-81'
  const content = sample()
  content.methods[0]!.params.push('senha')
  content.methods[0]!.steps.splice(2, 0, { action: 'preencher', target: on(PASS), value: '<senha>', secret: true })
  content.tests[2]!.steps[0] = { action: 'usar', method: FLOW, values: { usuario: 'ana', senha: written.flow }, secret: ['senha'] }
  content.login = { method: FLOW, values: { usuario: 'ana', senha: written.login } }
  content.environments[0]!.data!.push({ name: 'CHAVE_SECRETA', value: written.environment, secret: true })
  content.tests.push(
    test(
      randomUUID(),
      'Cheio de segredos',
      [
        { action: 'abrir', url: `${SITE}/loja?token=${written.query}` },
        { action: 'preencher', target: on(PASS), value: written.field, secret: true },
        { action: 'preencher', target: on(USER), value: cpf },
        { action: 'preencher', target: on(COUPON), value: cnpj },
        {
          action: 'requisicao',
          method: 'POST',
          url: `${SITE}/api/entrar`,
          headers: { Authorization: `Bearer ${written.header}` },
          body: JSON.stringify({ usuario: 'ana', senha: written.body }),
          status: 200,
        },
      ],
      5,
    ),
    test(
      randomUUID(),
      'Senhas na tabela',
      [
        { action: 'abrir', url: `${SITE}/entrar` },
        { action: 'preencher', target: on(PASS), value: '<senha>', secret: true },
        { action: 'ver-texto', value: 'Olá' },
      ],
      6,
      { examples: { columns: ['senha'], rows: [[written.column]] } },
    ),
  )
  const { dir, values, reopen } = make(content)
  const all = Object.values(files(dir)).join('\n') + Object.keys(files(dir)).join('\n')
  const leaked = Object.entries({ ...written, cpf, cnpj, cpfDigits: '52998224725' }).filter(([, value]) => all.includes(value))
  expect(leaked.map(([name]) => name)).toEqual([])

  const stored = [...values.values()].join('\n')
  expect(
    Object.entries({ ...written, cpf, cnpj })
      .filter(([, value]) => !stored.includes(value))
      .map(([name]) => name),
  ).toEqual([])
  expect(values.get(secretKey('Homologação', 'CHAVE_SECRETA'))).toBe(written.environment)

  const read = reopen().read()
  expect(read.damaged).toEqual([])
  const names = read.content.data.filter(({ secret }) => secret).map(({ name }) => name)
  expect(names).toEqual(expect.arrayContaining(['SENHA_DE_TESTE', 'TOKEN_DE_TESTE', 'CPF_DE_TESTE', 'CNPJ_DE_TESTE']))
  const example = readFileSync(join(dir, '.env.example'), 'utf8')
  for (const name of [...names, 'CHAVE_SECRETA']) expect(example).toContain(`QA_${name}=`)
  const steps = read.content.tests.find(({ name }) => name === 'Cheio de segredos')!.steps
  expect((steps[1] as { value: string }).value).toMatch(/^<[A-Z_0-9]*SENHA[A-Z_0-9]*>$/)

  // Salvar de novo o que foi lido não traz nenhum valor de volta.
  const before = files(dir)
  reopen().update((current) => current)
  expect(changed(before, files(dir))).toEqual([])
})

it('senha em número de JSON e no primeiro campo de um formulário fica fora da pasta, e o corpo continua valendo', () => {
  const content = sample()
  content.tests.push(
    test(
      randomUUID(),
      'Senhas no corpo',
      [
        { action: 'abrir', url: `${SITE}/pedidos` },
        { action: 'requisicao', method: 'POST', url: `${SITE}/api/entrar`, body: '{"pin": 48291, "itens": 3}', status: 200 },
        { action: 'requisicao', method: 'POST', url: `${SITE}/api/entrar`, body: 'senha=primeiro-campo-8842&usuario=ana', status: 200 },
      ],
      9,
    ),
  )
  const { dir, values, reopen } = make(content)
  const all = Object.values(files(dir)).join('\n')
  expect(all).not.toContain('48291')
  expect(all).not.toContain('primeiro-campo-8842')
  const { tests, data } = reopen().read().content
  const steps = tests.find(({ name }) => name === 'Senhas no corpo')!.steps
  const filled = resolveSteps({ steps: steps as LeafStep[], examples: null }, [], '', data.map((item) => ({ ...item, value: values.get(secretKey('', item.name)) ?? item.value })))[0]!
  expect(filled[1]).toMatchObject({ body: '{"pin": 48291, "itens": 3}' })
  expect(filled[2]).toMatchObject({ body: 'senha=primeiro-campo-8842&usuario=ana' })
})

it('um passo sem tela ganha tela e elemento na gravação', () => {
  const content = sample()
  content.tests.push(
    test(
      randomUUID(),
      'Sem tela',
      [
        { action: 'abrir', url: `${SITE}/pedidos` },
        { action: 'clicar', target: { label: 'Enviar pedido', selectors: ['papel=button|Enviar pedido'] } },
      ],
      7,
    ),
  )
  const { reopen } = make(content)
  const read = reopen().read()
  expect(read.damaged).toEqual([])
  const id = (read.content.tests.find(({ name }) => name === 'Sem tela')!.steps[1] as { target: { element?: string } }).target.element
  expect(id).toBeTruthy()
  expect(read.content.screens.find(({ url }) => url === '/pedidos')!.elements.map((item) => item.id)).toContain(id)
})

it('uma pasta com arquivos é recusada, e uma só com .git ou inexistente é aceita', () => {
  const options = () => ({ secrets: vault().secrets, copies: temp('copias') })
  const busy = temp()
  writeFileSync(join(busy, 'anotacoes.txt'), 'não apague')
  expect(() => ProjectFolder.create(busy, sample(), options())).toThrow()
  expect(files(busy)).toEqual({ 'anotacoes.txt': 'não apague' })
  expect(ProjectFolder.isProject(busy)).toBe(false)

  const repo = temp()
  mkdirSync(join(repo, '.git'))
  writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  ProjectFolder.create(repo, sample(), options())
  expect(readFileSync(join(repo, '.git', 'HEAD'), 'utf8')).toBe('ref: refs/heads/main\n')
  expect(ProjectFolder.isProject(repo)).toBe(true)

  const absent = join(temp(), 'nova', 'pasta')
  ProjectFolder.create(absent, sample(), options())
  expect(ProjectFolder.isProject(absent)).toBe(true)
})

it('uma falha de gravação não muda a pasta nem deixa arquivo temporário', () => {
  const added = test(
    randomUUID(),
    'Falha na gravação',
    [
      { action: 'abrir', url: `${SITE}/loja` },
      { action: 'ver-texto', value: 'Loja' },
    ],
    8,
    { tags: ['nova'] },
  )
  const add = (content: ProjectContent) =>
    edit({ ...content, tests: [...content.tests, added] }, uid.coupon, (item) => ({ ...item, tags: ['outra'] }))
  // Em uma cópia, descobre onde o arquivo novo entraria.
  const trial = make()
  trial.folder.update(add)
  const paths = Object.keys(files(trial.dir)).filter((path) => path.includes('falha-na-gravacao') || path.includes(added.uid))
  expect(paths.length).toBeGreaterThanOrEqual(3)

  for (const path of paths) {
    const { dir, folder } = make()
    mkdirSync(join(dir, path), { recursive: true })
    writeFileSync(join(dir, path, 'ocupado'), '')
    const before = files(dir)
    expect(() => folder.update(add), path).toThrow()
    expect(changed(before, files(dir)), path).toEqual([])
  }
})

it('um código alterado à mão é marcado e não é sobrescrito', () => {
  const { dir, folder, reopen } = make()
  const spec = specOf(files(dir), 'Cupom dá desconto')
  appendFileSync(join(dir, spec), ' ')
  const read = reopen().read()
  expect(read.edited).toMatchObject([{ kind: 'teste', id: uid.coupon, name: 'Cupom dá desconto' }])
  expect(slashed(read.edited)).toEqual([spec])

  const before = files(dir)
  const both = (content: ProjectContent) =>
    edit(
      edit(content, uid.table, (item) => ({ ...item, name: 'Todos os cupons' })),
      uid.coupon,
      (item) => ({ ...item, steps: item.steps.slice(0, 3) }),
    )
  let caught: unknown
  try {
    folder.update(both)
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(EditedByHand)
  expect(slashed((caught as EditedByHand).files)).toEqual([spec])
  expect(changed(before, files(dir))).toEqual([])
  folder.update((content) => edit(content, uid.table, (item) => ({ ...item, name: 'Todos os cupons' })))
  expect(files(dir)[spec]).toBe(before[spec])
  expect(
    reopen()
      .read()
      .content.tests.map(({ name }) => name),
  ).toContain('Todos os cupons')
})

it('excluir um teste com o código alterado à mão pede a escolha antes', () => {
  const { dir, folder } = make()
  appendFileSync(join(dir, specOf(files(dir), 'Cupom dá desconto')), '// ajuste meu\n')
  const before = files(dir)
  expect(() => folder.update((content) => ({ ...content, tests: content.tests.filter((item) => item.uid !== uid.coupon) }))).toThrow(
    EditedByHand,
  )
  expect(changed(before, files(dir))).toEqual([])
})

it('manter o código deixa o arquivo como está e marca o item como manual', () => {
  const { dir, folder, reopen } = make()
  const spec = specOf(files(dir), 'Cupom dá desconto')
  appendFileSync(join(dir, spec), '// ajuste meu\n')
  const mine = files(dir)[spec]!
  folder.keepCode('teste', uid.coupon)
  const read = reopen().read()
  expect(read.content.tests.find((item) => item.uid === uid.coupon)!.manual).toBe(true)
  expect(read.edited).toEqual([])
  reopen().update((content) => edit(content, uid.table, (item) => ({ ...item, name: 'Todos os cupons' })))
  expect(files(dir)[spec]).toBe(mine)
})

it('gerar de novo guarda uma cópia do que havia', () => {
  const { dir, copies, folder, reopen } = make()
  const generated = files(dir)
  const spec = specOf(generated, 'Cupom dá desconto')
  appendFileSync(join(dir, spec), '// ajuste meu\n')
  const mine = files(dir)[spec]!
  const { copy } = folder.regenerate('teste', uid.coupon)
  expect(copy.startsWith(copies)).toBe(true)
  expect(Object.values(files(copy))).toContain(mine)
  expect(changed(generated, files(dir))).toEqual([])
  expect(reopen().read().edited).toEqual([])
})

it('uma tela e um fluxo alterados à mão também são protegidos', () => {
  const { dir, folder, reopen } = make()
  const all = Object.keys(files(dir))
  const page = all.find((path) => /^pages\/.*loja.*\.ts$/.test(path))!
  const flow = all.find((path) => /^flows\/.*entrar.*\.ts$/.test(path))!
  appendFileSync(join(dir, page), '\n')
  appendFileSync(join(dir, flow), '\n')
  expect(
    reopen()
      .read()
      .edited.map(({ kind }) => kind)
      .sort(),
  ).toEqual(['fluxo', 'tela'])
  const before = files(dir)
  expect(() =>
    folder.update((content) => ({
      ...content,
      screens: content.screens.map((screen) =>
        screen.id === 'tela-loja' ? { ...screen, elements: [{ ...COUPON, selectors: ['#outro'] }, APPLY] } : screen,
      ),
    })),
  ).toThrow(EditedByHand)
  expect(() =>
    folder.update((content) => ({
      ...content,
      methods: content.methods.map((method) => ({ ...method, steps: method.steps.slice(0, 2) })),
    })),
  ).toThrow(EditedByHand)
  expect(changed(before, files(dir))).toEqual([])
})

/** Estraga um item do projeto e confere que só ele é recusado, com o nome do arquivo, e fica como estava. */
function refused(spoil: (dir: string, file: string) => void) {
  const { dir, reopen } = make()
  const file = `.sentinelqa/testes/${uid.coupon}.json`
  spoil(dir, file)
  const before = files(dir)
  const read = reopen().read()
  expect(slashed(read.damaged)).toContain(file)
  expect(read.damaged.every(({ message }) => message.trim())).toBe(true)
  expect(read.content.tests.map(({ uid }) => uid)).toEqual([uid.table, uid.other])
  reopen().update((content) => edit(content, uid.table, (item) => ({ ...item, tags: ['nova'] })))
  expect(files(dir)[file]).toBe(before[file])
  const spec = specOf(before, 'Cupom dá desconto')
  expect(files(dir)[spec]).toBe(before[spec])
}
const rewrite = (dir: string, file: string, from: string, to: string) => {
  const text = readFileSync(join(dir, file), 'utf8')
  expect(text).toContain(from)
  writeFileSync(join(dir, file), text.replaceAll(from, to))
}

it('um arquivo danificado é recusado pelo nome e os demais seguem', () => {
  refused((dir, file) => writeFileSync(join(dir, file), '{ "name": '))
})

it('uma identidade que não combina com o nome do arquivo é recusada', () => {
  refused((dir, file) => rewrite(dir, file, uid.coupon, randomUUID()))
})

it('um elemento que não existe é recusado', () => {
  refused((dir, file) => rewrite(dir, file, 'el-cupom', 'el-nao-existe'))
})

it('um fluxo que não existe é recusado', () => {
  const { dir, reopen } = make()
  const file = `.sentinelqa/testes/${uid.other}.json`
  const text = readFileSync(join(dir, file), 'utf8')
  const flowId = reopen().read().content.methods[0]!.uid
  writeFileSync(join(dir, file), text.replaceAll(FLOW, 'Fluxo sumido').replaceAll(flowId, randomUUID()))
  const read = reopen().read()
  expect(slashed(read.damaged)).toContain(file)
  expect(read.content.tests.map(({ uid }) => uid)).toEqual([uid.coupon, uid.table])
})

it('um atalho no lugar de um arquivo do projeto é recusado', () => {
  const outside = join(temp('fora'), 'teste.json')
  refused((dir, file) => {
    renameSync(join(dir, file), outside)
    symlinkSync(outside, join(dir, file))
  })
})

it('um atalho no lugar de uma pasta não deixa gravar fora do projeto', () => {
  const { dir, folder } = make()
  const spec = specOf(files(dir), 'Cupom dá desconto')
  const outside = temp('fora')
  const moved = join(outside, 'pasta')
  renameSync(join(dir, dirname(spec)), moved)
  symlinkSync(moved, join(dir, dirname(spec)))
  const before = files(outside)
  expect(() => folder.update((content) => edit(content, uid.coupon, (item) => ({ ...item, steps: item.steps.slice(0, 3) })))).toThrow()
  expect(changed(before, files(outside))).toEqual([])
})

it('um caminho que sai da pasta é recusado, e nada fora dela muda', () => {
  const parent = temp()
  const dir = join(parent, 'projeto')
  const options = { secrets: vault().secrets, copies: temp('copias') }
  ProjectFolder.create(dir, sample(), options)
  writeFileSync(join(parent, 'fora.spec.ts'), 'arquivo de fora')
  const file = `.sentinelqa/testes/${uid.coupon}.json`
  const json = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Record<string, unknown>
  writeFileSync(join(dir, file), JSON.stringify({ ...json, arquivo: '../fora.spec.ts' }, null, 2))
  const project = new ProjectFolder(dir, options)
  const read = project.read()
  expect(slashed(read.damaged)).toContain(file)
  expect(read.content.tests.map(({ uid }) => uid)).toEqual([uid.table, uid.other])
  project.update((content) => ({ ...content, tests: content.tests.filter((item) => item.uid !== uid.table) }))
  expect(readFileSync(join(parent, 'fora.spec.ts'), 'utf8')).toBe('arquivo de fora')
  expect(readdirSync(parent).sort()).toEqual(['fora.spec.ts', 'projeto'])
  rmSync(parent, { recursive: true, force: true })
})

const typed = () => `Zq${randomUUID().slice(0, 8)}`
/** Cada formato com o valor secreto, e o que precisa voltar igual ao rodar. */
const SHAPES: [string, (value: string) => Partial<Extract<Step, { action: 'requisicao' }>>][] = [
  ['texto com aspas, barra e quebra de linha', (value) => ({ body: JSON.stringify({ senha: `${value}"x\\y\nz` }) })],
  ['escape desnecessário', (value) => ({ body: `{"senha": "${value}\\/a\\u00e7"}` })],
  ['lista de textos e de números', () => ({ body: '{"senhas": ["Zq11aa22bb", "Zq33cc44dd"], "tokens": [918273, 645546]}' })],
  ['objeto', (value) => ({ body: JSON.stringify({ senha: { tipo: 'fixa', valor: value } }) })],
  ['JSON dentro de texto', (value) => ({ body: JSON.stringify({ dados: JSON.stringify({ senha: `${value}"x` }) }) })],
  ['endereço dentro de um JSON', (value) => ({ body: JSON.stringify({ volta: `https://app.test/fim?token=${value}` }) })],
  ['XML', (value) => ({ body: `<acesso><senha>${value}</senha></acesso>` })],
  ['formulário com barra', (value) => ({ body: `usuario=ana&senha=${value}\\x` })],
  ['campo conferido', (value) => ({ fields: [{ path: 'data.token', value }, { path: 'data.nome', value: 'Ana' }] })],
  ['trecho conferido', (value) => ({ contains: `{"token":"${value}"}` })],
]
it.each(SHAPES)('senha em %s fica fora da pasta, e o passo roda igual', (_, shape) => {
  const value = typed()
  const step: Step = { action: 'requisicao', method: 'POST', url: `${SITE}/api/entrar`, status: 200, ...shape(value) }
  const content = sample()
  content.tests.push(test(randomUUID(), 'Senha no corpo', [{ action: 'abrir', url: `${SITE}/pedidos` }, step], 9))
  const { dir, values, reopen } = make(content)
  const all = Object.values(files(dir)).join('\n')
  for (const part of [value, 'Zq11aa22bb', 'Zq33cc44dd', '918273', '645546']) expect(all).not.toContain(part)
  const { tests, data } = reopen().read().content
  const saved = tests.find(({ name }) => name === 'Senha no corpo')!
  const known = data.map((item) => ({ ...item, value: values.get(secretKey('', item.name)) ?? item.value }))
  const ran = resolveSteps({ steps: saved.steps as LeafStep[] }, [], '', known)[0]![1]! as typeof step
  const same = (body = '') => (body.startsWith('{') ? JSON.parse(body) : body)
  expect({ ...ran, body: same(ran.body) }).toEqual({ ...step, body: same(step.body) })
  // Salvar de novo o que foi lido não muda nada.
  const before = files(dir)
  reopen().update((current) => current)
  expect(changed(before, files(dir))).toEqual([])
})

it('com um arquivo de dados danificado, salvar um dado avisa em vez de perder a mudança', () => {
  const { dir, reopen } = make(sample())
  const file = join(dir, 'data/dados.json')
  const before = readFileSync(file, 'utf8')
  writeFileSync(file, `${before.trimEnd()},\n`)
  const add = () => reopen().update((all) => ({ ...all, data: [...all.data, { name: 'NOVO', value: 'v', secret: false }] }))
  expect(add).toThrow('data/dados.json está danificado')
  // O que não depende dele continua sendo salvo.
  reopen().update((all) => ({ ...all, tests: all.tests.map((item, index) => (index ? item : { ...item, name: 'Outro nome' })) }))
  writeFileSync(file, before)
  add()
  expect(reopen().read().content.data.map(({ name }) => name)).toContain('NOVO')
})

/** Deixa a pasta como ficaria se o aplicativo fosse fechado à força no meio da gravação. */
function interrupted(moment: 'preparando' | 'trocando') {
  const { dir, folder, reopen } = make()
  const before = files(dir)
  folder.update((content) => ({
    ...edit(content, uid.coupon, (item) => ({ ...item, name: 'Cupom vencido' })),
    screens: content.screens.map((screen) => (screen.id === 'tela-loja' ? { ...screen, name: 'Vitrine' } : screen)),
  }))
  const after = files(dir)
  const mark = '.0a1b2c3d.novo'
  const put = (path: string, text: string) => (mkdirSync(dirname(join(dir, path)), { recursive: true }), writeFileSync(join(dir, path), text))
  const all = changed(before, after)
  const swap = all.filter((path) => after[path] !== undefined)
  const gone = all.filter((path) => after[path] === undefined)
  // A primeira troca já aconteceu; as outras estão prontas ao lado.
  const done = moment === 'trocando' ? swap.slice(0, 1) : []
  for (const path of all) {
    if (done.includes(path)) continue
    if (before[path] === undefined) rmSync(join(dir, path))
    else put(path, before[path])
    if (after[path] !== undefined) put(path + mark, after[path])
  }
  if (moment === 'trocando') put('.sentinelqa/gravacao.novo', JSON.stringify({ marca: mark, trocar: swap, apagar: gone }))
  return { dir, before, after, swap, gone, folder: reopen() }
}

it('uma gravação interrompida durante a troca é terminada ao abrir o projeto', () => {
  const { dir, after, swap, gone, folder } = interrupted('trocando')
  expect(swap.length).toBeGreaterThan(3)
  expect(gone.length).toBeGreaterThan(1)
  folder.recover()
  expect(files(dir)).toEqual(after)
  expect(folder.read()).toMatchObject({ damaged: [], edited: [] })
  folder.recover()
  expect(files(dir)).toEqual(after)
})

it('uma gravação interrompida antes da troca é descartada, sem tocar no que não é do aplicativo', () => {
  const { dir, before, folder } = interrupted('preparando')
  writeFileSync(join(dir, 'capitulo.novo'), 'meu')
  folder.recover()
  expect(files(dir)).toEqual({ ...before, 'capitulo.novo': 'meu' })
})

it('uma gravação pendente que aponta para fora da pasta não mexe em nada', () => {
  const { dir, folder } = make()
  const outside = join(dirname(dir), `fora-${randomUUID()}.txt`)
  writeFileSync(outside, 'fica')
  writeFileSync(join(dir, '.sentinelqa/gravacao.novo'), JSON.stringify({ marca: '.0a1b2c3d.novo', trocar: [], apagar: [`../${outside.split('/').at(-1)}`] }))
  expect(() => folder.recover()).toThrow('sai da pasta do projeto')
  expect(readFileSync(outside, 'utf8')).toBe('fica')
})

it('gravar não deixa arquivo provisório para trás', () => {
  const { dir, folder } = make()
  folder.update((content) => edit(content, uid.coupon, (item) => ({ ...item, name: 'Outro nome' })))
  expect(Object.keys(files(dir)).filter((path) => path.endsWith('.novo'))).toEqual([])
})

it('o arquivo principal danificado ou ausente é citado pelo nome', () => {
  const { dir, reopen } = make()
  const main = join(dir, '.sentinelqa', 'projeto.json')
  writeFileSync(main, '{}')
  expect(() => reopen().inspect()).toThrow('.sentinelqa/projeto.json: conteúdo inesperado em formato.')
  rmSync(main)
  expect(() => reopen().inspect()).toThrow('pode ter sido movida')
})
