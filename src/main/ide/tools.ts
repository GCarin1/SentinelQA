import { joinNames } from '../../shared/bug-template'
import { passedOnRetry } from '../../shared/history'
import { charsFor } from '../../shared/budget'
import { fitReferences, parsePlace } from '../agents/protocol'
import { BROWSER_LABEL, type BrowserId } from '../../shared/browsers'
import { TESTING_KNOWLEDGE } from '../../shared/knowledge'
import { bugToMarkdown } from '../../shared/markdown'
import { maskText } from '../../shared/mask'
import { signature } from '../../shared/methods'
import { describeStep, toGherkin, type TestCase } from '../../shared/steps'
import { dataNames, withoutSecrets } from '../../shared/data'
import { SEVERITIES, SEVERITY_LABEL, type BugText, type Severity } from '../../shared/types'
import type { Automation, IdeAgent } from '../automation'
import { visibleTest } from '../exporter'
import { normalizeUrl } from '../browsers/port'
import type { Store } from '../store'
import type { IdeDesk } from './desk'
import type { IdeSession } from './server'

export interface IdeEvents {
  bugChanged(id: number): void
  windowPosition(): { x: number; y: number }
}

type Args = Record<string, unknown>

const TITLES: Record<string, string> = {
  especificacoes_do_sistema: 'Especificações do sistema',
  metodos_existentes: 'Métodos existentes, para a ação usar-metodo',
  testes_existentes: 'Testes salvos',
  testes_relacionados:
    'Testes salvos ligados ao assunto. Se um já faz o que foi pedido, não refaça: indique o número dele. Para repetir um trecho, inclusive um login com a senha guardada, use a ação usar-passos',
  aprendizados: 'Aprendizados de pedidos anteriores',
  duvidas_abertas: 'Dúvidas em aberto, que esperam a resposta do usuário',
}

const string = (args: Args, key: string): string => {
  const value = args[key]
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Informe "${key}".`)
  return value.trim()
}
const integer = (args: Args, key: string): number => {
  const value = Number(args[key])
  if (!Number.isInteger(value)) throw new Error(`"${key}" deve ser um número inteiro.`)
  return value
}
const bugText = (args: Args): BugText => {
  const severity = args['severidade'] as Severity
  if (!SEVERITIES.includes(severity)) throw new Error(`"severidade" deve ser ${SEVERITIES.join(', ')}.`)
  return { title: string(args, 'titulo'), description: string(args, 'descricao'), severity }
}
const lastRun = ({ lastRun: run }: TestCase) => (!run ? 'nunca executado' : (run.ok ? `passou${passedOnRetry(run) ? ` só na ${run.attempts}ª tentativa` : ''}` : `falhou: ${run.message}`) + (run.environment ? `, em ${run.environment}` : ''))

/** Ferramentas que o agente da IDE usa. Rodam no mesmo motor dos agentes do aplicativo. */
export function createIdeSession(store: Store, automation: Automation, events: IdeEvents, desk: IdeDesk, client: string): IdeSession {
  const listener = desk.join(client)
  let agent: IdeAgent | null = null
  let closed = false
  const clean = (text: string) => (store.settings().mask ? maskText(text) : text)
  const gherkin = (test: TestCase) => {
    const { environments, mask, data: general, testStyle } = store.settings()
    const data = dataNames(environments, general)
    return clean(toGherkin(visibleTest(withoutSecrets(test, data), [], data, mask).test, testStyle.keywords))
  }
  const running = (): IdeAgent => {
    if (!agent) throw new Error('Nenhum navegador aberto. Use navegador_iniciar.')
    return agent
  }

  const tools: Record<string, (args: Args, onCancel: (cancel: () => void) => void) => Promise<string> | string> = {
    esperar_pedido: (_args, onCancel) => desk.wait(listener, onCancel),
    async responder_pedido(args, onCancel) {
      const answer = args['resposta']
      // Um agente pode mandar o JSON pedido como objeto, e não como texto.
      const text = answer && typeof answer === 'object' ? JSON.stringify(answer) : string(args, 'resposta')
      const used = desk.answer(listener, integer(args, 'id'), text)
      const next = await desk.wait(listener, onCancel)
      return used ? next : `Esse pedido já tinha sido encerrado, e a resposta foi descartada.\n\n${next}`
    },
    consultar_especificacoes(args) {
      const known = automation.known(String(args['assunto'] ?? ''), [])
      const rest = `Dados do ambiente de teste. Para usar um deles, escreva o nome entre os sinais no valor da ação. Preencha e crie registros com o que você já tem, sem pedir permissão, e não apague o que você não criou:\n${clean((known.data ?? []).join('\n')) || 'Nenhum.'}${known.nameRule ? `\n\nRegra para o nome de cada cenário: ${clean(known.nameRule)}` : ''}${known.reportRule ? `\n\nModelo do relato de bug:\n${clean(known.reportRule)}` : ''}\n\nPráticas de teste:\n${TESTING_KNOWLEDGE}`
      const room = charsFor(store.settings().contextLimits.remote) - rest.length - 1_800
      const blocks = fitReferences(known, room, known.mask).map(({ tag, text }) => `${TITLES[tag]}:\n${text}`)
      return [...blocks, rest].join('\n\n')
    },
    registrar_aprendizado: (args) => running().learn({ title: string(args, 'titulo'), content: string(args, 'texto') }),
    async navegador_iniciar(args) {
      const url = normalizeUrl(string(args, 'url'))
      const browser = (args['navegador'] ?? 'embutido') as BrowserId
      if (!(browser in BROWSER_LABEL)) throw new Error('Navegador desconhecido.')
      if ((args['largura'] === undefined) !== (args['altura'] === undefined)) throw new Error('Informe a largura e a altura juntas, ou nenhuma das duas.')
      const viewport =
        args['largura'] === undefined ? null : { width: size(integer(args, 'largura')), height: size(integer(args, 'altura')) }
      await agent?.finish()
      agent = null
      const started = await automation.startIde(
        { goal: string(args, 'objetivo'), browser, viewport, showWindow: args['mostrar_janela'] !== false, useLogin: args['usar_login'] === true, useProfile: args['usar_perfil'] === true },
        browser === 'embutido' ? null : events.windowPosition(),
        url,
      )
      // A IDE pode ter saído enquanto o navegador abria.
      if (closed) await started.finish()
      agent = started
      return started.act([{ acao: 'abrir', url }])
    },
    navegador_ler: () => running().read(),
    navegador_agir(args) {
      const actions = args['acoes']
      if (!Array.isArray(actions) || !actions.length || actions.length > 6) throw new Error('Envie de 1 a 6 ações em "acoes".')
      return running().act(actions)
    },
    salvar_teste(args) {
      const before = store.tests().map(({ id }) => id)
      const test = running().save({
        feature: string(args, 'funcionalidade'),
        name: string(args, 'cenario'),
        ...(Array.isArray(args['regras']) ? { rules: args['regras'].map(String) } : {}),
      })
      const outcome = before.includes(test.id) ? 'já cobre este cenário' : 'salvo'
      return [`Teste ${test.id} ${outcome}.`, gherkin(test), ...running().notes()].join('\n\n')
    },
    async navegador_encerrar() {
      // Fechar agora perderia o que a pessoa acabou de pedir.
      const notes = running().notes()
      if (notes.length) return `O navegador continua aberto: a pessoa escreveu antes de você encerrar.\n\n${notes.join('\n\n')}\n\nSiga a orientação e chame navegador_encerrar de novo.`
      await running().finish()
      agent = null
      return 'Navegador encerrado.'
    },
    listar_testes: () =>
      clean(store.tests().map((test) => `${test.id}. ${test.feature}: ${test.name} (${lastRun(test)})`).join('\n')) || 'Nenhum teste salvo.',
    ver_teste: (args) => gherkin(store.test(integer(args, 'id'))),
    async executar_teste(args) {
      const test = await automation.runTest(integer(args, 'id'), true)
      return clean(`Teste ${test.id} ${lastRun(test)}.`)
    },
    listar_bugs: () =>
      clean(store.bugs().map((bug) => `${bug.id}. [${SEVERITY_LABEL[bug.severity]}] ${bug.title}`).join('\n')) || 'Nenhum bug salvo.',
    ver_bug: (args) => bugToMarkdown(store.bug(integer(args, 'id')), store.settings().mask),
    async criar_bug(args) {
      const request = args['requisicao'] === undefined ? null : integer(args, 'requisicao')
      const id = await running().report(bugText(args), request, parsePlace(args['elemento']))
      if (id === null) return 'Este defeito já foi relatado.'
      events.bugChanged(id)
      const { missing = [] } = store.bug(id)
      return `Bug ${id} criado.${missing.length ? ` Faltou preencher: ${joinNames(missing)}. Complete com atualizar_bug.` : ''}`
    },
    atualizar_bug(args) {
      const { id } = store.updateBug(integer(args, 'id'), bugText(args))
      events.bugChanged(id)
      return `Bug ${id} atualizado.`
    },
  }

  return {
    async call(name, args, onCancel) {
      if (!Object.hasOwn(tools, name)) throw new Error(`Ferramenta desconhecida: ${name}. Reinicie a IDE depois de atualizar o SentinelQA.`)
      return tools[name]!(args, onCancel)
    },
    close() {
      closed = true
      void agent?.finish()
      // O que ela pegou e não respondeu volta à espera.
      desk.leave(listener)
    },
  }
}

function size(value: number): number {
  if (value < 200 || value > 4000) throw new Error('O viewport deve ter entre 200 e 4000 pixels em cada lado.')
  return value
}
