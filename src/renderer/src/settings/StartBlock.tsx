import { useEffect, useState } from 'react'
import type { AutostartState, Settings } from '../../../shared/types'
import { messageOf, sentinel } from '../bridge'
import { SelectSetting, type BlockProps, type SearchItem } from './common'

/** O que acontece ao abrir o aplicativo. */
export const startItems: SearchItem[] = [
  { id: 'pagina-inicial', label: 'Página inicial', words: 'abrir primeira tela começar última' },
  { id: 'reabrir-projeto', label: 'Reabrir o último projeto', words: 'abrir pasta' },
  { id: 'iniciar-com-o-computador', label: 'Iniciar com o computador', words: 'automático ligar windows mac boot login segundo plano' },
]

const PAGES: { value: Settings['startPage']; label: string }[] = [
  { value: 'navegador', label: 'Navegador' },
  { value: 'aplicativo', label: 'Aplicativo' },
  { value: 'agente', label: 'Agente' },
  { value: 'testes', label: 'Testes' },
  { value: 'bugs', label: 'Bugs' },
  { value: 'observabilidade', label: 'Observabilidade' },
  { value: 'cobertura', label: 'Cobertura' },
  { value: 'conhecimento', label: 'Conhecimento' },
  { value: 'ultima', label: 'A última que eu usei' },
]

export function StartBlock({ settings, save, notify }: BlockProps) {
  const [auto, setAuto] = useState<AutostartState | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const read = () => sentinel.autostart().then(setAuto)
  useEffect(() => void read().catch(fail), [])
  return (
    <>
      <h3>Ao abrir o SentinelQA</h3>
      <SelectSetting id="pagina-inicial" label="Página inicial" value={settings.startPage} options={PAGES} change={(startPage) => void save({ startPage })} />
      <div className="option">
        <label className="check">
          <input
            id="reabrir-projeto"
            type="checkbox"
            checked={settings.reopenProject}
            aria-describedby="reabrir-projeto-ajuda"
            onChange={({ target }) => void save({ reopenProject: target.checked })}
          />
          Reabrir o último projeto
        </label>
        <p className="hint" id="reabrir-projeto-ajuda">
          Desmarcado, abre com os testes deste computador.
        </p>
      </div>
      <div className="option">
        <label className="check">
          <input
            id="iniciar-com-o-computador"
            type="checkbox"
            checked={auto?.on ?? false}
            disabled={!auto || auto.reason !== null}
            aria-describedby="iniciar-ajuda"
            onChange={({ target }) =>
              void sentinel.setAutostart(target.checked).then(setAuto, (error) => {
                fail(error)
                // O sistema pode ter recusado: a marcação volta ao que vale de verdade.
                void read().catch(() => {})
              })
            }
          />
          Iniciar com o computador
        </label>
        <p className="hint" id="iniciar-ajuda">
          {auto?.reason ?? 'Abre minimizado. A execução agendada só roda com o SentinelQA aberto.'}
        </p>
      </div>
    </>
  )
}
