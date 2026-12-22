import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { ExamplesEditor } from './ExamplesEditor'
import { secretColumns, type Examples } from '../../shared/data'
import { callMethod, type Method } from '../../shared/methods'
import { describeStep, KEYS, METHODS, STATES, type ElementState, type Step } from '../../shared/steps'

/** Passos que não dependem de escolher um elemento na página. */
const NEW_STEPS: { label: string; step: Step }[] = [
  { label: 'Verificar que um texto aparece', step: { action: 'ver-texto', value: '' } },
  { label: 'Verificar que um texto não aparece', step: { action: 'nao-ver-texto', value: '' } },
  { label: 'Verificar o endereço', step: { action: 'ver-url', value: '' } },
  { label: 'Fazer uma requisição à API', step: { action: 'requisicao', method: 'GET', url: '', status: 200 } },
  { label: 'Pressionar uma tecla', step: { action: 'tecla', value: 'Enter' } },
  { label: 'Abrir outro endereço', step: { action: 'abrir', url: '' } },
  { label: 'Voltar à página anterior', step: { action: 'voltar' } },
  { label: 'Recarregar a página', step: { action: 'recarregar' } },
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
  save: (steps: Step[], examples: Examples | null) => void
  cancel: () => void
}

export function StepEditor({ steps, examples, data, methods = [], params, save, cancel }: Props) {
  const choices = [
    ...NEW_STEPS,
    ...methods.map(({ name, params: names, steps: inner }) => ({
      label: `Usar o método ${name}`,
      step: callMethod(
        [{ name, params: names, steps: inner }],
        name,
        Object.fromEntries(names.map((param) => [param, ''])),
      ) as Step,
    })),
  ]
  const nextKey = useRef(steps.length)
  const [items, setItems] = useState(() => steps.map((step, key) => ({ key, step })))
  const [table, setTable] = useState(examples)
  const [adding, setAdding] = useState(0)
  const change = (index: number, step: Step) => setItems(items.with(index, { ...items[index]!, step }))
  const swap = (a: number, b: number) => setItems(items.with(a, items[b]!).with(b, items[a]!))

  return (
    <form
      className="step-editor"
      aria-label="Editar passos"
      onSubmit={(event) => {
        event.preventDefault()
        save(items.map(({ step }) => step), table)
      }}
    >
      <ol>
        {items.map(({ key, step }, index) => (
          <li key={key}>
            <span className="number">{index + 1}</span>
            <StepFields step={step} change={(next) => change(index, next)} />
            <div className="row">
              <button type="button" className="icon" aria-label={`Subir passo ${index + 1}`} disabled={index === 0} onClick={() => swap(index, index - 1)}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className="icon" aria-label={`Descer passo ${index + 1}`} disabled={index === items.length - 1} onClick={() => swap(index, index + 1)}>
                <ArrowDown size={14} />
              </button>
              <button type="button" className="icon" aria-label={`Tirar passo ${index + 1}`} onClick={() => setItems(items.filter((item) => item.key !== key))}>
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
        Escreva o nome da coluna entre {'< >'} no valor de um passo, como {'<usuário>'}. O teste roda uma vez por linha.
        Células copiadas do Excel podem ser coladas na tabela, inclusive com o cabeçalho.
        {data.length > 0 && ` Dados dos ambientes que também pode usar: ${data.map((name) => `<${name}>`).join(', ')}.`}
      </p>
      {table ? (
        <>
          <ExamplesEditor examples={table} hidden={secretColumns({ steps: items.map(({ step }) => step), examples: table })} change={setTable} />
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
      <p className="hint">{params ? 'Salvar apaga o último resultado desses testes.' : 'Salvar apaga o último resultado, porque ele era do teste anterior.'}</p>
      <div className="row wrap">
        <button className="primary">Salvar passos</button>
        <button type="button" onClick={cancel}>
          Cancelar
        </button>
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
            <input type="number" min={100} max={599} value={step.status || ''} onChange={({ target }) => change({ ...step, status: Number(target.value) })} />
          </label>
          <label>
            Corpo em JSON, se houver
            <input value={step.body ?? ''} onChange={({ target }) => change({ ...step, body: target.value })} />
          </label>
          <label>
            A resposta contém, se quiser conferir
            <input value={step.contains ?? ''} onChange={({ target }) => change({ ...step, contains: target.value })} />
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
