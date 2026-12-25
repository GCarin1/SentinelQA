import { MAX_PAGE_SECONDS, TIME_LABEL, TIME_METRICS, type TimeMetric } from '../../shared/page-time'
import { isGenerated, MAX_FILE_KB } from '../../shared/test-file'
import { X } from 'lucide-react'
import { useState } from 'react'
import { WCAG_LEVELS, type WcagLevel } from '../../shared/accessibility'
import { PROBLEM_LEVEL_LABEL, levelLabel, PROBLEM_LEVELS, type ProblemLevel } from '../../shared/problems'
import { isSecretName, secretHeader } from '../../shared/data'
import { targetFrom, usualAction, type SiteScreen } from '../../shared/screens'
import { MAX_SECONDS, type Effect } from '../../shared/simulate'
import type { SecurityCheck } from '../../shared/security'
import { describeStep, KEYS, METHODS, STATES, type AccessibilityCheck, type ElementState, type LeafStep, type Step, type Target } from '../../shared/steps'

const VALUE_LABEL: Partial<Record<Step['action'], string>> = {
  'ver-texto': 'Texto que aparece',
  'nao-ver-texto': 'Texto que não aparece',
  'ver-url': 'O endereço contém',
}

interface Props {
  step: Step
  change: (step: Step) => void
}

/** Campos de um passo. Quem mostra as telas usa `ElementFields` no lugar, para os passos que agem em um elemento. */
export function StepFields({ step, change }: Props) {
  switch (step.action) {
    case 'abrir':
      return (
        <label>
          Abrir o endereço
          <input value={step.url} onChange={({ target }) => change({ ...step, url: target.value })} />
        </label>
      )
    case 'abrir-app':
      return (
        <label>
          Abrir o aplicativo
          <input value={step.app} onChange={({ target }) => change({ ...step, app: target.value })} />
        </label>
      )
    case 'preencher':
    case 'selecionar':
      return (
        <label>
          {step.action === 'preencher' ? 'Preencher' : 'Selecionar em'} "{step.target.label}"
          <input
            type={step.action === 'preencher' && step.secret && !/^<[^<>]*>?$/.test(step.value) ? 'password' : 'text'}
            value={step.value}
            onChange={({ target }) => change({ ...step, value: target.value })}
          />
        </label>
      )
    case 'ver-texto':
    case 'nao-ver-texto':
    case 'ver-url':
      return (
        <label>
          {VALUE_LABEL[step.action]}
          <input value={step.value} onChange={({ target }) => change({ ...step, value: target.value })} />
        </label>
      )
    case 'tecla':
      return (
        <label>
          Pressionar a tecla
          <select value={step.value} onChange={({ target }) => change({ ...step, value: target.value })}>
            {KEYS.map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </label>
      )
    case 'requisicao':
      return <RequestFields step={step} change={change} />
    case 'simular':
      return <SimulationFields step={step} change={change} />
    case 'ver-tela':
      return (
        <div className="screen-step">
          <label>
            Nome da tela
            <input placeholder="Início" value={step.name} onChange={({ target }) => change({ ...step, name: target.value })} />
          </label>
          <label>
            Diferença aceita (%)
            <input
              type="number"
              min={0}
              max={100}
              step="any"
              value={step.tolerance}
              onChange={({ target }) => change({ ...step, tolerance: Number(target.value) })}
            />
          </label>
          <label>
            Partes que mudam sempre, como data e hora (um seletor CSS por linha)
            <textarea
              rows={2}
              placeholder=".relogio"
              value={(step.ignore ?? []).join('\n')}
              onChange={({ target }) => change({ ...step, ignore: target.value.split('\n') })}
            />
          </label>
        </div>
      )
    case 'ver-acessibilidade':
      return (
        <div className="screen-step">
          {'target' in step && <span>Acessibilidade de "{step.target.label}"</span>}
          <AccessibilityFields step={step} change={(next) => change({ ...step, ...next })} />
        </div>
      )
    case 'ver-evento':
      return (
        <div className="request-step">
          <label>
            Nome do evento
            <input placeholder="purchase" value={step.event} onChange={({ target }) => change({ ...step, event: target.value })} />
          </label>
          <Pairs
            title="Parâmetros do evento"
            item="parâmetro"
            labels={['Parâmetro', 'Valor esperado, ou * para qualquer um']}
            hints={['items[0].item_name', '']}
            rows={(step.params ?? []).map(({ path, value }) => [path, value])}
            change={(next) => change({ ...step, params: next.map(([path, value]) => ({ path, value })) })}
          />
        </div>
      )
    case 'ver-tempo':
      return (
        <div className="screen-step">
          <label>
            O que medir
            <select value={step.metric} onChange={({ target }) => change({ ...step, metric: target.value as TimeMetric })}>
              {TIME_METRICS.map((id) => (
                <option key={id} value={id}>
                  {TIME_LABEL[id]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Limite em segundos
            <input type="number" min={0.1} max={MAX_PAGE_SECONDS} step="any" value={step.limit || ''} onChange={({ target }) => change({ ...step, limit: Number(target.value) })} />
          </label>
          <small className="wide">
            Mede a última página aberta. Uma parte da tela que muda sem abrir outra página não entra. O tempo varia com a máquina e a rede: deixe uma folga.
          </small>
        </div>
      )
    case 'ver-seguranca':
      return (
        <div className="screen-step">
          <SecurityFields step={step} change={(impact) => change({ ...step, impact })} />
        </div>
      )
    case 'ver-estado':
      return (
        <label>
          "{step.target.label}" está
          <select value={step.state} onChange={({ target }) => change({ ...step, state: target.value as ElementState })}>
            {STATES.map((state) => (
              <option key={state}>{state}</option>
            ))}
          </select>
        </label>
      )
    case 'usar':
      return (
        <fieldset className="method-step">
          <legend>{step.method}</legend>
          {Object.entries(step.values).map(([name, value]) => (
            <label key={name}>
              {name}
              <input
                type={step.secret?.includes(name) && !/^<[^<>]*>?$/.test(value) ? 'password' : 'text'}
                value={value}
                onChange={({ target }) => change({ ...step, values: { ...step.values, [name]: target.value } })}
              />
            </label>
          ))}
        </fieldset>
      )
    default:
      return <span>{describeStep(step)}</span>
  }
}

type RequestStep = Extract<LeafStep, { action: 'requisicao' }>

function RequestFields({ step, change }: { step: RequestStep; change: (step: Step) => void }) {
  // Uma lista, e não o mapa do passo: enquanto se escreve, dois nomes podem ficar iguais.
  const [headers, setHeaders] = useState(() => Object.entries(step.headers ?? {}))
  const update = (next: [string, string][]) => {
    setHeaders(next)
    change({ ...step, headers: Object.fromEntries(next.filter(([name, value]) => name || value)) })
  }
  const fields = step.fields ?? []
  return (
    <div className="request-step">
      <label>
        Método
        <select value={step.method} onChange={({ target }) => change({ ...step, method: target.value })}>
          {METHODS.map((method) => (
            <option key={method}>{method}</option>
          ))}
        </select>
      </label>
      <label>
        Endereço da requisição
        <input placeholder="/api/pedidos" value={step.url} onChange={({ target }) => change({ ...step, url: target.value })} />
      </label>
      <label>
        Status
        <input
          type="number"
          min={100}
          max={599}
          value={step.status || ''}
          onChange={({ target }) => change({ ...step, status: Number(target.value) })}
        />
      </label>
      <label>
        Corpo em JSON, se houver
        <input value={step.body ?? ''} onChange={({ target }) => change({ ...step, body: target.value })} />
      </label>
      <label>
        A resposta contém, se quiser conferir
        <input value={step.contains ?? ''} onChange={({ target }) => change({ ...step, contains: target.value })} />
      </label>
      <Pairs
        title="Cabeçalhos"
        item="cabeçalho"
        labels={['Nome do cabeçalho', 'Valor do cabeçalho']}
        hints={['Authorization', '']}
        rows={headers}
        hidden={([name, value]) => Boolean(secretHeader(name, value)) && !/^<[^<>]*>?$/.test(secretHeader(name, value)!.secret)}
        change={update}
      />
      <Pairs
        title="Campos do JSON da resposta"
        item="campo"
        labels={['Campo', 'Valor esperado']}
        hints={['pedido.itens[0].nome', '']}
        rows={fields.map(({ path, value }) => [path, value])}
        change={(next) => change({ ...step, fields: next.map(([path, value]) => ({ path, value })) })}
      />
      <Pairs
        title="Guardar da resposta"
        item="valor guardado"
        labels={['Nome', 'Campo que guarda']}
        hints={['pedido', 'data.id']}
        help="Nos passos seguintes, escreva o nome entre < e >, como <pedido>, para usar o valor."
        rows={(step.save ?? []).map(({ name, path }) => [name, path])}
        change={(next) => change({ ...step, save: next.map(([name, path]) => ({ name, path })) })}
      />
    </div>
  )
}

interface PairsProps {
  title: string
  item: string
  labels: [string, string]
  hints: [string, string]
  help?: string
  rows: [string, string][]
  /** O valor é uma credencial. */
  hidden?: (row: [string, string]) => boolean
  change: (rows: [string, string][]) => void
}

function Pairs({ title, item, labels, hints, help, rows, hidden, change }: PairsProps) {
  return (
    <fieldset className="pairs">
      <legend>{title}</legend>
      {help && <span className="hint">{help}</span>}
      {rows.map((row, index) => (
        <div key={index} className="row">
          {([0, 1] as const).map((side) => (
            <input
              key={side}
              aria-label={`${labels[side]} ${index + 1}`}
              placeholder={hints[side] || labels[side]}
              type={side === 1 && hidden?.(row) ? 'password' : 'text'}
              value={row[side]}
              onChange={({ target }) => change(rows.with(index, side ? [row[0], target.value] : [target.value, row[1]]))}
            />
          ))}
          <button
            type="button"
            className="icon"
            aria-label={`Tirar ${item} ${index + 1}`}
            onClick={() => change(rows.filter((_, at) => at !== index))}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      <button type="button" className="link" onClick={() => change([...rows, ['', '']])}>
        Acrescentar {item}
      </button>
    </fieldset>
  )
}

function SimulationFields({ step, change }: { step: Extract<LeafStep, { action: 'simular' }>; change: (step: Step) => void }) {
  return (
    <div className="request-step">
      <label>
        Método
        <select value={step.method} onChange={({ target }) => change({ ...step, method: target.value })}>
          <option value="">Todos</option>
          {METHODS.map((method) => (
            <option key={method}>{method}</option>
          ))}
        </select>
      </label>
      <label>
        O endereço da API contém
        <input placeholder="/api/pedidos" value={step.url} onChange={({ target }) => change({ ...step, url: target.value })} />
      </label>
      <label>
        A página recebe
        <select
          value={step.effect}
          onChange={({ target }) => {
            const effect = target.value as Effect
            change({ ...step, effect, status: step.status ?? 500, seconds: step.seconds ?? 5 })
          }}
        >
          <option value="resposta">Resposta</option>
          <option value="lenta">Demora</option>
          <option value="sem-conexao">Sem conexão</option>
        </select>
      </label>
      {step.effect === 'resposta' && (
        <div className="simulated-answer">
          <label>
            Status
            <input
              type="number"
              min={200}
              max={599}
              value={step.status || ''}
              onChange={({ target }) => change({ ...step, status: Number(target.value) })}
            />
          </label>
          <label>
            Corpo da resposta, se houver
            <input value={step.body ?? ''} onChange={({ target }) => change({ ...step, body: target.value })} />
          </label>
        </div>
      )}
      {step.effect === 'lenta' && (
        <label>
          Segundos
          <input
            type="number"
            min={1}
            max={MAX_SECONDS}
            value={step.seconds || ''}
            onChange={({ target }) => change({ ...step, seconds: Number(target.value) })}
          />
        </label>
      )}
    </div>
  )
}

/** Nível e gravidade. O que a verificação não vê fica dito aqui, antes de alguém confiar demais nela. */
function AccessibilityFields({
  step: { level, impact, accepted = [] },
  change,
}: {
  step: AccessibilityCheck
  change: (next: Pick<AccessibilityCheck, 'level' | 'impact'>) => void
}) {
  return (
    <>
      <label>
        Nível da WCAG
        <select value={level} onChange={({ target }) => change({ level: target.value as WcagLevel, impact })}>
          {WCAG_LEVELS.map((id) => (
            <option key={id} value={id}>
              {id === 'A' ? 'A, o mínimo' : 'AA, o mais pedido'}
            </option>
          ))}
        </select>
      </label>
      <label>
        Falha a partir de
        <select value={impact} onChange={({ target }) => change({ level, impact: target.value as ProblemLevel })}>
          {PROBLEM_LEVELS.map((id) => (
            <option key={id} value={id}>
              {PROBLEM_LEVEL_LABEL[id]}
            </option>
          ))}
        </select>
      </label>
      <small className="wide">
        Encontra só parte dos problemas. Teclado e leitor de tela pedem um teste manual.
        {accepted.length > 0 && ` Aceitos neste passo: ${accepted.length}. Eles ficam no resultado do teste.`}
      </small>
    </>
  )
}

function SecurityFields({ step: { impact, accepted = [] }, change }: { step: SecurityCheck; change: (impact: ProblemLevel) => void }) {
  return (
    <>
      <label>
        Falha a partir de
        <select value={impact} onChange={({ target }) => change(target.value as ProblemLevel)}>
          {PROBLEM_LEVELS.map((id) => (
            <option key={id} value={id}>
              {levelLabel('seguranca', id)}
            </option>
          ))}
        </select>
      </label>
      <small className="wide">
        Só lê o que a página já enviou, sem atacar o site. Passar aqui não prova que o site é seguro.
        {accepted.length > 0 && ` Aceitos neste passo: ${accepted.length}. Eles ficam no resultado do teste.`}
      </small>
    </>
  )
}

const ELEMENT_ACTIONS = {
  clicar: 'Clicar',
  'duplo-clique': 'Dar um duplo clique',
  'passar-mouse': 'Passar o mouse',
  arrastar: 'Arrastar',
  soltar: 'Soltar aqui',
  preencher: 'Preencher',
  selecionar: 'Selecionar',
  'enviar-arquivo': 'Enviar um arquivo',
  'ver-elemento': 'Conferir que aparece',
  'ver-valor': 'Conferir o texto',
  'ver-estado': 'Conferir a situação',
  'ver-acessibilidade': 'Conferir a acessibilidade',
} as const
type ElementAction = keyof typeof ELEMENT_ACTIONS
export type ElementStep = Extract<LeafStep, { action: ElementAction; target: Target }>

export const isElementStep = (step: Step): step is ElementStep => step.action in ELEMENT_ACTIONS && 'target' in step

/** Passo com a ação escolhida, aproveitando o valor que já estava escrito. */
export function elementStep(action: ElementAction, target: Target, value = ''): ElementStep {
  if (/^(clicar|duplo-clique|passar-mouse|arrastar|soltar|ver-elemento)$/.test(action)) return { action, target } as ElementStep
  if (action === 'ver-acessibilidade') return { action, target, level: 'AA', impact: 'serio' }
  if (action === 'ver-estado') return { action, target, state: 'desabilitado' }
  if (action === 'enviar-arquivo') return { action, target, name: 'documento.pdf', size: 0 }
  if (action === 'preencher') return { action, target, value, ...(isSecretName(target.label) ? { secret: true } : {}) }
  return { action, target, value } as ElementStep
}

interface ElementProps {
  step: ElementStep
  screens: SiteScreen[]
  /** Tela do passo anterior, para começar por ela. */
  near: string | undefined
  /** Nomes que podem entrar no valor como <nome>. */
  names: string[]
  change: (step: Step) => void
}

/** Tela, elemento, o que fazer e valor. */
export function ElementFields({ step, screens, near, names, change }: ElementProps) {
  const { target } = step
  const own = screens.find(({ elements }) => elements.some(({ id }) => id === target.element))
  const loose = !own && target.selectors.length > 0
  const [chosen, setChosen] = useState<string | null>(null)
  const screen =
    screens.find(({ id }) => id === chosen) ?? own ?? (loose ? undefined : (screens.find(({ id }) => id === near) ?? screens[0]))
  const value = 'value' in step ? step.value : ''
  const pick = (id: string) => {
    const element = screen?.elements.find((item) => item.id === id)
    if (!element) return
    setChosen(null)
    const next = targetFrom(element)
    // O primeiro elemento escolhido traz a ação que se costuma fazer nele.
    change(target.selectors.length ? { ...step, target: next } : elementStep(usualAction(element.kind), next, value))
  }
  const secret = step.action === 'preencher' && step.secret === true
  return (
    <>
      <div className="fields">
        <label>
          Tela
          <select value={screen?.id ?? ''} onChange={({ target: { value: id } }) => setChosen(id)}>
            {!screen && <option value="">Sem tela</option>}
            {screens.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Elemento
          <select value={screen && screen === own ? target.element : ''} onChange={({ target: { value: id } }) => pick(id)}>
            {(!screen || screen !== own) && <option value="">{!screen && loose ? target.label : 'Escolha o elemento'}</option>}
            {screen?.elements.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          O que fazer
          <select
            value={step.action}
            onChange={({ target: { value: action } }) => change(elementStep(action as ElementAction, target, value))}
          >
            {Object.entries(ELEMENT_ACTIONS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {'value' in step && (
          <label>
            Valor
            <input
              type={secret && !/^<[^<>]*>?$/.test(step.value) ? 'password' : 'text'}
              value={step.value}
              onChange={({ target: { value: text } }) => change({ ...step, value: text })}
            />
          </label>
        )}
        {step.action === 'ver-acessibilidade' && <AccessibilityFields step={step} change={(next) => change({ ...step, ...next })} />}
        {step.action === 'enviar-arquivo' && (
          <>
            <label>
              Nome do arquivo
              <input placeholder="nota.pdf" value={step.name} onChange={({ target: { value: name } }) => change({ ...step, name })} />
            </label>
            <label>
              Tamanho em KB
              <input type="number" min={0} max={MAX_FILE_KB} step="any" value={step.size} onChange={({ target: { value: size } }) => change({ ...step, size: Number(size) })} />
            </label>
            {!isGenerated(step.name) && (
              <label className="wide">
                Texto do arquivo
                <textarea rows={3} placeholder="Arquivo de teste" value={step.content ?? ''} onChange={({ target: { value: content } }) => change({ ...step, content })} />
              </label>
            )}
            <small className="wide">
              O arquivo é gerado a cada execução, e o seu computador não precisa ter um. PDF, PNG, JPG e GIF abrem de verdade; os outros tipos levam o texto. O tamanho é completado com espaços, e zero deixa o mínimo.
            </small>
          </>
        )}
        {step.action === 'ver-estado' && (
          <label>
            Situação
            <select value={step.state} onChange={({ target: { value: state } }) => change({ ...step, state: state as ElementState })}>
              {STATES.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {'value' in step && (
        <div className="under">
          {step.action === 'preencher' && (
            <label className="check">
              <input
                type="checkbox"
                checked={secret}
                onChange={({ target: { checked } }) =>
                  change({ action: 'preencher', target, value: step.value, ...(checked ? { secret: true } : {}) })
                }
              />
              É uma senha
            </label>
          )}
          {names.length > 0 && (
            <label className="use-data">
              Usar um dado
              <select value="" onChange={({ target: { value: name } }) => name && change({ ...step, value: `<${name}>` })}>
                <option value="">Escolha</option>
                {names.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          {step.action === 'selecionar' && <small>Escreva a opção como ela aparece na lista. Em branco, escolhe a opção sem texto.</small>}
        </div>
      )}
    </>
  )
}
