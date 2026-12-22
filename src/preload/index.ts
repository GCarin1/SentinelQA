import { contextBridge, ipcRenderer } from 'electron'
import type { Api, Bridge } from '../shared/types'

// A lista fecha a ponte: a interface só alcança estes canais.
const METHODS = [
  'navigate', 'goBack', 'goForward', 'reload', 'setBounds', 'setViewport', 'setInspecting', 'clearLogs',
  'requestDetail', 'reportRequest', 'discardDraft', 'saveBug', 'listBugs', 'updateBug', 'deleteBug', 'bugImage',
  'exportMarkdown', 'askDraft', 'askBug', 'connectors', 'getSettings', 'setSettings', 'version', 'update',
] as const satisfies (keyof Api)[]

const bridge = Object.fromEntries(
  METHODS.map((name) => [name, (...args: unknown[]) => ipcRenderer.invoke(name, ...args)]),
)

const on: Bridge['on'] = (event, listener) => {
  const handler = (_event: unknown, payload: Parameters<typeof listener>[0]) => listener(payload)
  ipcRenderer.on(`event:${event}`, handler)
  return () => void ipcRenderer.off(`event:${event}`, handler)
}

contextBridge.exposeInMainWorld('sentinel', { ...bridge, on })
