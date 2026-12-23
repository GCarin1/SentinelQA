import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { canLeave, setUnsaved } from './unsaved'
import { ExamplesEditor } from './ExamplesEditor'
import { secretColumns, type Examples } from '../../shared/data'
import { callMethod, type Method } from '../../shared/methods'
import { DEFAULT_TOLERANCE } from '../../shared/visual'
import { isAppStep, worksInApp, type Step } from '../../shared/steps'
import { StepFields } from './StepFields'

/** Passos que não dependem de escolher um elemento na página. */
export const NEW_STEPS: { label: string; step: Step }[] = [
  { label: 'Verificar que um texto aparece', step: { action: 'ver-texto', value: '' } },
  { label: 'Verificar que um texto não aparece', step: { action: 'nao-ver-texto', value: '' } },
  { label: 'Verificar o endereço', step: { action: 'ver-url', value: '' } },
  { label: 'Fazer uma requisição à API', step: { action: 'requisicao', method: 'GET', url: '', status: 200 } },
  { label: 'Simular a resposta de uma API', step: { action: 'simular', method: '', url: '', effect: 'resposta', status: 500 } },
  { label: 'Voltar às respostas reais', step: { action: 'parar-simulacao' } },
  { label: 'Comparar a tela com a aprovada', step: { action: 'ver-tela', name: '', tolerance: DEFAULT_TOLERANCE } },
  { label: 'Conferir a acessibilidade da página', step: { action: 'ver-acessibilidade', level: 'AA', impact: 'serio' } },
  { label: 'Conferir a segurança da página', step: { action: 'ver-seguranca', impact: 'serio' } },
  { label: 'Pressionar uma tecla', step: { action: 'tecla', value: 'Enter' } },
  { label: 'Abrir outro endereço', step: { action: 'abrir', url: '' } },
  { label: 'Voltar à página anterior', step: { action: 'voltar' } },
  { label: 'Recarregar a página', step: { action: 'recarregar' } },
]

/** O que faz sentido em um aplicativo. */
export const APP_STEPS: { label: string; step: Step }[] = [
  ...NEW_STEPS.filter(({ step }) => worksInApp(step)),
  { label: 'Voltar para a tela anterior', step: { action: 'voltar-tela' } },
]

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
        label: `Usar o fluxo ${name}`,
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
          Os testes que usam este fluxo passam a fazer os passos novos.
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
                ? 'Há mudanças não salvas. Salvar apaga o último resultado dos testes que usam o fluxo.'
                : 'Há mudanças não salvas. Salvar apaga o último resultado, que era do teste anterior.'
              : 'Nada mudou ainda.'}
        </span>
      </div>
    </form>
  )
}
