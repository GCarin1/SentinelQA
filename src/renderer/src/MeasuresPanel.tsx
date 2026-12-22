import { Copy, X } from 'lucide-react'
import { colorText, contrastText, measureFacts, measuresText, type ElementMeasures } from '../../shared/element-style'
import type { Draft } from '../../shared/types'
import type { Notice } from './App'
import { sentinel } from './bridge'
import { StatusIcon } from './ui/Badge'

interface Props {
  measures: ElementMeasures
  close: () => void
  act: (work: Promise<unknown>) => Promise<unknown>
  onDraft: (draft: Draft) => void
  notify: (notice: Notice | null) => void
}

/** Medidas e estilos do elemento escolhido no menu do botão direito. */
export function MeasuresPanel({ measures, close, act, onDraft, notify }: Props) {
  const { name, tag, selector, box, margin, border, padding, font, background, contrast, reason } = measures
  const edges = { margem: margin, borda: border, preenchimento: padding }
  const color = (label: string, value: Parameters<typeof colorText>[0]) => (
    <>
      <dt>{label}</dt>
      <dd>
        <i className="swatch" style={{ background: `rgba(${value.join(',')})` }} aria-hidden /> {colorText(value)}
      </dd>
    </>
  )
  const facts = new Map(measureFacts(measures))
  return (
    <aside className="report scroll" aria-label="Medidas e estilos">
      <header className="row">
        <h2>Medidas e estilos</h2>
        <button className="icon" aria-label="Fechar as medidas" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div>
        <strong>{name}</strong>
        <p className="hint selector">
          {tag}, {selector}
        </p>
      </div>
      <div className="box-model" aria-hidden>
        {(['margem', 'borda', 'preenchimento'] as const).reduceRight(
          (inside, edge) => (
            <div className={`edge-${edge}`}>
              <small>{edge}</small>
              {edges[edge].map((side, index) => (
                <span key={index}>{Math.round(side * 10) / 10}</span>
              ))}
              {inside}
            </div>
          ),
          <b>
            {Math.round(box.width)} x {Math.round(box.height)}
          </b>,
        )}
      </div>
      <dl className="measures">
        {['Tamanho', 'Posição', 'Margem', 'Borda', 'Preenchimento', 'Fonte', 'Tamanho da fonte', 'Altura da linha'].map(
          (label) =>
            facts.has(label) && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{facts.get(label)}</dd>
              </div>
            ),
        )}
        {font && <div>{color('Cor do texto', font.color)}</div>}
        <div>{color('Cor de fundo', background)}</div>
      </dl>
      <div className="contrast">
        <h3>Contraste do texto</h3>
        {contrast ? (
          <p className="row">
            <StatusIcon tone={contrast.passes ? 'ok' : 'erro'} /> {contrastText(contrast)}
          </p>
        ) : (
          <p className="hint">Não calculado. {reason}</p>
        )}
      </div>
      <div className="row wrap">
        <button className="primary" onClick={() => void act(sentinel.reportMeasures().then(onDraft))}>
          Relatar bug
        </button>
        <button
          onClick={() => void act(sentinel.copyText(measuresText(measures)).then(() => notify({ kind: 'ok', text: 'Medidas copiadas.' })))}
        >
          <Copy size={14} aria-hidden /> Copiar
        </button>
      </div>
    </aside>
  )
}
