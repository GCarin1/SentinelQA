import { X } from 'lucide-react'
import type { Bug, Draft, Settings } from '../../shared/types'
import { sentinel } from './bridge'
import { BugForm } from './BugForm'

interface Props {
  draft: Draft
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  onSaved: (bug: Bug) => void
  onDiscard: () => void
}

export function ReportPanel({ draft, settings, save, onSaved, onDiscard }: Props) {
  return (
    <aside className="report scroll">
      <header className="row">
        <h2>Novo bug</h2>
        <button className="icon" aria-label="Descartar relato" onClick={onDiscard}>
          <X size={16} />
        </button>
      </header>
      {draft.images.toReversed().map(({ name, label, dataUrl }) => (
        <img key={name} className="shot" src={dataUrl} alt={label} />
      ))}
      <BugForm
        initial={{ title: draft.title, description: draft.description ?? '', severity: 'media' }}
        evidence={draft.evidence}
        settings={settings}
        save={save}
        ask={(note) => sentinel.askDraft(draft.id, note)}
        submit={(text) => sentinel.saveBug(draft.id, text).then(onSaved)}
        submitLabel="Salvar bug"
        createLabel="Criar com IA"
      />
    </aside>
  )
}
