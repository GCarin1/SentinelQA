import { useId, useState, type ReactNode } from 'react'
import type { Settings } from '../../../shared/types'
import type { Notice } from '../App'
import { messageOf } from '../bridge'
import { useUnsaved } from '../unsaved'

/** O que cada bloco das configurações recebe. */
export interface BlockProps {
  settings: Settings
  /** Grava e mostra o erro no aviso. Para saber se deu certo, use `sentinel.setSettings` e depois `reload`. */
  save: (patch: Partial<Settings>) => Promise<void>
  reload: () => Promise<unknown>
  notify: (notice: Notice | null) => void
  /** Abre outra seção, depois de perguntar por uma edição não salva. */
  open: (section: SettingsSection) => void
  /** Abre a parte Dados da página Testes. */
  openData: () => void
  /** Abre a página Aplicativo. */
  openPhone: () => void
  /** Há um teste ou um agente em execução. */
  busy: boolean
}

/** Controle que a busca encontra. `id` é o do elemento na tela. */
export interface SearchItem {
  id: string
  label: string
  /** Outras palavras com que a pessoa pode procurar. */
  words: string
}

export type SettingsSection =
  | 'ia' | 'modelos' | 'agente' | 'testes' | 'bugs' | 'aparencia' | 'abertura' | 'atalhos'
  | 'privacidade' | 'armazenamento' | 'perfil' | 'novidades' | 'sobre'

/** Lista de escolhas prontas, que vale na hora. */
export function SelectSetting<T extends string | number>({ id, label, value, options, change, hint, disabled, waiting }: {
  id: string
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  change: (value: T) => void
  hint?: ReactNode
  disabled?: boolean
  /** Por um instante não aceita outra escolha, e o foco do teclado continua aqui. */
  waiting?: boolean
}) {
  const help = useId()
  return (
    <div className="select-setting">
      <label>
        {label}
        <select
          id={id}
          value={String(value)}
          disabled={disabled}
          aria-disabled={waiting || undefined}
          aria-describedby={hint ? help : undefined}
          onChange={({ target }) => !waiting && change(options[target.selectedIndex]!.value)}
        >
          {options.map((option) => (
            <option key={String(option.value)} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {hint && (
        <p className="hint" id={help}>
          {hint}
        </p>
      )}
    </div>
  )
}

/** Um item por linha. Quem usa guarda o texto, para ter mais de uma lista no mesmo formulário. */
export function LinesField({ id, label, value, change, rows = 4, placeholder, hint, error }: {
  id: string
  label: string
  value: string
  change: (value: string) => void
  rows?: number
  placeholder?: string
  hint?: ReactNode
  error?: string
}) {
  const help = useId()
  return (
    <div className="lines-field">
      <label>
        {label}
        <textarea
          id={id}
          rows={rows}
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={help}
          onChange={({ target }) => change(target.value)}
        />
      </label>
      <div id={help}>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        {hint && <p className="hint">{hint}</p>}
      </div>
    </div>
  )
}

/** Sem nada para salvar, continua no caminho do teclado: desabilitado, o foco se perderia logo depois de salvar. */
export function SaveButton({ changed, children }: { changed: boolean; children: ReactNode }) {
  return (
    <button className="primary" aria-disabled={!changed || undefined} onClick={(event) => !changed && event.preventDefault()}>
      {children}
    </button>
  )
}

/** Uma lista só, com o botão de salvar. `submit` lança o motivo quando recusa. */
export function LinesForm({ what, action, initial, submit, ...field }: Omit<Parameters<typeof LinesField>[0], 'value' | 'change' | 'error'> & {
  what: Parameters<typeof useUnsaved>[0]
  action: string
  initial: string[]
  submit: (lines: string[]) => Promise<unknown>
}) {
  const start = initial.join('\n')
  const [text, setText] = useState(start)
  const [error, setError] = useState('')
  useUnsaved(what, text !== start)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit(linesOf(text)).then(() => setError(''), (reason) => setError(messageOf(reason)))
      }}
    >
      <LinesField {...field} value={text} change={setText} error={error} />
      <SaveButton changed={text !== start}>{action}</SaveButton>
    </form>
  )
}

export const linesOf = (text: string): string[] => text.split('\n').map((line) => line.trim()).filter(Boolean)
