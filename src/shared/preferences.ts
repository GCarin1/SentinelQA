import { checkSites, checkWords } from './agent-limits'
import { checkBugTemplate, type BugTemplate } from './bug-template'
import { checkMaskFields } from './mask-fields'
import { cleanShortcuts } from './shortcuts'
import { parseTags } from './tags'
import { checkTaskModels, USUAL_MODELS, type TaskModels } from './task-models'

/** Opções de Configurações que não pertencem a uma tela só. Número é sempre uma escolha pronta, e não um campo. */

export const STEP_WAITS = [3, 6, 10, 15, 30, 60] as const
export const PAGE_WAITS = [15, 30, 60, 120] as const
export const MAX_RETRIES = 3

/** Condição de rede simulada no site. Vazio usa a rede do computador. */
export const NETWORKS = ['', '3g', 'lenta', 'sem-conexao'] as const
export type NetworkCondition = (typeof NETWORKS)[number]

/** Prazos da limpeza automática, em dias. Zero nunca apaga. */
export const CLEANUPS = [0, 30, 90, 180, 365] as const

export const BATCH_NOTICES = ['sempre', 'falha', 'nunca'] as const
export interface NoticeSettings {
  /** Aviso ao fim de um grupo de testes. */
  batch: (typeof BATCH_NOTICES)[number]
  /** O agente espera uma resposta. */
  waiting: boolean
  /** O gasto com IA chegou a 80% do limite. */
  spend: boolean
  sound: boolean
}

export const TEXT_SIZES = ['normal', 'grande', 'maior'] as const
export const DENSITIES = ['confortavel', 'compacta'] as const

/** Páginas que podem abrir primeiro. `ultima` é a que estava aberta. */
export const START_PAGES = ['navegador', 'aplicativo', 'agente', 'testes', 'bugs', 'observabilidade', 'cobertura', 'conhecimento', 'ultima'] as const

/** O que o agente não pode fazer. */
export interface AgentLimits {
  /** Palavras de botões e links que ele não aciona. */
  words: string[]
  /** Servidores em que ele pode entrar. Vazio usa os do pedido e da página aberta. */
  sites: string[]
}

/** Como os testes são escritos. */
export interface TestStyle {
  keywords: 'pt' | 'en'
  /** Etiquetas de todo teste novo. */
  tags: string[]
  /** Regra em texto livre para o nome do cenário. */
  nameRule: string
}

export const PASS_GOALS = [80, 85, 90, 95, 98, 100] as const
export const UNSTABLE_GOALS = [0, 1, 2, 3, 5, 10] as const
/** Metas de qualidade. Nulo é sem meta. */
export interface Goals {
  pass: number | null
  unstable: number | null
}

export interface Preferences {
  /** Segundos que um passo espera o elemento. */
  stepWait: number
  /** Segundos para uma página abrir. */
  pageWait: number
  /** Quantas vezes repetir um teste que falhou. */
  retries: number
  network: NetworkCondition
  cleanup: number
  notices: NoticeSettings
  textSize: (typeof TEXT_SIZES)[number]
  density: (typeof DENSITIES)[number]
  /** Tecla de cada ação trocada, como "Mod+F". Vazio deixa a ação sem tecla. */
  shortcuts: Record<string, string>
  startPage: (typeof START_PAGES)[number]
  lastPage: string
  reopenProject: boolean
  agentLimits: AgentLimits
  testStyle: TestStyle
  goals: Goals
  /** IA de cada tarefa. */
  taskModels: TaskModels
  bugTemplate: BugTemplate
  /** Outros nomes de campo a mascarar. */
  maskFields: string[]
}

export const DEFAULT_PREFERENCES: Preferences = {
  stepWait: 6,
  pageWait: 30,
  retries: 0,
  network: '',
  cleanup: 0,
  notices: { batch: 'sempre', waiting: true, spend: true, sound: true },
  textSize: 'normal',
  density: 'confortavel',
  shortcuts: {},
  startPage: 'navegador',
  lastPage: '',
  reopenProject: true,
  agentLimits: { words: [], sites: [] },
  testStyle: { keywords: 'pt', tags: [], nameRule: '' },
  goals: { pass: null, unstable: null },
  taskModels: USUAL_MODELS,
  bugTemplate: { severity: 'media', sections: [], title: '' },
  maskFields: [],
}

/** Só valem neste computador: não vão no perfil nem são trocadas por um. */
export const LOCAL_PREFERENCES = ['cleanup', 'notices', 'textSize', 'density', 'startPage', 'lastPage', 'reopenProject', 'agentLimits', 'network', 'taskModels'] as const satisfies (keyof Preferences)[]

const invalid = (what: string) => new Error(`${what}: escolha uma das opções da lista.`)
const within = (list: readonly unknown[], what: string) => (value: unknown) => {
  if (!list.includes(value)) throw invalid(what)
}
const flag = within([true, false], 'Marcação')
const MAX_RULE = 200
const MAX_LINES = 50
const lines = (value: unknown): string[] => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) throw invalid('Lista')
  const found = [...new Set((value as string[]).map((item) => item.trim()).filter(Boolean))]
  if (found.length > MAX_LINES) throw new Error(`São no máximo ${MAX_LINES} itens.`)
  return found
}

/** Confere e normaliza cada opção. Cada tela pode ter antes uma conferência mais detalhada. */
export const PREFERENCE_CHECKS: { [K in keyof Preferences]: (value: Preferences[K]) => Preferences[K] } = {
  stepWait: (value) => (within(STEP_WAITS, 'Espera em cada passo')(value), value),
  pageWait: (value) => (within(PAGE_WAITS, 'Espera para abrir uma página')(value), value),
  retries: (value) => (within([0, 1, 2, MAX_RETRIES], 'Repetição')(value), value),
  network: (value) => (within(NETWORKS, 'Rede')(value), value),
  cleanup: (value) => (within(CLEANUPS, 'Limpeza')(value), value),
  notices: ({ batch, waiting, spend, sound }) => {
    within(BATCH_NOTICES, 'Avisos')(batch)
    for (const item of [waiting, spend, sound]) flag(item)
    return { batch, waiting, spend, sound }
  },
  textSize: (value) => (within(TEXT_SIZES, 'Tamanho do texto')(value), value),
  density: (value) => (within(DENSITIES, 'Listas')(value), value),
  shortcuts(value) {
    if (typeof value !== 'object' || value === null) throw invalid('Atalhos')
    // Uma tecla que não serve, de um perfil antigo ou editado à mão, só é ignorada.
    return cleanShortcuts(value) as Record<string, string>
  },
  startPage: (value) => (within(START_PAGES, 'Página inicial')(value), value),
  lastPage: (value) => String(value),
  reopenProject: (value) => (flag(value), value),
  agentLimits: ({ words, sites }) => ({ words: checkWords(lines(words)), sites: checkSites(lines(sites)) }),
  testStyle({ keywords, tags, nameRule }) {
    within(['pt', 'en'], 'Palavras-chave')(keywords)
    const rule = String(nameRule).trim()
    if (rule.length > MAX_RULE) throw new Error(`A regra passa de ${MAX_RULE} caracteres.`)
    return { keywords, tags: parseTags(lines(tags).join(' ')), nameRule: rule }
  },
  goals({ pass, unstable }) {
    within([null, ...PASS_GOALS], 'Testes passando')(pass)
    within([null, ...UNSTABLE_GOALS], 'Testes instáveis')(unstable)
    return { pass, unstable }
  },
  taskModels: checkTaskModels,
  bugTemplate: (value) => checkBugTemplate(value),
  maskFields: (value) => checkMaskFields(value),
}
export const PREFERENCE_KEYS = Object.keys(DEFAULT_PREFERENCES) as (keyof Preferences)[]

/** Confere as opções presentes em uma mudança e mantém o resto como veio. */
export function checkPreferences<T extends Partial<Preferences>>(patch: T): T {
  const checked = PREFERENCE_KEYS.flatMap((key) => (patch[key] === undefined ? [] : [[key, (PREFERENCE_CHECKS[key] as (value: unknown) => unknown)(patch[key])]]))
  return { ...patch, ...Object.fromEntries(checked) }
}

/** Cores do ambiente. O valor de cada uma fica no CSS, com um par para tema claro e escuro. */
export const ENVIRONMENT_COLORS = ['azul', 'verde', 'ocre', 'vinho', 'violeta', 'cinza'] as const
export type EnvironmentColor = (typeof ENVIRONMENT_COLORS)[number]
