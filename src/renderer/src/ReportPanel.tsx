import { PenLine, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { titleValues } from '../../shared/bug-place'
import { titleStart } from '../../shared/bug-template'
import { LIKENESS_TEXT, similarBugs, type Similar } from '../../shared/bug-similar'
import type { BugText, Draft, Settings } from '../../shared/types'
import { latestOf, messageOf, sentinel, useOnce } from './bridge'
import { BugForm, EvidenceFacts } from './BugForm'
import { ImageEditor } from './ImageEditor'
import { Zoom } from './ui/Zoom'

interface Props {
  draft: Draft
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** O relato saiu do painel. `listed` diz que foi para a lista, e não para os bugs. */
  onSaved: (message: string, listed: boolean) => void
  openBug: (id: number) => void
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
const written = new Map<string, { text: BugText; changed: boolean }>()
/** Relatos com captura marcada ou coberta. */
const marked = new Set<string>()
const forget = (id: string) => (written.delete(id), marked.delete(id))

export function ReportPanel({ draft, settings, save, onSaved, openBug, onDiscard, onChange, onMarking, zoom = false, children }: Props) {
  const [marking, setMarking] = useState<Draft['images'][number] | null>(null)
  // O relato aberto fica com o modelo que tinha, mesmo que as configurações mudem.
  const [template] = useState(() => ({
    start: titleStart(settings.bugTemplate.title, titleValues(draft.evidence, settings, latestOf('project')?.name ?? '')),
    sections: settings.bugTemplate.sections,
    severity: settings.bugTemplate.severity,
  }))
  const [leaving, setLeaving] = useState(false)
  const [similar, setSimilar] = useState<{ text: BugText; found: Similar[] } | null>(null)
  const done = (message: string, listed = false) => {
    forget(draft.id)
    onSaved(message, listed)
  }
  const store = (text: BugText, into?: number) => sentinel.saveBug(draft.id, text, into).then((bug) => done(into === undefined ? `Bug ${bug.id} salvo.` : `Relato juntado ao bug ${bug.id}.`))
  const collect = (text: BugText) => sentinel.collectDraft(draft.id, text).then(() => done(draft.collected ? 'Item atualizado na lista.' : 'Relato na lista de bugs, no Navegador.', true))
  const submit = async (text: BugText) => {
    const found = similarBugs({ title: text.title, evidence: draft.evidence }, await sentinel.listBugs(), template.start)
    if (found.length) setSimilar({ text, found })
    else await store(text)
  }
  const discard = () => {
    forget(draft.id)
    onDiscard()
  }
  const mark = (image: typeof marking) => {
    setMarking(image)
    onMarking?.(image !== null)
  }
  useEffect(() => () => onMarking?.(false), [])
  const others = draft.images.filter(({ name }) => name !== marking?.name).map(({ label }) => label)
  return (
    <aside className="report scroll">
      <header className="row">
        <h2>{draft.collected ? 'Item da lista' : 'Novo bug'}</h2>
        <button className="icon" aria-label={draft.collected ? 'Voltar à lista' : 'Descartar relato'} onClick={() => (written.get(draft.id)?.changed || marked.has(draft.id) ? setLeaving(true) : discard())}>
          <X size={16} />
        </button>
      </header>
      {/* A pergunta fica no painel: um diálogo ficaria atrás do site. */}
      {leaving && (
        <div className="suggestion" role="alertdialog" aria-label="Descartar relato">
          <p>{draft.collected ? 'Sair sem salvar? O item continua na lista como estava.' : 'Descartar este relato? O que você escreveu ou marcou será perdido.'}</p>
          <div className="row wrap">
            <button className="danger" onClick={discard}>
              {draft.collected ? 'Sair sem salvar' : 'Descartar'}
            </button>
            <button autoFocus onClick={() => setLeaving(false)}>
              Continuar escrevendo
            </button>
          </div>
        </div>
      )}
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
        kept={written.get(draft.id)?.text}
        onText={(text, changed) => {
          written.set(draft.id, { text, changed })
          // O texto da IA chega ao formulário junto com o aviso sobre ele: só outro texto o desfaz.
          setSimilar((now) => (now?.text === text ? now : null))
        }}
        template={draft.collected ? undefined : template}
        settings={settings}
        save={save}
        ask={(note, ai) => sentinel.askDraft(draft.id, note, ai)}
        submit={draft.collected ? collect : submit}
        submitLabel={draft.collected ? 'Salvar na lista' : 'Salvar bug'}
        createLabel={draft.collected ? undefined : 'Criar com IA'}
        other={draft.collected ? undefined : { label: 'Adicionar à lista', run: collect }}
      />
      {similar && <SimilarBugs found={similar.found} save={() => store(similar.text)} join={(id) => store(similar.text, id)} open={openBug} />}
      {marking && (
        <ImageEditor
          src={marking.dataUrl}
          label={marking.label}
          notes={[
            ...(others.length ? [`O mesmo dado pode estar em outra captura deste relato: ${others.join(', ')}.`] : []),
            ...(draft.evidence.test ? [VIDEO_NOTE] : []),
            TEXT_NOTE,
          ]}
          save={(dataUrl, covers) => sentinel.replaceDraftImage(draft.id, marking.name, dataUrl, covers).then((next) => {
            marked.add(draft.id)
            onChange(next)
          })}
          close={() => mark(null)}
        />
      )}
      <EvidenceFacts evidence={draft.evidence} />
    </aside>
  )
}

/** Bugs abertos que parecem o mesmo defeito. Quem decide é a pessoa. */
function SimilarBugs({ found, save, join, open }: { found: Similar[]; save: () => Promise<unknown>; join: (id: number) => Promise<unknown>; open: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const once = useOnce()
  const [error, setError] = useState('')
  const act = (work: () => Promise<unknown>) => once(() => work().catch((cause) => setError(messageOf(cause))))
  useEffect(() => {
    box.current?.focus()
    box.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <div className="suggestion similar" role="group" aria-label="Bug parecido" ref={box} tabIndex={-1}>
      <p role="alert">{found.length === 1 ? 'Já existe um bug aberto parecido.' : `Já existem ${found.length} bugs abertos parecidos.`} O relato ainda não foi salvo.</p>
      <ul>
        {found.map(({ bug, why, item }) => (
          <li key={bug.id}>
            <strong>
              nº {bug.id}, {bug.title}
            </strong>
            <small>
              {LIKENESS_TEXT[why]}
              {item && `, no item ${item}: ${bug.items[item - 2]!.title}`}
            </small>
            <div className="row wrap">
              <button type="button" aria-label={`Juntar ao bug ${bug.id}`} title="Este relato vira um item dele" onClick={() => act(() => join(bug.id))}>
                Juntar nele
              </button>
              <button type="button" className="link" aria-label={`Abrir o bug ${bug.id}`} title="O relato continua aberto no painel" onClick={() => open(bug.id)}>
                Abrir
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="row wrap">
        <button type="button" className="primary" onClick={() => act(save)}>
          Salvar assim mesmo
        </button>
      </div>
    </div>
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
