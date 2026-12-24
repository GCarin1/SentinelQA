import type { Environment } from '../../../shared/environments'
import { MAX_RETRIES, PAGE_WAITS, STEP_WAITS } from '../../../shared/preferences'
import { SelectSetting, type BlockProps, type SearchItem } from './common'

/** Espera e repetição. */
export const runItems: SearchItem[] = [
  { id: 'espera-passo', label: 'Espera em cada passo', words: 'tempo de espera timeout prazo limite segundos lento demora elemento' },
  { id: 'espera-pagina', label: 'Espera para abrir uma página', words: 'tempo de espera timeout prazo limite segundos lento demora carregar abrir site' },
  { id: 'repetir-falha', label: 'Repetir um teste que falhou', words: 'repetição retry tentativa tentar de novo instável flaky falha' },
]

const inSeconds = (values: readonly number[]) => values.map((value) => ({ value, label: `${value} s` }))
const RETRIES = Array.from({ length: MAX_RETRIES + 1 }, (_, value) => ({ value, label: value === 0 ? 'Não repetir' : value === 1 ? '1 vez' : `${value} vezes` }))

/** O que o ambiente troca, ou vazio quando ele segue o geral. */
function ownWaits({ name, stepWait, pageWait }: Environment): string {
  const parts = [stepWait !== undefined && `${stepWait} s por passo`, pageWait !== undefined && `${pageWait} s para abrir uma página`].filter(Boolean)
  return parts.length ? `${name} usa ${parts.join(' e ')}.` : ''
}

export function RunBlock({ settings, save }: BlockProps) {
  const own = settings.environments.map(ownWaits).filter(Boolean)
  return (
    <>
      <h3>Espera</h3>
      <SelectSetting id="espera-passo" label="Espera em cada passo" value={settings.stepWait} options={inSeconds(STEP_WAITS)} change={(stepWait) => void save({ stepWait })} />
      <SelectSetting id="espera-pagina" label="Espera para abrir uma página" value={settings.pageWait} options={inSeconds(PAGE_WAITS)} change={(pageWait) => void save({ pageWait })} />
      <p className="hint">
        O teste segue assim que o elemento aparece. Uma espera maior só atrasa os testes que falham. O agente continua com 6 s.
      </p>
      {settings.environments.length === 0 ? (
        <p className="hint">Nenhum ambiente cadastrado. O sistema é lento só em um endereço? Crie um ambiente e mude a espera nele.</p>
      ) : own.length === 0 ? (
        <p className="hint">Os ambientes usam estes tempos.</p>
      ) : (
        own.map((text) => (
          <p key={text} className="hint">
            {text}
          </p>
        ))
      )}
      <h3>Repetição</h3>
      <SelectSetting
        id="repetir-falha"
        label="Repetir um teste que falhou"
        value={settings.retries}
        options={RETRIES}
        change={(retries) => void save({ retries })}
        hint="Se passar em uma repetição, o teste conta como aprovado e fica marcado como Instável. Um teste que grava dados, como um pedido, grava de novo a cada repetição."
      />
    </>
  )
}
