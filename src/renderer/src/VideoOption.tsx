import { useEffect, useState } from 'react'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'

interface Props {
  checked: boolean
  onChange: (on: boolean) => Promise<void>
  notify: (notice: Notice | null) => void
}

/** Liga a gravação e, na primeira vez, baixa o gravador. */
export function VideoOption({ checked, onChange, notify }: Props) {
  const [ready, setReady] = useState(true)
  const [downloading, setDownloading] = useState(false)
  useEffect(() => void sentinel.hasVideoRecorder().then(setReady, () => {}), [])

  const turnOn = async () => {
    setDownloading(!ready)
    try {
      if (!ready) await sentinel.downloadVideoRecorder()
      setReady(true)
      await onChange(true)
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
    } finally {
      setDownloading(false)
    }
  }
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          // Um perfil importado pode vir com a opção ligada e sem o gravador neste computador.
          checked={checked && ready}
          disabled={downloading}
          onChange={({ target }) => void (target.checked ? turnOn() : onChange(false))}
        />
        Guardar o vídeo das falhas
      </label>
      {!ready && <p className="hint">{downloading ? 'Baixando o gravador de vídeo' : 'Ao marcar, o SentinelQA baixa o gravador de vídeo (cerca de 2 MB).'}</p>}
    </>
  )
}
