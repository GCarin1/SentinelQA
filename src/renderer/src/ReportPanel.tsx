import { PenLine, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { titleValues } from '../../shared/bug-place'
import { titleStart } from '../../shared/bug-template'
import type { Bug, BugText, Draft, Settings } from '../../shared/types'
import { latestOf, sentinel } from './bridge'
import { BugForm, EvidenceFacts } from './BugForm'
import { ImageEditor } from './ImageEditor'
import { Zoom } from './ui/Zoom'

interface Props {
  draft: Draft
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  onSaved: (bug: Bug) => void
  onDiscard: () => void
  onChange: (draft: Draft) => void
  /** O editor de imagem abriu ou fechou. */
  onMarking?: (on: boolean) => void
  /** Falso na página do navegador, onde o site cobriria a imagem ampliada. */
  zoom?: boolean
  /** O que mais a pessoa pode juntar ao relato. */
  children?: ReactNode
}

/** O que já foi escrito em cada relato aberto, para continuar ao voltar de outra página. */
const written = new Map<string, BugText>()

export function ReportPanel({ draft, settings, save, onSaved, onDiscard, onChange, onMarking, zoom = false, children }: Props) {
  const [marking, setMarking] = useState<Draft['images'][number] | null>(null)
  // O relato aberto fica com o modelo que tinha, mesmo que as configurações mudem.
  const [template] = useState(() => ({
    start: titleStart(settings.bugTemplate.title, titleValues(draft.evidence, settings, latestOf('project')?.name ?? '')),
    sections: settings.bugTemplate.sections,
    severity: settings.bugTemplate.severity,
  }))
  const mark = (image: typeof marking) => {
    setMarking(image)
    onMarking?.(image !== null)
  }
  useEffect(() => () => onMarking?.(false), [])
  const others = draft.images.filter(({ name }) => name !== marking?.name).map(({ label }) => label)
  return (
    <aside className="report scroll">
      <header className="row">
        <h2>Novo bug</h2>
        <button className="icon" aria-label="Descartar relato" onClick={() => (written.delete(draft.id), onDiscard())}>
          <X size={16} />
        </button>
      </header>
      <div className="shots">
        {draft.images.map((image) => (
          <figure key={image.name}>
            {zoom ? (
              <Zoom className="shot" src={image.dataUrl} alt={image.label} />
            ) : (
              <img className="shot" src={image.dataUrl} alt={image.label} />
            )}
            <MarkButton label={image.label} open={() => mark(image)} />
          </figure>
        ))}
      </div>
      {draft.evidence.app?.notice && <p className="warning-text">{draft.evidence.app.notice}</p>}
      {children}
      <BugForm
        initial={{ title: draft.title, description: draft.description ?? '', severity: draft.severity ?? template.severity }}
        kept={written.get(draft.id)}
        onText={(text) => void written.set(draft.id, text)}
        template={template}
        settings={settings}
        save={save}
        ask={(note, ai) => sentinel.askDraft(draft.id, note, ai)}
        submit={(text) => sentinel.saveBug(draft.id, text).then((bug) => (written.delete(draft.id), onSaved(bug)))}
        submitLabel="Salvar bug"
        createLabel="Criar com IA"
      />
      {marking && (
        <ImageEditor
          src={marking.dataUrl}
          label={marking.label}
          notes={[
            ...(others.length ? [`O mesmo dado pode estar em outra captura deste relato: ${others.join(', ')}.`] : []),
            ...(draft.evidence.test ? [VIDEO_NOTE] : []),
            TEXT_NOTE,
          ]}
          save={(dataUrl, covers) => sentinel.replaceDraftImage(draft.id, marking.name, dataUrl, covers).then(onChange)}
          close={() => mark(null)}
        />
      )}
      <EvidenceFacts evidence={draft.evidence} />
    </aside>
  )
}

export const TEXT_NOTE = 'O texto das evidências também não muda.'
export const VIDEO_NOTE = 'O vídeo da falha, as telas de comparação e outros bugs deste teste não mudam.'

export function MarkButton({ label, open }: { label: string; open: () => void }) {
  return (
    <button type="button" className="link" aria-label={`Marcar ou cobrir: ${label}`} onClick={open}>
      <PenLine size={13} aria-hidden /> Marcar ou cobrir
    </button>
  )
}
