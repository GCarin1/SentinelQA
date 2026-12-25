import { isSlow, measureTime, secondsText, TIME_LABEL, type MeasuredTime } from '../shared/page-time'
import { writeTestFile } from './browsers/upload'
import { KEYS, type ElementState, type LeafStep, type Target } from '../shared/steps'
import { tagProblem } from '../shared/analytics-rules'
import { checkField, pathParts, valueToKeep, type Kept } from '../shared/response'
import { isSecretName, mapTexts, redact, secretHeader, type Datum } from '../shared/data'
import type { Simulation } from '../shared/simulate'
import { toFound, type RawIssue } from '../shared/accessibility'
import { judge, localDay, problemsMessage, type Problem, type ProblemKind } from '../shared/problems'
import { toProblems, type SecurityReport } from '../shared/security'
import { AUDIT } from './axe'
import type { BrowserPort } from './browsers/port'
import { CLICK_TOUCH, ENTER_TOUCH, FIND_FILE, HAS_TEXT, LOCATE, IS_REFUSED, OPTION_TOUCH, PREPARE_FILL, SELECT_OPTION, SNAPSHOT, TARGET_HAS } from './driver-scripts'

export const STEP_TIMEOUT = 6_000
/** Prazo para abrir uma página ou receber a resposta de um passo de API. */
export const PAGE_TIMEOUT = 30_000
/** Um sistema lento ainda está respondendo: o passo espera mais, sem passar deste limite nem da espera escolhida, se ela for maior. */
const BUSY_TIMEOUT = 20_000
export const POLL = 150
/** O Google Analytics junta os eventos e os envia alguns segundos depois da ação. */
export const TAG_TIMEOUT = 15_000

export interface PageElement {
  kind: string
  label: string
  value: string
  options: string[]
  disabled: boolean
  /** Regras declaradas no campo e o motivo da recusa, quando há. */
  notes?: string[]
  selectors: string[]
}

export interface PageSnapshot {
  url: string
  title: string
  text: string
  elements: PageElement[]
  /** É a tela de um aplicativo: `url` traz o pacote, e `text`, só avisos. */
  app?: boolean
}

interface Located {
  state: 'ausente' | 'escondido' | 'repetido' | 'desabilitado' | 'encoberto' | 'pronto'
  /** O que está na frente do elemento encoberto. */
  by?: string
  /** Quantos elementos servem, quando não dá para escolher um. */
  count?: number
  x: number
  y: number
  tag: string
  type: string
}

export type ScreenStep = Extract<LeafStep, { action: 'ver-tela' }>

export class Cancelled extends Error {
  constructor() {
    super('Execução interrompida.')
  }
}

export interface Waits {
  step: number
  page: number
}

/** Falha que uma nova tentativa não resolve, porque falta uma ação da pessoa. */
export class NeedsPerson extends Error {}

/** O que uma ação está prestes a acionar, lido da tela. */
export interface Touch {
  /** Do elemento sob o ponto para fora. `key` diz qual ele é, também entre outros iguais. */
  items: { names: string[]; key: string }[]
  /** O alvo é um campo: o rótulo dele não diz o que a ação faz. */
  field: boolean
  /** A ação cai em um quadro que não dá para ler. */
  blind: boolean
  /** Endereços de links e formulários acionados. */
  urls: { url: string; get: boolean }[]
}

/** Confere cada ação no último instante e lança o motivo quando ela não pode acontecer. */
export interface Guard {
  readonly active: boolean
  touch(found: Touch): Promise<void>
  /** Uma requisição direta foi redirecionada. */
  follow(url: string): void
}

/** O que é igual em um site e em um aplicativo: a ordem dos passos e a espera. */
export abstract class StepRunner {
  /** Esperas em ms. Só a execução e a depuração de um teste as trocam: no agente, cada erro custaria mais tempo. */
  waits: Waits = { step: STEP_TIMEOUT, page: PAGE_TIMEOUT }

  /** Limites do agente. Um teste executado pela pessoa não tem. */
  guard: Guard | null = null

  /** Com limites, confere o que vai ser acionado. A leitura só acontece quando há o que conferir. */
  protected async check(read: () => Promise<Touch>): Promise<void> {
    if (this.guard?.active) await this.guard.touch(await read())
  }

  /** Valores guardados das respostas. Um com nome de senha não aparece em nenhuma mensagem. */
  readonly kept = new Map<string, { value: string; secret: boolean }>()

  protected keep({ name, path }: Kept, value: string): void {
    this.kept.set(name, { value, secret: [name, ...(pathParts(path) ?? [])].some(isSecretName) })
  }

  /** O passo com os valores guardados no lugar dos nomes. */
  fill(step: LeafStep): LeafStep {
    if (!this.kept.size) return step
    return mapTexts(step, (text, encode = String) =>
      text.replace(/<([^<>]+)>/g, (literal, name: string) => {
        const found = this.kept.get(name)
        return found ? encode(found.value) : literal
      }),
    )
  }

  /** Tira de um texto os valores guardados que são secretos. */
  hide(text: string): string {
    return redact(text, { steps: [], examples: null }, this.secretsKept())
  }

  secretsKept(): Datum[] {
    return [...this.kept].flatMap(([name, item]) => (item.secret ? [{ name, ...item }] : []))
  }

  /** O sistema ainda está respondendo. */
  protected abstract get busy(): boolean
  abstract perform(step: LeafStep, signal: AbortSignal): Promise<void>

  /** Executa os passos em ordem e para no primeiro que falhar. */
  async runAll(
    steps: LeafStep[],
    signal: AbortSignal,
    onStep?: (index: number) => void | Promise<void>,
  ): Promise<{ failedStep: number | null; message: string | null; needsPerson?: boolean }> {
    for (const [index, step] of steps.entries()) {
      await onStep?.(index)
      try {
        await this.perform(this.fill(step), signal)
      } catch (error) {
        return { failedStep: index, message: this.hide((error as Error).message), ...(error instanceof NeedsPerson && { needsPerson: true }) }
      }
    }
    return { failedStep: null, message: null }
  }

  protected async until(signal: AbortSignal, check: () => Promise<boolean>, message: () => string, patience = this.waits.step): Promise<void> {
    const start = Date.now()
    for (;;) {
      if (signal.aborted) throw new Cancelled()
      // Uma navegação no meio da leitura invalida o contexto: a próxima volta lê de novo.
      if (await check().catch(() => false)) return
      const waited = Date.now() - start
      if (waited > Math.max(BUSY_TIMEOUT, patience) || (waited > patience && !this.busy)) throw new Error(message())
      await delay(POLL)
    }
  }
}

/** Motor único de automação em sites: agente, ponte MCP e reexecução de testes passam por aqui. */
export class Driver extends StepRunner {
  private simulations: Simulation[] = []
  /** Um evento de antes do cenário não vale para ele. */
  private since = Date.now()

  constructor(
    private browser: BrowserPort,
    /** Confere a tela com a imagem aprovada, ou lança a diferença. Só existe na execução de um teste salvo. */
    private compareScreen: ((step: ScreenStep, shoot: () => Promise<Buffer>) => Promise<void>) | null = null,
    /** Recebe o que cada verificação encontrou, também quando o passo passa. */
    private onProblems: ((problems: Omit<Problem, 'step' | 'part'>[], checked: { kind: ProblemKind; url: string; base?: string }) => void) | null = null,
    /** Recebe cada tempo medido, também quando passa do limite. */
    private onTime: ((time: MeasuredTime) => void) | null = null,
  ) {
    super()
  }

  protected get busy(): boolean {
    return this.browser.busy
  }

  /** Outro cenário vai começar na mesma página. */
  restart(): void {
    this.since = Date.now()
    // Sozinho, um cenário não teria o que outro guardou.
    this.kept.clear()
  }

  /** Volta às respostas reais. */
  async stopSimulating(): Promise<void> {
    this.simulations = []
    await this.browser.simulate([])
  }

  async snapshot(): Promise<PageSnapshot> {
    await this.settle()
    return this.browser.evaluate<PageSnapshot>(SNAPSHOT)
  }

  /** Onde foi pego o que está sendo arrastado. */
  private held: { x: number; y: number } | null = null

  /** Devolve ao lugar o que ficou preso ao mouse. */
  private async letGo(): Promise<void> {
    const from = this.held
    this.held = null
    if (from) await this.browser.drop(from.x, from.y).catch(() => {})
  }

  async perform(step: LeafStep, signal: AbortSignal): Promise<void> {
    if (step.action !== 'soltar') await this.letGo()
    if (signal.aborted) throw new Cancelled()
    switch (step.action) {
      case 'abrir':
        await this.browser.open(step.url, signal, this.waits.page)
        break
      case 'voltar':
      case 'recarregar':
        // A resposta precisa sair antes de a página ir embora.
        await this.browser.evaluate(`void setTimeout(() => ${step.action === 'voltar' ? 'history.back()' : 'location.reload()'}, 0)`)
        break
      case 'clicar': {
        const { x, y } = await this.ready(step.target, signal)
        await this.check(() => this.browser.evaluate(CLICK_TOUCH(x, y)))
        await this.browser.click(x, y)
        break
      }
      case 'duplo-clique': {
        const { x, y } = await this.ready(step.target, signal)
        await this.check(() => this.browser.evaluate(CLICK_TOUCH(x, y)))
        await this.browser.click(x, y, 2)
        break
      }
      case 'passar-mouse': {
        const { x, y } = await this.ready(step.target, signal)
        await this.browser.hover(x, y)
        break
      }
      case 'arrastar': {
        const { x, y } = await this.ready(step.target, signal)
        await this.browser.hold(x, y)
        this.held = { x, y }
        break
      }
      case 'soltar': {
        if (!this.held) throw new Error('Nada está sendo arrastado. O passo anterior precisa ser "arrastar".')
        try {
          const { x, y } = await this.ready(step.target, signal)
          // Soltar em uma lixeira exclui, como um clique nela.
          await this.check(() => this.browser.evaluate(CLICK_TOUCH(x, y)))
          this.held = null
          await this.browser.drop(x, y)
        } catch (error) {
          await this.letGo()
          throw error
        }
        break
      }
      case 'preencher': {
        if (step.secret && !step.value) throw new NeedsPerson(`Falta informar a senha de teste para "${step.target.label}".`)
        await this.ready(step.target, signal)
        const mode = await this.browser.evaluate<string>(PREPARE_FILL(step.value))
        if (mode === 'incompativel') throw new Error(`"${step.target.label}" não aceita este texto.`)
        if (mode === 'digitar' && step.value) await this.browser.insertText(step.value)
        break
      }
      case 'enviar-arquivo': {
        await this.ready(step.target, signal)
        const found = await this.browser.evaluate<string>(FIND_FILE)
        if (found !== 'pronto') throw new Error(found === 'varios' ? `Há mais de um campo de arquivo perto de "${step.target.label}". Escolha um elemento mais próximo do campo.` : `Não há um campo de arquivo ligado a "${step.target.label}".`)
        await this.browser.putFile(writeTestFile(step))
        break
      }
      case 'selecionar': {
        await this.ready(step.target, signal)
        await this.check(() => this.browser.evaluate(OPTION_TOUCH(step.value)))
        const result = await this.browser.evaluate<string>(SELECT_OPTION(step.value))
        if (result !== 'pronto') throw new Error(`"${step.target.label}" não tem a opção "${step.value}".`)
        break
      }
      case 'tecla':
        if (!(KEYS as readonly string[]).includes(step.value)) throw new Error(`Tecla não suportada. Use: ${KEYS.join(', ')}.`)
        if (step.value === 'Enter') await this.check(() => this.browser.evaluate(ENTER_TOUCH))
        if (step.value.startsWith('Arrow')) await this.check(() => this.browser.evaluate(OPTION_TOUCH(null, step.value === 'ArrowDown' ? 1 : -1)))
        await this.browser.pressKey(step.value)
        break
      case 'ver-texto':
      case 'nao-ver-texto': {
        const expected = step.action === 'ver-texto'
        // A ausência só vale depois que a página terminou de carregar.
        if (!expected) await this.settle(this.waits.step)
        await this.until(signal, async () => (await this.browser.evaluate<boolean>(HAS_TEXT(step.value))) === expected, () =>
          expected ? `O texto "${step.value}" não apareceu na página.` : `O texto "${step.value}" apareceu na página.`,
        )
        return
      }
      case 'ver-evento': {
        const problem = () => tagProblem(this.browser.tags(this.since), step.event, step.params ?? [])
        await this.until(signal, async () => problem() === null, () => problem() ?? '', TAG_TIMEOUT)
        return
      }
      case 'ver-elemento':
        await this.until(
          signal,
          async () => !['ausente', 'escondido'].includes((await this.locate(step.target)).state),
          () => `O elemento "${step.target.label}" não apareceu na página.`,
        )
        return
      case 'ver-valor':
        await this.until(
          signal,
          async () => !['ausente', 'escondido', 'repetido'].includes((await this.locate(step.target)).state) && (await this.browser.evaluate<boolean>(TARGET_HAS(step.value))),
          () => `"${step.target.label}" não mostra "${step.value}".`,
        )
        return
      case 'ver-estado':
        await this.until(
          signal,
          () => this.inState(step.target, step.state),
          () => `"${step.target.label}" não está ${step.state}.`,
        )
        return
      case 'ver-url':
        await this.until(
          signal,
          async () => this.browser.url.includes(step.value),
          () => `O endereço é ${this.browser.url} e não contém "${step.value}".`,
        )
        return
      case 'requisicao': {
        const blank = Object.entries(step.headers ?? {}).find(([name, value]) => secretHeader(name, value)?.secret === '')
        if (blank) throw new NeedsPerson(`Falta o valor do cabeçalho ${blank[0]}. Preencha em Editar passos.`)
        const response = await this.browser.fetch(step, signal, this.waits.page, this.guard?.active ? (url) => this.guard?.follow(url) : undefined)
        if (response.status !== step.status) {
          throw new Error(`A requisição retornou ${response.status}, e o esperado era ${step.status}.`)
        }
        if (step.contains && !response.body.includes(step.contains)) {
          throw new Error(`A resposta não contém "${step.contains}".`)
        }
        for (const field of step.fields ?? []) {
          const problem = checkField(response.body, field)
          if (problem) throw new Error(problem)
        }
        for (const item of step.save ?? []) this.keep(item, valueToKeep(response.body, item))
        return
      }
      case 'simular': {
        const { action: _action, ...rule } = step
        this.simulations = [...this.simulations, rule]
        await this.browser.simulate(this.simulations)
        return
      }
      case 'parar-simulacao':
        await this.stopSimulating()
        return
      case 'ver-tela':
        if (!this.compareScreen) throw new Error('A comparação com a tela aprovada só acontece na execução de um teste salvo.')
        await this.settle(this.waits.step)
        await this.compareScreen(step, () => this.browser.stillShot(step.ignore ?? []))
        return
      case 'ver-tempo': {
        await this.settle(this.waits.page)
        const read = () => this.browser.evaluate<number | null>(measureTime(JSON.stringify(step.metric)))
        let ms = await read()
        if (ms === null) await this.until(signal, async () => (ms = await read()) !== null, () => 'A página não terminou de carregar.', this.waits.page)
        if (ms! < 0) throw new Error('Este navegador não mediu quando o conteúdo principal apareceu. Meça o carregamento da página.')
        const { metric, limit } = step
        const page = URL.canParse(this.browser.url) ? new URL(this.browser.url).pathname : ''
        this.onTime?.({ metric, limit, page, ms: Math.round(ms!) })
        if (isSlow({ ms: ms!, limit })) throw new Error(`${TIME_LABEL[metric]} em ${secondsText(ms!)}, e o limite é ${secondsText(limit * 1000)}.`)
        return
      }
      case 'ver-seguranca': {
        await this.settle(this.waits.step)
        let report: SecurityReport
        try {
          report = await this.browser.checkSecurity()
        } catch (error) {
          throw new Error(`A análise de segurança não terminou: ${(error as Error).message.split('\n')[0]}`)
        }
        if (signal.aborted) throw new Cancelled()
        const problems = judge(toProblems(report.findings), step.impact, step.accepted ?? [], localDay(new Date()))
        this.onProblems?.(problems, { kind: 'seguranca', url: report.url, base: report.base })
        const message = problemsMessage(problems, step.impact, 'seguranca')
        if (message) throw new Error(message)
        return
      }
      case 'ver-acessibilidade': {
        if ('target' in step)
          await this.until(
            signal,
            async () => !['ausente', 'escondido', 'repetido'].includes((await this.locate(step.target)).state),
            () => `O elemento "${step.target.label}" não apareceu na página, ou há mais de um.`,
          )
        await this.settle(this.waits.step)
        let raw: RawIssue[]
        try {
          raw = await this.browser.evaluate<RawIssue[]>(AUDIT(step.level, 'target' in step))
        } catch (error) {
          throw new Error(`A verificação de acessibilidade não terminou: ${(error as Error).message.split('\n')[0]}`)
        }
        if (signal.aborted) throw new Cancelled()
        const problems = judge(toFound(raw), step.impact, step.accepted ?? [], localDay(new Date()))
        this.onProblems?.(problems, { kind: 'acessibilidade', url: this.browser.url })
        const message = problemsMessage(problems, step.impact)
        if (message) throw new Error(message)
        return
      }
      default:
        throw new Error('Este passo só funciona em um teste de aplicativo.')
    }
    await this.settle()
  }

  private async inState(target: Target, state: ElementState): Promise<boolean> {
    const found = await this.locate(target)
    if (['ausente', 'escondido', 'repetido'].includes(found.state)) return false
    if (state === 'recusado') return this.browser.evaluate<boolean>(IS_REFUSED)
    return (found.state === 'desabilitado') === (state === 'desabilitado')
  }

  private locate(target: Target): Promise<Located> {
    return this.browser.evaluate<Located>(LOCATE(target.selectors))
  }

  private async ready(target: Target, signal: AbortSignal): Promise<Located> {
    let found: Located | null = null
    await this.until(
      signal,
      async () => {
        found = await this.locate(target)
        return found.state === 'pronto'
      },
      () => {
        switch (found?.state) {
          case 'desabilitado':
            return `"${target.label}" está desabilitado.`
          case 'encoberto':
            return `"${target.label}" está encoberto por outro elemento${found.by ? `: "${found.by}"` : ''}.`
          case 'escondido':
            return `O elemento "${target.label}" existe na página, mas está escondido.`
          case 'repetido':
            return `A página tem ${found.count} elementos iguais a "${target.label}", e não dá para saber qual usar.`
          default:
            return `O elemento "${target.label}" não foi encontrado em ${pageName(this.browser.url)}.`
        }
      },
    )
    return found!
  }

  /**
   * Espera a página parar: sem carregamento nem requisição de dados pendente.
   * Depois de uma ação, uma espera maior não vale: um site que nunca para de chamar a API a gastaria em cada passo.
   */
  private async settle(patience = Math.min(STEP_TIMEOUT, this.waits.step)): Promise<void> {
    await delay(POLL)
    const limit = Date.now() + patience
    for (let quiet = 0; quiet < 2 && Date.now() < limit; await delay(POLL)) quiet = this.browser.busy ? 0 : quiet + 1
  }
}

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Endereço sem o que vem depois do caminho, que pode ter dados. */
function pageName(url: string): string {
  if (!URL.canParse(url)) return 'uma página em branco'
  const { host, pathname } = new URL(url)
  return `${host}${pathname}`
}
