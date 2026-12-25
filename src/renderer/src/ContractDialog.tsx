import { useState, type FormEvent } from 'react'
import { CASE_KINDS, CASE_LABEL, type Contract, type ContractChoice } from '../../shared/contract'
import { messageOf, sentinel } from './bridge'
import { Modal } from './ui/Dialog'

interface Props {
  contract: Contract
  close: () => void
  done: (result: { created: number; repeated: number; folder: string }) => void
}

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item])

/** Escolhe as operações e os casos que viram testes de API. */
export function ContractDialog({ contract, close, done }: Props) {
  const able = contract.operations.flatMap(({ problem }, index) => (problem ? [] : [index]))
  const [choice, setChoice] = useState<ContractChoice>({
    server: contract.server,
    access: Object.fromEntries(contract.access.map(({ name }) => [name, '<token>'])),
    paths: contract.paths,
    kinds: [...CASE_KINDS],
    // Executar uma exclusão apaga de verdade, então ela só entra se a pessoa marcar.
    operations: able.filter((index) => contract.operations[index]!.method !== 'DELETE'),
  })
  const [working, setWorking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const chosen = choice.operations.map((index) => contract.operations[index]!)
  const cases = chosen.flatMap((operation) => operation.cases)
  const count = cases.filter(({ kind }) => choice.kinds.includes(kind)).length
  const guessed = cases.filter(({ kind, guessed }) => guessed && choice.kinds.includes(kind)).length
  const used = Object.keys(contract.paths).filter((name) => chosen.some(({ path }) => path.includes(`{${name}}`)))
  const access = contract.access.filter(({ name }) => chosen.some((operation) => operation.access === name))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setWorking(true)
    setProblem(null)
    try {
      done(await sentinel.createContractTests(choice))
    } catch (error) {
      setProblem(messageOf(error))
      setWorking(false)
    }
  }
  return (
    <Modal title={`Testes da API ${contract.title}`} close={close} wide>
      <form onSubmit={submit} className="contract">
        <div className="scroll">
          <div className="contract-fields">
            <label>
              Endereço da API
              <input required placeholder="https://api.exemplo.com" value={choice.server} onChange={({ target }) => setChoice({ ...choice, server: target.value })} />
            </label>
            {access.map(({ name }) => (
              <label key={name}>
                Credencial de {name}
                <input
                  required
                  type={/^<[^<>]*>?$/.test(choice.access[name]!) || !choice.access[name] ? 'text' : 'password'}
                  value={choice.access[name]}
                  onChange={({ target }) => setChoice({ ...choice, access: { ...choice.access, [name]: target.value } })}
                />
              </label>
            ))}
            {used.map((name) => (
              <label key={name}>
                Valor de {name} no endereço
                <input required value={choice.paths[name]} onChange={({ target }) => setChoice({ ...choice, paths: { ...choice.paths, [name]: target.value } })} />
              </label>
            ))}
          </div>
          {access.length > 0 && <p className="hint">Na credencial, um nome entre {'< >'} usa o dado com esse nome na aba Dados.</p>}
          <fieldset>
            <legend>Casos</legend>
            <div className="contract-kinds">
              {CASE_KINDS.map((kind) => (
                <label key={kind} className="check">
                  <input type="checkbox" checked={choice.kinds.includes(kind)} onChange={() => setChoice({ ...choice, kinds: toggle(choice.kinds, kind) })} />
                  {CASE_LABEL[kind]} ({cases.filter((item) => item.kind === kind).length})
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Operações</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={choice.operations.length === able.length}
                onChange={({ target }) => setChoice({ ...choice, operations: target.checked ? able : [] })}
              />
              Todas
            </label>
            <ul>
              {contract.operations.map(({ method, path, rule, cases: own, problem: reason }, index) => (
                <li key={index}>
                  <label className="check">
                    <input
                      type="checkbox"
                      disabled={reason !== null}
                      checked={choice.operations.includes(index)}
                      onChange={() => setChoice({ ...choice, operations: toggle(choice.operations, index).sort((a, b) => a - b) })}
                    />
                    <span>
                      <code>
                        {method} {path}
                      </code>
                      <small>{reason ? `Fica de fora: ${reason}.` : `${rule.slice(`${method} ${path}`.length).replace(/^: /, '') || 'Sem descrição'}, ${own.length} ${own.length === 1 ? 'caso' : 'casos'}`}</small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
        <p className="hint">
          Os testes fazem as chamadas de verdade: use um ambiente de teste. Operações DELETE vêm desmarcadas.
          {guessed > 0 && ` Em ${guessed} ${guessed === 1 ? 'caso' : 'casos'}, o contrato não diz a resposta esperada, e o status é o de costume.`}
        </p>
        {problem && (
          <p className="error-text" role="alert">
            {problem}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={working || !count}>
            {working ? 'Criando' : count === 1 ? 'Criar 1 teste' : `Criar ${count} testes`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
