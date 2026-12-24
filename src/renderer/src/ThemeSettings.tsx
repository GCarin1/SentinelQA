import { Download, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { contrastRatio } from '../../shared/element-style'
import { freeName } from '../../shared/screens'
import { checkThemes, presetOf, resolveTheme, setColor, starterCss, SYSTEM_THEME, THEME_COLORS, THEMES, type OwnTheme, type Theme, type ThemeColor } from '../../shared/themes'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf } from './bridge'
import { previewTheme, ruleCount, shownColor } from './theme'
import { confirmAction } from './ui/Dialog'
import { canLeave, setUnsaved } from './unsaved'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice) => void
}

/** Pares que precisam ser lidos: o que se escreve, sobre o quê e o contraste mínimo. */
const PAIRS: [string, ThemeColor, ThemeColor][] = [
  ['O texto', 'text', 'bg'],
  ['O texto secundário', 'muted', 'panel'],
  ['O destaque', 'accent', 'bg'],
  ['O texto sobre o destaque', 'accent-ink', 'accent'],
  ['A cor de Falhou', 'error', 'panel'],
]
const hex = (name: ThemeColor) => `#${shownColor(name).slice(0, 3).map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`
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
export function ThemeSettings({ settings, save, notify }: Props) {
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

  useEffect(() => {
    previewTheme(editing)
    if (!editing) return setShown(null)
    setShown(values())
    setWarnings([
      ...(editing.css.replace(/\/\*[\s\S]*?\*\//g, '').trim() && !ruleCount() ? ['Nenhuma regra de CSS foi reconhecida.'] : []),
      ...PAIRS.flatMap(([label, front, back]) => {
        const ratio = contrastRatio(shownColor(front), shownColor(back))
        return ratio < 4.5 ? [`${label} tem contraste de ${ratio.toFixed(1).replace('.', ',')} para 1. O recomendado é 4,5.`] : []
      }),
    ])
  }, [editing])
  useEffect(() => () => previewTheme(null), [])
  useEffect(() => setUnsaved(changed ? 'o tema' : null), [changed])
  useEffect(() => () => setUnsaved(null), [])
  useEffect(() => void form.current?.scrollIntoView({ block: 'nearest' }), [editing?.id])

  const edit = async (next: OwnTheme | null) => {
    if (!(await canLeave())) return
    setProblem('')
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
    void edit({ id: crypto.randomUUID(), name: freeName('Meu tema', themes.map(({ name }) => name)), base: preset.id, css: css || starterCss(preset) })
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
    await save({ themes: next, theme: editing.id })
    setSaving(false)
    setEditing(null)
    notify({ kind: 'ok', text: 'Tema salvo.' })
  }
  const remove = async (item: OwnTheme) => {
    if (!(await confirmAction({ title: `Excluir o tema ${item.name}?`, text: 'O CSS dele será apagado deste computador.', action: 'Excluir' }))) return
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
      <p className="hint">Muda as cores do SentinelQA. O site testado e as capturas continuam como são.</p>
      <div className="themes" role="radiogroup" aria-label="Tema">
        {option(SYSTEM_THEME, 'Como o computador', 'Grafite ou Claro', [presetOf('grafite').colors, presetOf('claro').colors])}
        {THEMES.map(({ id, name, light, colors }) => option(id, name, light ? 'Claro' : 'Escuro', [colors]))}
      </div>
      <div className="row">
        <h3>Seus temas</h3>
        <button onClick={create} disabled={editing !== null && !saved}>
          <Plus size={14} aria-hidden /> Criar tema
        </button>
      </div>
      {themes.length === 0 && !editing && (
        <p className="hint">Crie um tema a partir do que está em uso. Mude as cores pela lista ou escreva CSS, e o resultado aparece na hora.</p>
      )}
      {themes.length > 0 && (
        <ul className="own-themes">
          {themes.map((item) => (
            <li key={item.id} className={theme === item.id ? 'chosen' : undefined}>
              <label className="check">
                <input type="radio" name="tema" checked={theme === item.id} onChange={() => choose(item.id)} />
                {item.name}
              </label>
              <button onClick={() => void edit(item)} aria-label={`Editar ${item.name}`}>
                <Pencil size={14} aria-hidden /> Editar
              </button>
              <button className="icon" onClick={() => void remove(item)} aria-label={`Excluir ${item.name}`} title="Excluir">
                <Trash2 size={15} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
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
          <label>
            Nome do tema
            <input value={editing.name} maxLength={60} onChange={({ target }) => setEditing({ ...editing, name: target.value })} />
          </label>
          <div className="theme-body">
            <fieldset>
              <legend>Cores</legend>
              {THEME_COLORS.map(({ name, label }) => (
                <label key={name}>
                  <input
                    type="color"
                    value={shown?.[name] ?? '#000000'}
                    onChange={({ target }) => setEditing({ ...editing, css: setColor(editing.css, name, target.value) })}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <label className="theme-css">
              CSS
              <textarea aria-label="CSS do tema" spellCheck={false} value={editing.css} onChange={({ target }) => setEditing({ ...editing, css: target.value })} />
            </label>
          </div>
          {warnings.length > 0 && (
            <ul className="warning-text" role="status">
              {warnings.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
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
                void picked.text().then((css) => setEditing((now) => now && { ...now, css }))
              }}
            />
          </div>
        </form>
      )}
      <p className="hint">Se um CSS deixar a tela ilegível, Ctrl+Alt+0 volta ao tema Grafite.</p>
    </section>
  )
}
