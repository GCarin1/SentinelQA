import type { Settings } from '../../shared/types'

/** Regra da equipe para o nome, abaixo do campo. O SentinelQA mostra, e não confere. */
export const NameRule = ({ id, settings }: { id: string; settings: Settings }) =>
  settings.testStyle.nameRule ? (
    <small id={id} className="name-rule">
      Regra do nome: {settings.testStyle.nameRule}
    </small>
  ) : null

/** As etiquetas de todo teste novo já vêm escritas, e a pessoa pode tirar. */
export const DefaultTags = ({ settings, value, change }: { settings: Settings; value: string; change: (value: string) => void }) =>
  settings.testStyle.tags.length ? (
    <label>
      Etiquetas
      <input value={value} spellCheck={false} onChange={({ target }) => change(target.value)} />
    </label>
  ) : null
