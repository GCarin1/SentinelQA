import { X } from 'lucide-react'
import type { Bug, Draft, Settings } from '../../shared/types'
import { sentinel } from './bridge'
import { BugForm, EvidenceFacts } from './BugForm'
import { Zoom } from './ui/Zoom'

interface Props {
  draft: Draft
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  onSaved: (bug: Bug) => void
  onDiscard: () => void
  /** Falso na página do navegador, onde o site cobriria a imagem ampliada. */
  zoom?: boolean
}

export function ReportPanel({ draft, settings, save, onSaved, onDiscard, zoom = false }: Props) {
  return (
    <aside className="report scroll">
      <header className="row">
        <h2>Novo bug</h2>
        <button className="icon" aria-label="Descartar relato" onClick={onDiscard}>
          <X size={16} />
        </button>
      </header>
      <div className="shots">
        {draft.images.map(({ name, label, dataUrl }) =>
          zoom ? <Zoom key={name} className="shot" src={dataUrl} alt={label} /> : <img key={name} className="shot" src={dataUrl} alt={label} />,
        )}
      </div>
      <BugForm
        initial={{ title: draft.title, description: draft.description ?? '', severity: 'media' }}
        settings={settings}
        save={save}
        ask={(note) => sentinel.askDraft(draft.id, note)}
        submit={(text) => sentinel.saveBug(draft.id, text).then(onSaved)}
        submitLabel="Salvar bug"
        createLabel="Criar com IA"
      />
      <EvidenceFacts evidence={draft.evidence} />
    </aside>
  )
}
