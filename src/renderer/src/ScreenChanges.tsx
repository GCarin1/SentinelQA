import { useEffect, useState } from 'react'
import type { ScreenChange } from '../../shared/visual'
import { sentinel } from './bridge'
import { Zoom } from './ui/Zoom'

/** Telas que não bateram com a imagem aprovada, para a pessoa decidir se é defeito ou mudança esperada. */
export function ScreenChanges({
  id,
  onApproved,
  fail,
}: {
  id: number
  onApproved: (left: number) => void
  fail: (error: unknown) => void
}) {
  const [changes, setChanges] = useState<ScreenChange[]>([])
  useEffect(() => void sentinel.screenChanges(id).then(setChanges, fail), [id])
  return changes.map(({ key, label, approved, current, difference }) => (
    <section key={key} className="screen-change" aria-label={`Tela ${label}`}>
      <h3>{label}</h3>
      <p className="hint">
        {approved
          ? 'Se a mudança é um defeito, relate como bug. Se é esperada, aprove a tela atual.'
          : 'Esta é a primeira imagem desta tela. Confira se está correta e aprove: as próximas execuções comparam com ela.'}
      </p>
      <div className="screens">
        {(
          [
            ['Aprovada', approved],
            ['Atual', current],
            ['O que mudou', difference],
          ] as const
        ).map(
          ([title, src]) =>
            src && (
              <figure key={title}>
                <Zoom src={src} alt={`${title}: ${label}`} />
                <figcaption className="hint">{title}</figcaption>
              </figure>
            ),
        )}
      </div>
      <div>
        <button
          onClick={() =>
            void sentinel.approveScreen(id, key).then((left) => {
              setChanges(left)
              onApproved(left.length)
            }, fail)
          }
        >
          Aprovar a tela atual
        </button>
      </div>
    </section>
  ))
}
