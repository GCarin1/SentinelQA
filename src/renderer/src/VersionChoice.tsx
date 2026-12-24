import { useEffect, useRef, useState } from 'react'
import { gherkinLines, type Keywords, type Step, type TestCase } from '../../shared/steps'
import { messageOf, sentinel } from './bridge'
import { editTest, formOf, stepsOf, type Building } from './building'
import type { Notice } from './App'
import { GherkinLine } from './ui/Gherkin'

interface Props {
  /** Edição aberta. */
  building: Building
  /** O teste como está gravado agora. */
  test: TestCase
  keywords: Keywords
  change: (next: Building) => void
  close: () => void
  notify: (notice: Notice | null) => void
}

const OTHER = ', outra versão'

/** O teste mudou enquanto era editado: a pessoa escolhe qual versão fica. */
export function VersionChoice({ building, test, keywords, change, close, notify }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mine, setMine] = useState(true)
  const [keepOther, setKeepOther] = useState(true)
  const [working, setWorking] = useState(false)
  useEffect(() => dialog.current?.showModal(), [])
  const saved = editTest(test)
  const sides = [stepsOf(building), test.steps] as const
  const same = (index: number) => JSON.stringify(sides[0][index]) === JSON.stringify(sides[1][index])
  const different = Array.from({ length: Math.max(sides[0].length, sides[1].length) }, (_, index) => index).filter((index) => !same(index))
  const numbers = different.map((index) => index + 1)
  const text =
    numbers.length === 0
      ? 'Os passos são iguais. Muda o nome, a organização ou os exemplos.'
      : numbers.length === 1
        ? `Só o passo ${numbers[0]} é diferente.`
        : `São diferentes os passos ${numbers.slice(0, -1).join(', ')} e ${numbers.at(-1)}.`

  const choose = async () => {
    setWorking(true)
    try {
      if (keepOther) {
        const other = formOf(mine ? saved : building)
        await sentinel.saveTest({ ...other, id: null, copyOf: test.id, name: `${other.name}${OTHER}` })
      }
      // Ficar com a edição só muda o ponto de partida: ela continua aberta, sem salvar.
      change(mine ? { ...building, saved: saved.saved } : saved)
      dialog.current?.close()
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
    } finally {
      setWorking(false)
    }
  }
  const card = (own: boolean, title: string, note: string, steps: Step[]) => {
    const lines = gherkinLines(steps, keywords)
    return (
      <label className={mine === own ? 'on' : undefined}>
        <span>
          <input type="radio" name="versao" checked={mine === own} onChange={() => setMine(own)} />
          <strong>{title}</strong>
          <small>{note}</small>
        </span>
        <ol className="scroll">
          {different.map((index) => (
            <li key={index}>
              <i>{index + 1}</i> {lines[index] ? <GherkinLine text={lines[index]} /> : <small>não existe</small>}
            </li>
          ))}
        </ol>
      </label>
    )
  }
  return (
    <dialog ref={dialog} className="dialog versions" aria-labelledby="versao-titulo" onClose={close}>
      <form
        method="dialog"
        onSubmit={(event) => {
          event.preventDefault()
          void choose()
        }}
      >
        <h2 id="versao-titulo">Qual versão de "{test.name}" fica?</h2>
        <p className="hint">{text}</p>
        <fieldset>
          <legend className="sr-only">Versão que fica</legend>
          {card(true, 'A sua edição', 'Ainda não salva', sides[0])}
          {card(false, 'A gravada', 'Mudou enquanto você editava', sides[1])}
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={keepOther} onChange={({ target }) => setKeepOther(target.checked)} />
          Guardar a outra como um teste novo
        </label>
        <div className="row end">
          <button type="button" onClick={() => dialog.current?.close()}>
            Decidir depois
          </button>
          <button className="primary" disabled={working}>
            {mine ? 'Ficar com a minha' : 'Ficar com a gravada'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
