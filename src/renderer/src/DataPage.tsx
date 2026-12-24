import { Folder, Layers, Lock, Pencil, Plus, Server, Trash2 } from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { isSecretName, missingSecrets, type Datum } from '../../shared/data'
import { documentsIn } from '../../shared/documents'
import { checkData, checkEnvironments, COLOR_LABEL, type Environment } from '../../shared/environments'
import { ENVIRONMENT_COLORS, PAGE_WAITS, STEP_WAITS, type EnvironmentColor } from '../../shared/preferences'
import { expandStep, findMethod, type Method } from '../../shared/methods'
import type { TestCase } from '../../shared/steps'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { environmentStyle } from './EnvironmentBand'
import { Badge } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { canLeave, useUnsaved } from './unsaved'

interface Props {
  tests: TestCase[]
  methods: Method[]
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** Há um projeto aberto: os valores que não são senha ficam na pasta dele. */
  inProject: boolean
  views: ReactNode
  notify: (notice: Notice | null) => void
}

const EMPTY: Environment = { name: '', site: '', api: '' }
const count = (total: number, one: string, many: string) => (total === 1 ? `1 ${one}` : `${total} ${many}`)

/** Valores que os testes usam pelo nome, gerais ou de um ambiente. */
export function DataPage({ tests, methods, settings, save, inProject, views, notify }: Props) {
  const { environments, data } = settings
  /** Ambiente aberto. Vazio são os dados que valem em qualquer um. */
  const [place, setPlace] = useState('')
  /** Nome do dado em edição, ou vazio para um novo. */
  const [editing, setEditing] = useState<string | null>(null)
  const [environment, setEnvironment] = useState<{ was: string; fields: Environment } | null>(null)
  const current = environments.find(({ name }) => name === place) ?? null
  const list = current ? (current.data ?? []) : data
  const title = current?.name ?? 'Qualquer ambiente'

  const used = new Map<string, number>()
  for (const { steps, examples } of tests) {
    const all = steps.flatMap((step) =>
      step.action === 'usar' && !findMethod(methods, step.method) ? [step] : [step, ...expandStep(step, methods)],
    )
    const names = [...JSON.stringify([all, examples]).matchAll(/<([^<>"\\]+)>/g)].map(([, name]) => name!)
    for (const name of new Set(names)) used.set(name, (used.get(name) ?? 0) + 1)
  }

  const apply = async (patch: Partial<Settings>, text: string): Promise<boolean> => {
    try {
      // Grava direto para saber se deu certo: a pasta do projeto pode recusar.
      await sentinel.setSettings(patch)
      await save({})
      notify({ kind: 'ok', text })
      return true
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
      return false
    }
  }
  const store = async (next: Datum[], text: string): Promise<boolean> => {
    try {
      const checked = checkData(next, current?.name ?? '')
      return await apply(
        current ? { environments: environments.map((item) => (item === current ? { ...item, data: checked } : item)) } : { data: checked },
        text,
      )
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
      return false
    }
  }
  /** Abre outro lugar ou formulário depois de perguntar pela edição aberta. */
  const leave = (then: () => void) => void canLeave().then((yes) => yes && then())
  const go = (name: string) => {
    setPlace(name)
    setEditing(null)
    setEnvironment(null)
  }
  const saveDatum = async (datum: Datum) => {
    const next = editing ? list.map((item) => (item.name === editing ? datum : item)) : [...list, datum]
    if (await store(next, 'Dado salvo.')) setEditing(null)
  }
  const removeDatum = async ({ name }: Datum) => {
    const uses = used.get(name) ?? 0
    const yes = await confirmAction({
      title: `Excluir o dado ${name}?`,
      text: uses ? `${count(uses, 'teste usa', 'testes usam')} este nome.` : 'Nenhum teste usa este nome.',
      action: 'Excluir dado',
    })
    if (!yes) return
    const done = await store(
      list.filter((item) => item.name !== name),
      'Dado excluído.',
    )
    // O formulário do dado que não existe mais não teria o que salvar.
    if (done && editing === name) setEditing(null)
  }
  const saveEnvironment = async ({ was, fields }: { was: string; fields: Environment }) => {
    try {
      const next = checkEnvironments(
        was ? environments.map((item) => (item.name === was ? { ...fields, ...(item.data && { data: item.data }) } : item)) : [...environments, fields],
      )
      const name = fields.name.trim()
      if (await apply({ environments: next, ...(was && settings.environment === was ? { environment: name } : {}) }, 'Ambiente salvo.'))
        go(name)
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
    }
  }
  const removeEnvironment = async ({ name, data: own = [] }: Environment) => {
    const yes = await confirmAction({
      title: `Excluir o ambiente ${name}?`,
      text: own.length
        ? `${count(own.length, 'dado dele também é apagado', 'dados dele também são apagados')}. Os testes continuam.`
        : 'Os testes continuam.',
      action: 'Excluir ambiente',
    })
    if (yes && (await apply({ environments: environments.filter((item) => item.name !== name) }, 'Ambiente excluído.'))) go('')
  }

  const row = (name: string, items: Datum[], color?: EnvironmentColor) => {
    const missing = missingSecrets(items)
    return (
      <li key={name}>
        <button aria-current={name === (current?.name ?? '') ? 'true' : undefined} onClick={() => leave(() => go(name))}>
          {name ? <Server size={15} className={color && 'env-icon'} style={color && environmentStyle(color)} aria-hidden /> : <Layers size={15} aria-hidden />}
          <div>
            <span>{name || 'Qualquer ambiente'}</span>
            <small>{items.length ? count(items.length, 'dado', 'dados') : 'nenhum dado'}</small>
            {missing > 0 && <Badge tone="aviso">{missing === 1 ? 'Falta 1 senha' : `Faltam ${missing} senhas`}</Badge>}
          </div>
        </button>
      </li>
    )
  }
  return (
    <div className="register">
      <header className="register-head">
        <div className="row">
          <h2>Testes</h2>
          {views}
          <div className="spacer" />
          <button className="primary" disabled={editing !== null || environment !== null} onClick={() => setEditing('')}>
            <Plus size={14} aria-hidden /> Criar dado
          </button>
        </div>
      </header>
      <div className="data-page">
        <div className="places">
          <ul className="bug-list scroll" aria-label="Onde o dado vale">
            {row('', data)}
            {environments.map((item) => row(item.name, item.data ?? [], item.color))}
          </ul>
          <footer>
            <button disabled={environment !== null} onClick={() => leave(() => setEnvironment({ was: '', fields: EMPTY }))}>
              <Plus size={14} aria-hidden /> Criar ambiente
            </button>
          </footer>
        </div>
        <section className="scroll" aria-label={environment ? 'Ambiente' : title}>
          {environment ? (
            <EnvironmentForm
              initial={environment.fields}
              isNew={!environment.was}
              general={settings}
              cancel={() => setEnvironment(null)}
              save={(fields) => void saveEnvironment({ was: environment.was, fields })}
            />
          ) : (
            <>
              <header>
                <div className="row">
                  <h2>{title}</h2>
                  <div className="spacer" />
                  {current && (
                    <>
                      <button
                        onClick={() =>
                          leave(() => setEnvironment({ was: current.name, fields: current }))
                        }
                      >
                        <Pencil size={14} aria-hidden /> Editar ambiente
                      </button>
                      <button
                        className="icon"
                        aria-label={`Excluir ambiente ${current.name}`}
                        title={`Excluir ambiente ${current.name}`}
                        onClick={() => void removeEnvironment(current)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
                <p className="hint">
                  {current
                    ? `Site ${current.site}${current.api ? `, API ${current.api}` : ''}`
                    : 'Valem em todos. Um ambiente pode ter outro valor para o mesmo nome.'}
                </p>
              </header>
              {editing !== null && (
                <DatumForm
                  key={`${title} ${editing}`}
                  initial={list.find(({ name }) => name === editing) ?? null}
                  inProject={inProject}
                  cancel={() => setEditing(null)}
                  save={(datum) => void saveDatum(datum)}
                />
              )}
              {list.length > 0 && (
                <table>
                  <caption className="sr-only">Dados: {title}</caption>
                  <thead>
                    <tr>
                      <th>Nome nos passos</th>
                      <th>Valor</th>
                      <th>Onde o valor fica</th>
                      <th>Uso</th>
                      <th>
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...list]
                      .sort((a, b) => missingSecrets([b]) - missingSecrets([a]) || a.name.localeCompare(b.name, 'pt-BR'))
                      .map((datum) => {
                        const { name, value, secret } = datum
                        const missing = secret && !value
                        const general = current && data.some((item) => item.name === name)
                        return (
                          <tr key={name} className={missing ? 'missing' : undefined}>
                            <td>
                              <code>{`<${name}>`}</code>
                            </td>
                            <td>
                              {missing ? (
                                <FillSecret
                                  name={name}
                                  save={(filled) =>
                                    void store(
                                      list.map((item) => (item === datum ? { ...item, value: filled } : item)),
                                      'Senha guardada neste computador.',
                                    )
                                  }
                                />
                              ) : (
                                <span className={secret || !value ? 'hint' : undefined}>
                                  {secret ? 'Valor guardado' : value || 'vazio'}
                                </span>
                              )}
                              {general && <small>Aqui vale este, e não o de Qualquer ambiente.</small>}
                            </td>
                            <td>
                              <span className="hint">
                                {secret || !inProject ? <Lock size={13} aria-hidden /> : <Folder size={13} aria-hidden />}{' '}
                                {secret || !inProject ? 'Só neste computador' : 'Na pasta'}
                              </span>
                            </td>
                            <td>{used.get(name) ? count(used.get(name)!, 'teste', 'testes') : 'sem uso'}</td>
                            <td>
                              <button
                                className="icon"
                                aria-label={`Editar ${name}`}
                                title={`Editar ${name}`}
                                onClick={() => leave(() => setEditing(name))}
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                className="icon"
                                aria-label={`Excluir dado ${name}`}
                                title={`Excluir dado ${name}`}
                                onClick={() => void removeDatum(datum)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              )}
              <p className="hint">
                {list.length === 0 &&
                  editing === null &&
                  'Um dado guarda um valor com nome, como um usuário ou um cupom, para vários testes usarem. '}
                Nos passos, escreva o nome entre {'< >'}, como em <code>{'preencho "Senha" com "<SENHA>"'}</code>.
                {environments.length === 0 && ' Para rodar os mesmos testes em outro endereço do sistema, crie um ambiente.'}
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function FillSecret({ name, save }: { name: string; save: (value: string) => void }) {
  const [value, setValue] = useState('')
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save(value)
      }}
    >
      <strong className="warning-text">Falta a senha neste computador</strong>
      <div className="row">
        <input
          required
          type="password"
          autoComplete="off"
          aria-label={`Senha de ${name}`}
          value={value}
          onChange={({ target }) => setValue(target.value)}
        />
        <button>Guardar</button>
      </div>
    </form>
  )
}

/** Um nome ou um valor que parece secreto é tratado assim sem a pessoa precisar lembrar. */
const looksSecret = ({ name, value }: Datum) => isSecretName(name) || documentsIn(value).length > 0

interface DatumFormProps {
  initial: Datum | null
  inProject: boolean
  cancel: () => void
  save: (datum: Datum) => void
}

function DatumForm({ initial, inProject, cancel, save }: DatumFormProps) {
  const [start] = useState<Datum>(
    initial ? { ...initial, value: initial.secret ? '' : initial.value } : { name: '', value: '', secret: false },
  )
  const [draft, setDraft] = useState(start)
  const forced = looksSecret(draft)
  const secret = draft.secret || forced
  useUnsaved('o dado', draft.value !== start.value || draft.name !== start.name || draft.secret !== start.secret)
  /** Uma senha guardada não aparece: para deixar de ser senha, o valor precisa ser digitado. */
  const revealed = initial?.secret === true && !secret
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // Uma senha já guardada não é mostrada: sem digitar outra, ela continua.
    save({ ...draft, secret, value: draft.value || (initial?.secret && secret ? initial.value : '') })
  }
  return (
    <form className="data-form" aria-label={initial ? `Editar ${initial.name}` : 'Criar dado'} onSubmit={submit}>
      <label>
        Nome do dado
        <input
          autoFocus={!initial}
          required
          readOnly={initial !== null}
          spellCheck={false}
          placeholder="CUPOM_VALIDO"
          value={draft.name}
          onChange={({ target }) => setDraft({ ...draft, name: target.value })}
        />
      </label>
      <label>
        Valor
        <input
          autoFocus={initial !== null}
          type={secret ? 'password' : 'text'}
          autoComplete="off"
          required={revealed}
          placeholder={revealed ? 'Digite o valor de novo' : initial?.secret ? 'Deixe vazio para manter o atual' : 'Valor usado nos testes'}
          value={draft.value}
          onChange={({ target }) => setDraft({ ...draft, value: target.value })}
        />
      </label>
      <div className="field">
        <label className="check">
          <input
            type="checkbox"
            disabled={forced}
            checked={secret}
            onChange={({ target }) => setDraft({ ...draft, secret: target.checked })}
          />
          É senha ou dado pessoal
        </label>
        <small className="under-check">
          {inProject
            ? 'O valor fica no cofre do sistema, neste computador. Só o nome vai para a pasta.'
            : 'Fica neste computador sem criptografia: use só contas de teste. O valor não vai nas exportações.'}
        </small>
      </div>
      <div className="row">
        <button className="primary">Salvar dado</button>
        <button type="button" onClick={cancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

interface EnvironmentFormProps {
  initial: Environment
  isNew: boolean
  /** As esperas que valem quando o ambiente não tem as próprias. */
  general: Pick<Settings, 'stepWait' | 'pageWait'>
  cancel: () => void
  save: (fields: Environment) => void
}

function EnvironmentForm({ initial, isNew, general, cancel, save }: EnvironmentFormProps) {
  const [draft, setDraft] = useState(initial)
  const [start] = useState(initial)
  const help = useId()
  useUnsaved('o ambiente', (['name', 'site', 'api', 'color', 'stepWait', 'pageWait'] as const).some((key) => draft[key] !== start[key]))
  const field = (label: string, key: 'name' | 'site' | 'api', placeholder: string) => (
    <label>
      {label}
      <input
        autoFocus={key === 'name'}
        required={key !== 'api'}
        spellCheck={false}
        placeholder={placeholder}
        value={draft[key]}
        onChange={({ target }) => setDraft({ ...draft, [key]: target.value })}
      />
    </label>
  )
  const wait = (label: string, key: 'stepWait' | 'pageWait', options: readonly number[]) => (
    <label>
      {label}
      <select
        value={draft[key] ?? ''}
        onChange={({ target }) => {
          const { [key]: _own, ...rest } = draft
          setDraft(target.value ? { ...rest, [key]: Number(target.value) } : rest)
        }}
      >
        <option value="">Igual ao geral ({general[key]} s)</option>
        {options.map((value) => (
          <option key={value} value={value}>
            {value} s
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <form
      className="environment-form"
      aria-label={isNew ? 'Novo ambiente' : `Editar ambiente ${initial.name}`}
      onSubmit={(event) => {
        event.preventDefault()
        save(draft)
      }}
    >
      <h2>{isNew ? 'Novo ambiente' : `Editar ${initial.name}`}</h2>
      <p className="hint">
        Um ambiente é um endereço do mesmo sistema. Cadastre todos, inclusive o que você usa ao gravar: ao escolher onde executar, os
        endereços são trocados só durante a execução.
      </p>
      {field('Nome do ambiente', 'name', 'Homologação')}
      <fieldset className="env-colors" aria-describedby={help}>
        <legend>Cor</legend>
        <div>
          {[undefined, ...ENVIRONMENT_COLORS].map((color) => (
            <label key={color ?? ''}>
              <input type="radio" name="cor" checked={draft.color === color} onChange={() => setDraft({ ...draft, color })} />
              <i className={color ? undefined : 'none'} style={color && environmentStyle(color)} aria-hidden />
              {color ? COLOR_LABEL[color] : 'Sem cor'}
            </label>
          ))}
        </div>
        <p className="hint" id={help}>
          Aparece no Navegador e em Testes, para você saber onde está.
        </p>
      </fieldset>
      {field('Endereço do site', 'site', 'https://homologacao.exemplo.com')}
      {field('Endereço da API, se for outro', 'api', 'https://api.homologacao.exemplo.com')}
      {wait('Espera em cada passo', 'stepWait', STEP_WAITS)}
      {wait('Espera para abrir uma página', 'pageWait', PAGE_WAITS)}
      <div className="row">
        <button className="primary">Salvar ambiente</button>
        <button type="button" onClick={cancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
