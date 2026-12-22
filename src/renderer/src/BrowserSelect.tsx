import { useEffect, useState } from 'react'
import type { BrowserId, BrowserInfo } from '../../shared/browsers'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'

interface Props {
  label: string
  value: BrowserId
  onChange: (id: BrowserId) => void
  notify: (notice: Notice | null) => void
}

export function BrowserSelect({ label, value, onChange, notify }: Props) {
  const [browsers, setBrowsers] = useState<BrowserInfo[]>([])
  const [downloading, setDownloading] = useState(false)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })

  useEffect(() => void sentinel.browsers().then(setBrowsers).catch(fail), [])

  const current = browsers.find(({ id }) => id === value)
  return (
    <>
      <label>
        {label}
        <select value={value} onChange={({ target }) => onChange(target.value as BrowserId)}>
          {browsers.map((browser) => (
            <option key={browser.id} value={browser.id} disabled={!browser.available && !browser.downloadable}>
              {browser.label}
              {!browser.available && (browser.downloadable ? ', precisa baixar' : ', não instalado')}
            </option>
          ))}
        </select>
      </label>
      {current && !current.available && current.downloadable && (
        <button
          type="button"
          disabled={downloading}
          onClick={() => {
            setDownloading(true)
            sentinel
              .downloadBrowser(value)
              .then(setBrowsers)
              .catch(fail)
              .finally(() => setDownloading(false))
          }}
        >
          {downloading ? 'Baixando' : `Baixar ${current.label}`}
        </button>
      )}
    </>
  )
}
