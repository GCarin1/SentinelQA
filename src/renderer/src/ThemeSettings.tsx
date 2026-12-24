import { Download, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { contrastRatio } from '../../shared/element-style'
import { freeName } from '../../shared/screens'
import {
  checkThemes,
  colorsOf,
  presetOf,
  resolveTheme,
  setColor,
  starterCss,
  SYSTEM_THEME,
  THEME_COLORS,
  THEMES,
  type OwnTheme,
  type Theme,
  type ThemeColor,
} from '../../shared/themes'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { previewTheme, ruleCount, shownColor, whenPaused } from './theme'
import { confirmAction } from './ui/Dialog'
import { canLeave, setUnsaved } from './unsaved'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice) => void
  /** Opções que aparecem antes do tema. */
  before?: ReactNode
}

/** Pares que precisam ser lidos: o que se escreve, sobre o quê e o contraste mínimo. */
const PAIRS: [string, ThemeColor, ThemeColor][] = [
  ['Texto sobre Fundo', 'text', 'bg'],
  ['Texto sobre Painéis', 'text', 'panel'],
  ['Texto sobre Botões', 'text', 'raised'],
  ['Texto sobre Menus', 'text', 'float'],
  ['Texto secundário sobre Fundo', 'muted', 'bg'],
  ['Texto secundário sobre Painéis', 'muted', 'panel'],
  ['Destaque sobre Fundo', 'accent', 'bg'],
  ['Texto sobre o Destaque', 'accent-ink', 'accent'],
  ['Passou sobre Painéis', 'ok', 'panel'],
  ['Atenção sobre Painéis', 'warning', 'panel'],
  ['Falhou sobre Painéis', 'error', 'panel'],
]
/** Com um tema todo ilegível, os primeiros avisos bastam. */
const MAX_WARNINGS = 4
const hex = (name: ThemeColor) =>
  `#${shownColor(name)
    .slice(0, 3)
    .map((part) => Math.round(part).toString(16).padStart(2, '0'))
    .join('')}`
const values = () => Object.fromEntries(THEME_COLORS.map(({ name }) => [name, hex(name)])) as Record<ThemeColor, string>

/** Miniatura da janela nas cores do tema. */
function Sample({ colors }: Pick<Theme, 'colors'>) {
  return (
    <span className="theme-sample" style={{ background: colors.bg, borderColor: colors['line-strong'] }} aria-hidden>
      <i style={{ background: colors.panel, borderColor: colors.line }}>
        <b style={{ background: colors.raised }} />
        <b style={{ background: colors.muted }} />
      </i>
      <i>
        <b style={{ background: colors.text }} />
        <b style={{ background: colors.accent }} />
        <span>
          <b style={{ background: colors.ok }} />
          <b style={{ background: colors.warning }} />
          <b style={{ background: colors.error }} />
        </span>
      </i>
    </span>
  )
}

/** Escolha do tema e edição dos temas próprios, com o resultado na hora. */
export function ThemeSettings({ settings, save, notify, before }: Props) {
  const { theme, themes } = settings
  const [editing, setEditing] = useState<OwnTheme | null>(null)
  const [shown, setShown] = useState<Record<ThemeColor, string> | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const saved = editing && themes.find(({ id }) => id === editing.id)
  const changed = editing !== null && (!saved || saved.name !== editing.name || saved.css !== editing.css)
  const file = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  /** Quem abriu o editor, para o foco voltar a ele. */
  const opener = useRef<string | null>(null)
  /** Ctrl+Alt+0 parou a prévia. A próxima mudança a mostra de novo. */
  const [paused, setPaused] = useState(false)
  const change = (patch: Partial<OwnTheme>) => {
    setPaused(false)
    setEditing((now) => now && { ...now, ...patch })
  }

  useEffect(() => {
    previewTheme(paused ? null : editing)
    if (!editing) return setShown(null)
    if (paused) return
    setShown(values())
    const weak = PAIRS.flatMap(([label, front, back]) => {
      const ratio = contrastRatio(shownColor(front), shownColor(back))
      return ratio < 4.5 ? [`${label}: contraste ${ratio.toFixed(1).replace('.', ',')}. O recomendado é 4,5.`] : []
    })
    setWarnings([
      ...(editing.css.replace(/\/\*[\s\S]*?\*\//g, '').trim() && !ruleCount() ? ['Nenhuma regra de CSS foi reconhecida.'] : []),
      ...weak.slice(0, MAX_WARNINGS),
      ...(weak.length > MAX_WARNINGS
        ? [`Mais ${weak.length - MAX_WARNINGS} ${weak.length - MAX_WARNINGS === 1 ? 'par' : 'pares'} com pouco contraste.`]
        : []),
    ])
  }, [editing, paused])
  useEffect(() => {
    whenPaused(() => setPaused(true))
    return () => whenPaused(() => {})
  }, [])
  useEffect(() => () => previewTheme(null), [])
  useEffect(() => setUnsaved(changed ? 'o tema' : null), [changed])
  useEffect(() => () => setUnsaved(null), [])
  useEffect(() => {
    if (editing) {
      opener.current = saved ? editing.id : ''
      void form.current?.scrollIntoView({ block: 'nearest' })
      nameField.current?.focus({ preventScroll: true })
    } else if (opener.current !== null) {
      // Um tema novo, depois de salvo, já está na lista.
      const button =
        document.querySelector<HTMLElement>(`[data-edit="${opener.current}"]`) ?? document.querySelector<HTMLElement>('[data-edit=""]')
      opener.current = null
      button?.focus()
    }
  }, [editing?.id])

  const edit = async (next: OwnTheme | null) => {
    if (!(await canLeave())) return
    setProblem('')
    setPaused(false)
    setEditing(next)
  }
  const choose = (id: string) =>
    void canLeave().then((yes) => {
      if (!yes) return
      setEditing(null)
      return save({ theme: id })
    })
  const create = () => {
    const { preset, css } = resolveTheme(theme, themes, matchMedia('(prefers-color-scheme: dark)').matches)
    void edit({
      id: crypto.randomUUID(),
      name: freeName(
        'Meu tema',
        themes.map(({ name }) => name),
      ),
      base: preset.id,
      css: css || starterCss(preset),
    })
  }
  const store = async () => {
    if (!editing || saving) return
    const next = saved ? themes.map((item) => (item.id === editing.id ? editing : item)) : [...themes, editing]
    try {
      checkThemes(next)
    } catch (error) {
      return setProblem(messageOf(error))
    }
    setSaving(true)
    try {
      // Grava direto para saber se deu certo antes de fechar o editor.
      await sentinel.setSettings({ themes: next, theme: editing.id })
      await save({})
      setProblem('')
      setEditing(null)
      notify({ kind: 'ok', text: 'Tema salvo.' })
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setSaving(false)
    }
  }
  const remove = async (item: OwnTheme) => {
    if (
      !(await confirmAction({
        title: `Excluir o tema ${item.name}?`,
        text: 'O CSS dele será apagado deste computador.',
        action: 'Excluir',
      }))
    )
      return
    if (editing?.id === item.id) setEditing(null)
    await save({ themes: themes.filter(({ id }) => id !== item.id), ...(theme === item.id && { theme: item.base }) })
  }
  const download = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([editing!.css], { type: 'text/css' }))
    link.download = `${editing!.name.replace(/[^\p{L}\d -]/gu, '') || 'tema'}.css`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }

  const option = (id: string, name: string, hint: string, sample: Theme['colors'][]) => (
    <label key={id} className={theme === id ? 'theme chosen' : 'theme'}>
      <span className="theme-samples">
        {sample.map((colors, index) => (
          <Sample key={index} colors={colors} />
        ))}
      </span>
      <span className="row title">
        <input type="radio" name="tema" checked={theme === id} onChange={() => choose(id)} />
        <span>
          {name}
          <small>{hint}</small>
        </span>
      </span>
    </label>
  )

  return (
    <section className="wide">
      <h2>Aparência</h2>
      {before}
      <h3>Tema</h3>
      <p className="hint">Muda as cores do SentinelQA. O site testado e as capturas continuam como são.</p>
      <div className="theme-choice" role="radiogroup" aria-label="Tema">
        <div className="themes">
          {option(SYSTEM_THEME, 'Como o computador', 'Grafite ou Claro', [presetOf('grafite').colors, presetOf('claro').colors])}
          {THEMES.map(({ id, name, light, colors }) =>
            option(id, name, id === 'claro' ? 'Fundo branco' : light ? 'Claro' : 'Escuro', [colors]),
          )}
        </div>
        <div className="row">
          <h3>Seus temas</h3>
          <button data-edit="" onClick={create} disabled={editing !== null && !saved}>
            <Plus size={14} aria-hidden /> Criar tema
          </button>
        </div>
        {themes.length === 0 && !editing && (
          <p className="hint">
            Crie um tema a partir do que está em uso. Mude as cores pela lista ou escreva CSS, e o resultado aparece na hora.
          </p>
        )}
        {themes.length > 0 && (
          <ul className="own-themes">
            {themes.map((item) => (
              <li
                key={item.id}
                className={theme === item.id ? 'chosen' : undefined}
                aria-current={editing?.id === item.id ? 'true' : undefined}
              >
                <Sample colors={colorsOf(item)} />
                <label className="check">
                  <input type="radio" name="tema" checked={theme === item.id} onChange={() => choose(item.id)} />
                  {item.name}
                </label>
                <button data-edit={item.id} onClick={() => void edit(item)} aria-label={`Editar ${item.name}`}>
                  <Pencil size={14} aria-hidden /> Editar
                </button>
                <button className="icon" onClick={() => void remove(item)} aria-label={`Excluir ${item.name}`} title="Excluir">
                  <Trash2 size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && (
        <form
          ref={form}
          className="theme-editor"
          aria-label="Editar tema"
          onSubmit={(event) => {
            event.preventDefault()
            void store()
          }}
        >
          <h3>{saved ? `Editar ${saved.name}` : 'Novo tema'}</h3>
          <label>
            Nome do tema
            <input ref={nameField} value={editing.name} maxLength={60} onChange={({ target }) => change({ name: target.value })} />
          </label>
          <p className="hint">
            {paused
              ? 'A prévia parou. Mude o CSS ou uma cor para vê-la de novo.'
              : 'Se a tela ficar ilegível, Ctrl+Alt+0 volta ao Grafite sem perder o que você escreveu.'}
          </p>
          {warnings.length > 0 && (
            <ul className="warning-text" role="status">
              {warnings.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
          <div className="theme-body">
            <fieldset>
              <legend>Cores</legend>
              {THEME_COLORS.map(({ name, label }) => (
                <label key={name}>
                  <input
                    type="color"
                    value={shown?.[name] ?? '#000000'}
                    onChange={({ target }) => change({ css: setColor(editing.css, name, target.value) })}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <label className="theme-css">
              CSS
              <textarea
                aria-label="CSS do tema"
                spellCheck={false}
                value={editing.css}
                onChange={({ target }) => change({ css: target.value })}
              />
            </label>
          </div>
          {problem && (
            <p className="error-text" role="alert">
              {problem}
            </p>
          )}
          <div className="row wrap">
            <button className="primary" disabled={saving || !changed}>
              Salvar tema
            </button>
            <button type="button" onClick={() => void edit(null)}>
              Cancelar
            </button>
            <div className="spacer" />
            <button type="button" onClick={() => file.current!.click()}>
              <FolderOpen size={14} aria-hidden /> Abrir arquivo CSS
            </button>
            <button type="button" onClick={download}>
              <Download size={14} aria-hidden /> Salvar em arquivo
            </button>
            <input
              ref={file}
              type="file"
              accept=".css"
              hidden
              aria-label="Arquivo CSS do tema"
              onChange={({ target }) => {
                const [picked] = target.files ?? []
                target.value = ''
                if (!picked) return
                if (picked.size > 400_000) return setProblem('O CSS do tema passa de 100 mil caracteres.')
                void picked.text().then((css) => change({ css }))
              }}
            />
          </div>
        </form>
      )}
      {!editing && <p className="hint">Se um CSS deixar a tela ilegível, Ctrl+Alt+0 volta ao tema Grafite.</p>}
    </section>
  )
}
