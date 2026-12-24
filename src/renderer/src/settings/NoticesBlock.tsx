import { useEffect, useRef, useState } from 'react'
import type { NoticeSettings } from '../../../shared/preferences'
import { isMac, messageOf, sentinel } from '../bridge'
import { SelectSetting, type BlockProps, type SearchItem } from './common'

/** Avisos do computador. */
export const noticesItems: SearchItem[] = [
  { id: 'aviso-grupo', label: 'Quando um grupo de testes terminar', words: 'aviso notificação falha' },
  { id: 'aviso-agente', label: 'Quando o agente parar', words: 'aviso notificação esperar terminar responder' },
  { id: 'aviso-gasto', label: 'Quando o gasto chegar a 80% do limite', words: 'aviso notificação custo' },
  { id: 'aviso-som', label: 'Tocar um som', words: 'aviso notificação barulho silêncio mudo' },
]

const BATCH: { value: NoticeSettings['batch']; label: string }[] = [
  { value: 'sempre', label: 'Sempre' },
  { value: 'falha', label: 'Só se algum falhar ou não rodar' },
  { value: 'nunca', label: 'Nunca' },
]

export function NoticesBlock({ settings: { notices, spendLimits }, save, notify, open }: BlockProps) {
  const [supported, setSupported] = useState(true)
  const [sent, setSent] = useState(false)
  useEffect(() => void sentinel.noticeSupport().then(setSupported, () => {}), [])
  // Duas mudanças seguidas: a segunda não pode partir do que valia antes da primeira ser salva.
  const latest = useRef(notices)
  latest.current = notices
  const change = (patch: Partial<NoticeSettings>) => {
    latest.current = { ...latest.current, ...patch }
    void save({ notices: latest.current })
  }
  const limited = spendLimits.month !== null
  const some = notices.batch !== 'nunca' || notices.waiting || (notices.spend && limited)
  const check = (id: string, key: 'waiting' | 'spend' | 'sound', label: string, usable = true) => (
    <label className="check">
      <input id={id} type="checkbox" checked={notices[key]} disabled={!supported || !usable} onChange={({ target }) => change({ [key]: target.checked })} />
      {label}
    </label>
  )
  return (
    <>
      <h3>Avisos do computador</h3>
      <p className="hint">{supported ? 'Aparecem quando o SentinelQA não está à frente.' : 'Este sistema não mostra avisos.'}</p>
      <SelectSetting
        id="aviso-grupo"
        label="Quando um grupo de testes terminar"
        value={notices.batch}
        options={BATCH}
        disabled={!supported}
        change={(batch) => change({ batch })}
      />
      {check('aviso-agente', 'waiting', 'Quando o agente parar: esperar você ou terminar')}
      <div className="option">
        {check('aviso-gasto', 'spend', 'Quando o gasto chegar a 80% do limite', limited)}
        {!limited && (
          <p className="hint">
            Defina um limite em{' '}
            <button className="link" onClick={() => open('modelos')}>
              Modelos e gastos
            </button>
            .
          </p>
        )}
      </div>
      {check('aviso-som', 'sound', 'Tocar um som', some)}
      <button
        disabled={!supported}
        onClick={() => void sentinel.testNotice().then(() => setSent(true), (error) => notify({ kind: 'erro', text: messageOf(error) }))}
      >
        Testar aviso
      </button>
      <p className="hint" role="status">
        {sent &&
          `Aviso enviado. Se ele não apareceu, libere o SentinelQA ${isMac ? 'em Ajustes do Sistema, Notificações.' : 'nas notificações do Windows.'}`}
      </p>
    </>
  )
}
