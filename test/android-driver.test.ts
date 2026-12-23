import { describe, expect, it } from 'vitest'
import { AppDriver, type Phone } from '../src/main/android/driver'
import { appTarget, readScreen } from '../src/shared/android'
import type { LeafStep } from '../src/shared/steps'
import { HEIGHT, tree, WIDTH } from './fake-android'

type View = Parameters<typeof tree>[0][number]
const view = (tag: string, at: Record<string, string>, y: number, height = 40, x = 0, width = 300): View => ({ tag: `android.widget.${tag}`, at, box: [x, y, width, height] })
const button = (id: string, text: string, y: number, extra: Record<string, string> = {}) => view('Button', { 'resource-id': id && `exemplo.loja:id/${id}`, text, clickable: 'true', ...extra }, y)
const byId = (id: string, label = id) => ({ label, selectors: [`app-id=exemplo.loja:id/${id}`] })

/** Celular em memória. A tela é o que `draw` devolve no momento. */
class Fake implements Phone {
  log: string[] = []
  pid = '100'
  keyboard = false
  scroll = 0
  typed = ''
  focus = false
  draw: () => View[] = () => []
  onTap: (x: number, y: number) => void = () => {}
  read = async () => readScreen(tree(this.draw()), true)
  tap = async (x: number, y: number) => {
    this.log.push(`tap ${x} ${y}`)
    this.onTap(x, y)
  }
  hold = async (x: number, y: number) => void this.log.push(`hold ${x} ${y}`)
  swipe = async (from: { y: number }, to: { y: number }) => {
    this.scroll = Math.max(0, Math.min(6, this.scroll + (from.y > to.y ? 1 : -1)))
  }
  key = async (code: number) => void this.log.push(`key ${code}`)
  setText = async (text: string) => void (this.typed = text)
  hideKeyboard = async () => {
    const shown = this.keyboard
    this.keyboard = false
    if (shown) this.log.push('hide')
    return shown
  }
  launch = async (app: string, clear: boolean) => (this.log.push(`launch ${app} ${clear}`), 0)
  tags = async () => this.sent
  sent: Awaited<ReturnType<Phone['tags']>> = []
  process = async () => this.pid
}

const run = (phone: Fake, steps: LeafStep[], clear = false) => new AppDriver(phone, clear).runAll([{ action: 'abrir-app', app: 'exemplo.loja' }, ...steps], new AbortController().signal)
const PASSED = { failedStep: null, message: null }

describe.concurrent('motor no aplicativo', { timeout: 30_000 }, () => {
  it('acha pelo identificador, pela descrição, pelo texto e pela dica', async () => {
    const phone = new Fake()
    phone.draw = () => [
      button('comprar', 'Comprar', 0),
      button('', '', 100, { 'content-desc': 'Favoritar' }),
      view('TextView', { text: 'Item 1' }, 200),
      view('EditText', { hint: 'Cupom', 'showing-hint': String(!phone.typed), text: phone.typed || 'Cupom', focused: String(phone.focus) }, 300),
    ]
    phone.onTap = (_, y) => {
      phone.focus = y >= 300
      phone.keyboard = phone.focus
    }
    const target = (selector: string) => ({ label: 'x', selectors: [selector] })
    expect(
      await run(phone, [
        { action: 'tocar', target: byId('comprar') },
        { action: 'segurar', target: target('app-descricao=Favoritar') },
        { action: 'tocar', target: target('app-texto=android.widget.TextView|Item 1') },
        { action: 'preencher', target: target('app-dica=Cupom'), value: 'promoção' },
        { action: 'ver-valor', target: target('app-dica=Cupom'), value: 'PROMOÇÃO' },
        { action: 'ver-texto', value: 'item 1' },
        { action: 'nao-ver-texto', value: 'Item 2' },
        { action: 'tecla', value: 'Enter' },
      ]),
    ).toEqual(PASSED)
    expect(phone.log).toEqual(['launch exemplo.loja false', 'tap 150 20', 'hold 150 120', 'tap 150 220', 'tap 150 320', 'hide', 'key 66'])
  })

  it('rola até o elemento, para baixo e para cima, e toca no que ficou fora da vista', async () => {
    const phone = new Fake()
    phone.draw = () => [view('ListView', { scrollable: 'true' }, 0, 600), ...[0, 1, 2].map((row) => button(`item${phone.scroll + row}`, `Item ${phone.scroll + row}`, row * 100))]
    expect(await run(phone, [{ action: 'rolar-ate', target: byId('item7') }])).toEqual(PASSED)
    expect(phone.scroll).toBe(5)
    expect(await run(phone, [{ action: 'tocar', target: byId('item1') }])).toEqual(PASSED)
    const missing = await run(phone, [{ action: 'rolar-ate', target: byId('item99', 'Item 99') }])
    expect(missing).toEqual({ failedStep: 1, message: 'O elemento "Item 99" não foi encontrado, mesmo rolando a tela.' })
  })

  it('explica por que não deu para usar o elemento', async () => {
    const phone = new Fake()
    phone.draw = () => [button('pagar', 'Pagar', 0, { enabled: 'false' }), button('mais', '+', 100), button('mais', '+', 200)]
    const [off, twice] = await Promise.all([run(phone, [{ action: 'tocar', target: byId('pagar', 'Pagar') }]), run(phone, [{ action: 'tocar', target: byId('mais', 'Mais') }])])
    expect(off.message).toBe('"Pagar" está desabilitado.')
    expect(twice.message).toBe('A tela tem 2 elementos iguais a "Mais", e não dá para saber qual usar.')
    expect(await run(phone, [{ action: 'ver-estado', target: byId('pagar'), state: 'desabilitado' }])).toEqual(PASSED)
  })

  it('diz quando o aplicativo fechou ou travou', async () => {
    const crash = async (after: (phone: Fake) => void) => {
      const phone = new Fake()
      phone.draw = () => [button('quebrar', 'Quebrar', 0)]
      phone.onTap = () => after(phone)
      return run(phone, [{ action: 'tocar', target: byId('quebrar') }, { action: 'ver-texto', value: 'Pronto' }])
    }
    const dialog = (...ids: string[]) => (phone: Fake) => (phone.draw = () => ids.map((id, index) => view('Button', { 'resource-id': `android:id/${id}`, text: id }, index * 50)))
    const [notice, frozen, gone, reopened] = await Promise.all([
      crash(dialog('aerr_close', 'aerr_restart')),
      crash(dialog('aerr_close', 'aerr_wait')),
      crash((phone) => (phone.pid = '')),
      crash((phone) => (phone.pid = '200')),
    ])
    expect(notice).toEqual({ failedStep: 1, message: 'O aplicativo fechou por um erro neste passo.' })
    expect(frozen).toEqual({ failedStep: 1, message: 'O aplicativo parou de responder neste passo.' })
    expect(gone).toEqual({ failedStep: 1, message: 'O aplicativo fechou sozinho neste passo.' })
    // Reaberto pelo Android, só o que falta na tela mostra o que houve.
    expect(reopened).toEqual({ failedStep: 2, message: 'O aplicativo fechou sozinho neste passo.' })
  })

  it('limpa os dados só na primeira abertura, e só com a opção ligada', async () => {
    const phone = new Fake()
    phone.draw = () => [button('a', 'A', 0)]
    await run(phone, [{ action: 'abrir-app', app: 'exemplo.loja' }], true)
    await run(phone, [])
    expect(phone.log).toEqual(['launch exemplo.loja true', 'launch exemplo.loja false', 'launch exemplo.loja false'])
  })

  it('toca no mesmo ponto em outro tamanho de tela', async () => {
    const phone = new Fake()
    phone.draw = () => [view('ImageView', {}, 0, HEIGHT, 0, WIDTH)]
    const { target, sure } = appTarget(readScreen(tree(phone.draw())), 180, 360)
    expect(sure).toBe(false)
    expect(target).toEqual({ label: 'ponto a 50% da largura e 50% da altura', selectors: ['app-ponto=500|500'] })
    await run(phone, [{ action: 'tocar', target }])
    expect(phone.log.at(-1)).toBe('tap 180 360')
  })
})

describe('elemento gravado', () => {
  const at = (views: View[], x: number, y: number) => appTarget(readScreen(tree(views)), x, y)

  it('prefere o que a pessoa vê e guarda mais de uma forma de achar', () => {
    expect(at([button('comprar', 'Comprar', 0)], 10, 10)).toMatchObject({
      sure: true,
      target: { label: 'Comprar', selectors: ['app-id=exemplo.loja:id/comprar', 'app-texto=android.widget.Button|Comprar'] },
    })
    // Em uma lista, o identificador se repete, e o texto distingue.
    expect(at([button('linha', 'Item 1', 0), button('linha', 'Item 2', 100)], 10, 110).target.selectors).toEqual(['app-texto=android.widget.Button|Item 2'])
  })

  it('sem nada que o distinga, guarda a posição e avisa', () => {
    expect(at([button('', '', 0), button('', '', 100)], 10, 110)).toMatchObject({ sure: false, target: { selectors: ['app-caminho=/hierarchy/android.widget.FrameLayout/android.widget.Button[2]'] } })
  })

  it('não leva o que estava escrito no campo', () => {
    const { target } = at([view('EditText', { 'resource-id': 'exemplo.loja:id/cpf', text: '123.456.789-09' }, 0)], 10, 10)
    expect(JSON.stringify(target)).not.toContain('123')
    expect(target.label).toBe('cpf')
  })
})
