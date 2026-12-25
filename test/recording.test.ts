import { expect, it } from 'vitest'
import { Recorder, type RecordableBrowser } from '../src/main/recorder'
import { addRecorded, checkFrom, type Picked, type Recorded, type Recording } from '../src/shared/recording'
import type { Step, TestCase } from '../src/shared/steps'

const target = (id: string) => ({ label: id, selectors: [`#${id}`] })
const play = (...events: Exclude<Recorded, { type: 'aviso' }>[]) => events.reduce<Step[]>(addRecorded, [])
const typed = (id: string, value: string, secret = false) => ({ type: 'preencher', target: target(id), value, secret }) as const

it('junta o clique no campo e cada letra em um preenchimento', () => {
  expect(play({ type: 'clicar', target: target('email') }, typed('email', 'a'), typed('email', 'an'), typed('senha', 'x', true))).toEqual([
    { action: 'preencher', target: target('email'), value: 'an' },
    { action: 'preencher', target: target('senha'), value: 'x', secret: true },
  ])
})

it('uma tecla sem foco conhecido ganha o clique que põe o foco', () => {
  const key = (value: string) => ({ type: 'tecla', value, target: target('busca') }) as const
  expect(play(typed('busca', 'a'), key('ArrowDown'), key('Enter')).map(({ action }) => action)).toEqual(['preencher', 'tecla', 'tecla'])
  expect(play(typed('outro', 'a'), key('Enter')).map(({ action }) => action)).toEqual(['preencher', 'clicar', 'tecla'])
})

it('o duplo clique toma o lugar dos dois cliques, e o arrasto vira pegar e soltar', () => {
  const click = { type: 'clicar', target: target('linha') } as const
  const double = { type: 'duplo-clique', target: target('linha') } as const
  expect(play(click, click, click, double).map(({ action }) => action)).toEqual(['clicar', 'duplo-clique'])
  expect(play({ ...click, target: target('outra') }, click, double).map(({ action }) => action)).toEqual(['clicar', 'duplo-clique'])
  expect(play({ type: 'arrastar', target: target('a'), to: target('b') })).toEqual([
    { action: 'arrastar', target: target('a') },
    { action: 'soltar', target: target('b') },
  ])
  const hover = { type: 'passar-mouse', target: target('menu') } as const
  expect(play(hover, hover, click).map(({ action }) => action)).toEqual(['passar-mouse', 'clicar'])
})

it('a verificação usa o texto, cortado em palavra inteira quando é longo', () => {
  expect(checkFrom({ text: 'Bem-vinda', target: target('x') })).toEqual({ action: 'ver-texto', value: 'Bem-vinda' })
  expect(checkFrom({ text: '', target: target('x') })).toEqual({ action: 'ver-elemento', target: target('x') })
  const long = checkFrom({ text: 'palavra '.repeat(40).trim(), target: target('x') }) as { value: string }
  expect(long.value.length).toBeLessThanOrEqual(120)
  expect(long.value.endsWith('palavra')).toBe(true)
  expect((checkFrom({ text: 'x'.repeat(300), target: target('x') }) as { value: string }).value).toHaveLength(120)
})

it('grava, desfaz, salva e libera o navegador', async () => {
  let onEvent!: (event: Recorded) => void
  let pick!: (picked: Picked) => void
  let url = ''
  let held = 0
  let state: Recording | null = null
  const saved: unknown[] = []
  const browser: RecordableBrowser = {
    get url() { return url },
    viewport: { width: 390, height: 844 },
    startCapture: async (handler) => void (onEvent = handler),
    stopCapture: async () => {},
    pickElement: async (handler) => void (pick = handler),
  }
  const recorder = new Recorder(
    browser,
    () => (held++, () => held--),
    (test) => (saved.push(test), test as TestCase),
    (next) => (state = next),
  )
  await expect(recorder.start()).rejects.toThrow('Abra o sistema')
  expect(held).toBe(0)

  url = 'https://app.test/'
  await recorder.start()
  await expect(recorder.start()).rejects.toThrow('Já existe')
  await expect(recorder.finish('Acesso', 'Entrar')).rejects.toThrow('Nada foi gravado')
  onEvent({ type: 'preencher', target: target('senha'), value: 's3nh4', secret: true })
  expect(JSON.stringify(state)).not.toContain('s3nh4')
  onEvent({ type: 'aviso', reason: 'quadro' })
  expect(state).toMatchObject({ hasCheck: false, warning: expect.stringContaining('iframe') })
  onEvent({ type: 'clicar', target: target('errado') })
  recorder.undo()
  await recorder.check()
  pick({ text: 'Olá', target: target('saida') })
  expect(state).toMatchObject({ hasCheck: true, warning: null })
  await recorder.finish(' Acesso ', 'Entrar')
  expect(saved).toEqual([
    {
      feature: 'Acesso',
      name: 'Entrar',
      viewport: { width: 390, height: 844 },
      steps: [
        { action: 'abrir', url: 'https://app.test/' },
        { action: 'preencher', target: target('senha'), value: 's3nh4', secret: true },
        { action: 'ver-texto', value: 'Olá' },
      ],
    },
  ])
  expect([held, state]).toEqual([0, null])
  onEvent({ type: 'clicar', target: target('depois') })
  expect(state).toBeNull()
})
