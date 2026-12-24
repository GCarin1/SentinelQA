import { expandStep, type Method } from '../../shared/methods'
import type { LeafStep, Step } from '../../shared/steps'
import type { Viewport } from '../../shared/types'
import type { PageSnapshot } from '../driver'
import type { PlannedScenario } from './protocol'

/** Login feito pelo agente: os passos e o endereço em que o sistema o deixou. */
export interface Entry {
  steps: Step[]
  url: string
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const secrets = (leaves: LeafStep[]) => leaves.flatMap((leaf) => (leaf.action === 'preencher' && leaf.secret ? [leaf] : []))

export const usesPassword = (step: Step, methods: Method[]): boolean => secrets(expandStep(step, methods)).length > 0
export const asksPassword = ({ elements }: PageSnapshot): boolean => elements.some(({ kind }) => kind === 'input password')

/** O caminho até aqui é um login recém-enviado. Um cadastro também tem senha, mas pede outras coisas. */
export function isLogin(steps: Step[], methods: Method[]): boolean {
  const leaves = steps.flatMap((step) => expandStep(step, methods))
  const at = leaves.findIndex((leaf) => leaf.action === 'preencher' && leaf.secret)
  const typed = leaves.filter(({ action }) => action === 'preencher')
  const [password, ...others] = secrets(leaves)
  return (
    leaves[0]?.action === 'abrir' && password !== undefined && !others.length && typed.length <= 3 &&
    !/nov[ao]|confirm|repet|criar|cadastr/.test(plain(password.target.label)) &&
    leaves.slice(at + 1).some(({ action }) => action === 'clicar' || action === 'tecla')
  )
}

export const isLogout = (step: Step): boolean => step.action === 'clicar' && /^(\w+ )?(sair|logout|log out|desconectar|encerrar sessao|trocar de conta)\b/.test(plain(step.target.label))

/** O cenário confere a própria entrada, então precisa começar do lado de fora. */
export const aboutLogin = (scenario: string): boolean => /\b(login|logar|senha|autentica\w*|deslogad\w*|sem entrar|sem acesso|sessao expirada)\b/.test(plain(scenario))

/** O pedido inteiro é sobre a tela de login, e não só passa por ela. */
export const testsLogin = (goal: string): boolean => /\b(test\w*|valid\w*|verifi\w*|explor\w*|confir\w*|cenarios?)\s+(\w+\s+){0,3}(login|senha|autentica\w*)\b/.test(plain(goal))

export const SCREENS = {
  notebook: { width: 1366, height: 768 },
  tablet: { width: 768, height: 1024 },
  celular: { width: 390, height: 844 },
} as const satisfies Record<string, Viewport>
export type Screen = keyof typeof SCREENS

export const screenOf = ({ width }: Viewport): Screen => (width < 600 ? 'celular' : width < 1100 ? 'tablet' : 'notebook')

/** A pessoa pediu mais de um agente ou mais de um tamanho de tela. Só o texto dela decide: abrir agentes custa dinheiro. */
export function asksTeam(goal: string): boolean {
  const text = plain(goal)
  const screens = [/\b(notebook|desktop|computador|web)\b/, /\b(mobile|celular|smartphone)\b/, /\btablet\b/].filter((kind) => kind.test(text)).length
  return screens > 1 || /\b(dois|tres|quatro|[2-4]|varios|outro|segundo|mais um) agentes?\b/.test(text)
}

export interface Planned extends PlannedScenario {
  done: boolean
}

const words = (text: string) => new Set(plain(text).match(/[a-z\d]{4,}/g) ?? [])

/** Marca o cenário do plano que acabou de ser salvo: o de nome mais parecido ou, sem nenhum, o próximo. */
export function finish(plan: Planned[], name: string): void {
  const saved = words(name)
  const open = plan.filter(({ done }) => !done)
  const score = (item: Planned) => [...words(item.name)].filter((word) => saved.has(word)).length
  const best = open.reduce<Planned | undefined>((top, item) => (score(item) > (top ? score(top) : 0) ? item : top), undefined) ?? open[0]
  if (best) best.done = true
}

/** Rodadas seguidas sem nada novo até a IA ser cobrada e até o agente parar. */
export const WARN_AFTER = 3
export const STOP_AFTER = 9

/** Percebe quando as rodadas só repetem telas e ações já vistas. */
export class Progress {
  idle = 0
  private seen = new Set<string>()
  private failures = new Map<string, number>()

  /** Uma tela ou uma ação que ainda não apareceu é avanço. */
  round(facts: string[]): void {
    const fresh = facts.filter((fact) => !this.seen.has(fact))
    fresh.forEach((fact) => this.seen.add(fact))
    this.idle = fresh.length ? 0 : this.idle + 1
  }

  restart(): void {
    this.idle = 0
  }

  failed(label: string, screen: string): void {
    const key = `${label}\n${screen}`
    this.failures.set(key, (this.failures.get(key) ?? 0) + 1)
  }

  /** A mesma ação, na mesma tela, daria no mesmo. */
  hopeless(label: string, screen: string): boolean {
    return (this.failures.get(`${label}\n${screen}`) ?? 0) >= 2
  }
}

export const signatureOf = ({ url, elements }: PageSnapshot): string => `${url}\n${elements.map(({ kind, label, value, disabled }) => `${kind}|${label}|${value}|${disabled}`).join('\n')}`

export interface Focus {
  goal: string
  /** Última orientação da pessoa durante a execução. */
  guidance: string | null
  viewport: Viewport | null
  plan: Planned[]
  entered: boolean
  /** Telas em que outros agentes já fazem este mesmo pedido. */
  others: Viewport[]
  /** O pedido cita outras telas ou agentes, e ninguém os abriu ainda. */
  team: boolean
  idle: number
  /** O que a pessoa não deixa o agente fazer. */
  limits?: string
}

const size = (viewport: Viewport) => `${viewport.width} x ${viewport.height}, ${screenOf(viewport)}`

/** Lembrete no fim de cada pedido: o que foi pedido, onde o agente está no plano e o que não repetir. */
export function focusText({ goal, guidance, viewport, plan, entered, others, team, idle, limits }: Focus): string {
  const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit)}...` : text)
  const next = plan.findIndex(({ done }) => !done)
  const saved = plan.filter(({ done }) => done).length
  return [
    `Pedido: ${cut(goal, 500)}`,
    guidance && `Última orientação do usuário: ${cut(guidance, 300)}`,
    limits,
    viewport && `Sua tela: ${size(viewport)}. Você não troca o tamanho dela.`,
    others.length > 0 && `Outro agente já faz este mesmo pedido (${others.map(size).join('; ')}). Faça só a sua tela e não abra outros.`,
    team && `O pedido fala de mais de um agente ou tela. Inclua nesta resposta "outros_agentes": [ {"tela": "${Object.keys(SCREENS).join('|')}", "pedido": "a parte que esse agente faz, completa, sem senha"} ]. Eles abrem sozinhos. Fique com a parte que combina com a sua tela.`,
    plan.length > 0 && (next < 0 ? 'Todos os cenários do plano foram salvos. Conclua, a menos que o pedido tenha uma parte sem cenário.' : `Cenário atual: ${next + 1} de ${plan.length}, "${plan[next]!.name}". ${saved} já ${saved === 1 ? 'salvo' : 'salvos'}: não os refaça.`),
    entered && 'Você já entrou no sistema, e o nome que aparece na tela é o da conta que você usou. O login já é o começo deste cenário: não entre de novo nem saia.',
    idle >= WARN_AFTER && `Você está há ${idle} rodadas repetindo telas e ações. Pare com isso: volte ao pedido por outro caminho, ou relate o que impede e passe para o próximo cenário com "novo-cenario".`,
  ].filter(Boolean).join('\n')
}
