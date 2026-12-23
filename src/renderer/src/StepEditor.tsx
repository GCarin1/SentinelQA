import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { canLeave, setUnsaved } from './unsaved'
import { ExamplesEditor } from './ExamplesEditor'
import { secretColumns, type Examples } from '../../shared/data'
import { callMethod, type Method } from '../../shared/methods'
import { secretHeader } from '../../shared/data'
import { MAX_SECONDS, type Effect } from '../../shared/simulate'
import { DEFAULT_TOLERANCE } from '../../shared/visual'
import { describeStep, isAppStep, KEYS, METHODS, STATES, type ElementState, worksInApp, type LeafStep, type Step } from '../../shared/steps'

/** Passos que não dependem de escolher um elemento na página. */
const NEW_STEPS: { label: string; step: Step }[] = [
  { label: 'Verificar que um texto aparece', step: { action: 'ver-texto', value: '' } },
  { label: 'Verificar que um texto não aparece', step: { action: 'nao-ver-texto', value: '' } },
  { label: 'Verificar o endereço', step: { action: 'ver-url', value: '' } },
  { label: 'Fazer uma requisição à API', step: { action: 'requisicao', method: 'GET', url: '', status: 200 } },
  { label: 'Simular a resposta de uma API', step: { action: 'simular', method: '', url: '', effect: 'resposta', status: 500 } },
  { label: 'Voltar às respostas reais', step: { action: 'parar-simulacao' } },
  { label: 'Comparar a tela com a aprovada', step: { action: 'ver-tela', name: '', tolerance: DEFAULT_TOLERANCE } },
  { label: 'Pressionar uma tecla', step: { action: 'tecla', value: 'Enter' } },
  { label: 'Abrir outro endereço', step: { action: 'abrir', url: '' } },
  { label: 'Voltar à página anterior', step: { action: 'voltar' } },
  { label: 'Recarregar a página', step: { action: 'recarregar' } },
]

/** O que faz sentido em um aplicativo. */
const APP_STEPS: { label: string; step: Step }[] = [
  ...NEW_STEPS.filter(({ step }) => worksInApp(step)),
  { label: 'Voltar para a tela anterior', step: { action: 'voltar-tela' } },
]

const VALUE_LABEL: Partial<Record<Step['action'], string>> = {
  'ver-texto': 'Texto que aparece',
  'nao-ver-texto': 'Texto que não aparece',
  'ver-url': 'O endereço contém',
}

interface Props {
  steps: Step[]
  examples: Examples | null
  /** Nomes de dados dos ambientes. */
  data: string[]
  methods?: Method[]
  /** Parâmetros, quando os passos são de um método. */
  params?: string[]
  /** Os passos são de um aplicativo Android. */
  app?: boolean
  /** Teste ainda não salvo: diz se já dá para salvar. Fica no painel do Navegador, que guarda a edição ao trocar de página. */
  fresh?: boolean
  save: (steps: Step[], examples: Examples | null) => void
  cancel: () => void
  /** O que está escrito agora, ou null quando nada mudou. */
  onDraft?: (draft: { steps: Step[]; examples: Examples | null } | null) => void
}

export function StepEditor({ steps, examples, data, methods = [], params, app = false, fresh, save, cancel, onDraft }: Props) {
  const choices = [
    ...(app ? APP_STEPS : NEW_STEPS),
    ...methods
      .filter((method) => method.steps.some(isAppStep) === app)
      .map(({ name, params: names, steps: inner }) => ({
        label: `Usar o método ${name}`,
        step: callMethod([{ name, params: names, steps: inner }], name, Object.fromEntries(names.map((param) => [param, '']))) as Step,
      })),
  ]
  const nextKey = useRef(steps.length)
  const [items, setItems] = useState(() => steps.map((step, key) => ({ key, step })))
  const [table, setTable] = useState(examples)
  const [adding, setAdding] = useState(0)
  const current = items.map(({ step }) => step)
  const dirty = JSON.stringify([current, table]) !== JSON.stringify([steps, examples])
  useEffect(() => {
    if (fresh === undefined) setUnsaved(dirty ? 'os passos' : null)
    onDraft?.(dirty ? { steps: current, examples: table } : null)
  }, [items, table])
  useEffect(() => () => void (fresh === undefined && setUnsaved(null)), [])
  const change = (index: number, step: Step) => setItems(items.with(index, { ...items[index]!, step }))
  const swap = (a: number, b: number) => setItems(items.with(a, items[b]!).with(b, items[a]!))

  return (
    <form
      className="step-editor"
      aria-label="Editar passos"
      onSubmit={(event) => {
        event.preventDefault()
        save(current, table)
      }}
    >
      <ol>
        {items.map(({ key, step }, index) => (
          <li key={key}>
            <span className="number">{index + 1}</span>
            <StepFields step={step} change={(next) => change(index, next)} />
            <div className="row">
              <button
                type="button"
                className="icon"
                aria-label={`Subir passo ${index + 1}`}
                disabled={index === 0}
                onClick={() => swap(index, index - 1)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className="icon"
                aria-label={`Descer passo ${index + 1}`}
                disabled={index === items.length - 1}
                onClick={() => swap(index, index + 1)}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                className="icon"
                aria-label={`Tirar passo ${index + 1}`}
                onClick={() => setItems(items.filter((item) => item.key !== key))}
              >
                <X size={14} />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className="row wrap">
        <select aria-label="Novo passo" value={adding} onChange={({ target }) => setAdding(Number(target.value))}>
          {choices.map(({ label }, index) => (
            <option key={label} value={index}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setItems([...items, { key: nextKey.current++, step: choices[adding]!.step }])}>
          Acrescentar
        </button>
      </div>
      {params ? (
        <p className="hint">
          {params.length > 0 && `O que muda a cada uso aparece como ${params.map((name) => `<${name}>`).join(', ')}. `}
          Os testes que usam este método passam a fazer os passos novos.
        </p>
      ) : (
        <>
          <h3>Exemplos</h3>
          <p className="hint">
            Escreva o nome da coluna entre {'< >'} no valor de um passo, como {'<usuário>'}. O teste roda uma vez por linha. Células
            copiadas do Excel podem ser coladas na tabela, inclusive com o cabeçalho.
            {data.length > 0 && ` Dados dos ambientes que também pode usar: ${data.map((name) => `<${name}>`).join(', ')}.`}
          </p>
          {table ? (
            <>
              <ExamplesEditor
                examples={table}
                hidden={secretColumns({ steps: items.map(({ step }) => step), examples: table })}
                change={setTable}
              />
              <div>
                <button type="button" onClick={() => setTable(null)}>
                  Tirar exemplos
                </button>
              </div>
            </>
          ) : (
            <div>
              <button type="button" onClick={() => setTable({ columns: [''], rows: [['']] })}>
                Usar exemplos
              </button>
            </div>
          )}
        </>
      )}
      <div className="editor-bar row wrap">
        <button className="primary" disabled={fresh === undefined ? !dirty : !fresh}>
          {fresh === undefined ? 'Salvar passos' : 'Salvar teste'}
        </button>
        <button type="button" onClick={() => (fresh === undefined ? void canLeave().then((yes) => yes && cancel()) : cancel())}>
          Cancelar
        </button>
        <span className="hint">
          {fresh !== undefined
            ? fresh
              ? 'O teste fica na página Testes, para você executar.'
              : 'Preencha a funcionalidade e o cenário para salvar.'
            : dirty
              ? params
                ? 'Há mudanças não salvas. Salvar apaga o último resultado dos testes que usam o método.'
                : 'Há mudanças não salvas. Salvar apaga o último resultado, que era do teste anterior.'
              : 'Nada mudou ainda.'}
        </span>
      </div>
    </form>
  )
}

function StepFields({ step, change }: { step: Step; change: (step: Step) => void }) {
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
    </div>
  )
}

interface PairsProps {
  title: string
  item: string
  labels: [string, string]
  hints: [string, string]
  rows: [string, string][]
  /** O valor é uma credencial. */
  hidden?: (row: [string, string]) => boolean
  change: (rows: [string, string][]) => void
}

function Pairs({ title, item, labels, hints, rows, hidden, change }: PairsProps) {
  return (
    <fieldset className="pairs">
      <legend>{title}</legend>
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
