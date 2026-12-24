import type { App } from 'electron'
import type { AutostartState } from '../shared/types'

/** Diz ao aplicativo aberto pelo sistema para começar minimizado. */
export const QUIET = '--minimizado'

type Login = Pick<App, 'getLoginItemSettings' | 'setLoginItemSettings' | 'isPackaged'>

/** O sistema é quem sabe: a pessoa ou a empresa pode ter mudado por lá. */
export function readAutostart(app: Login, platform: NodeJS.Platform): AutostartState {
  if (platform !== 'win32' && platform !== 'darwin') return { on: false, reason: 'O início automático só existe no Windows e no Mac.' }
  if (!app.isPackaged) return { on: false, reason: 'O início automático só funciona no aplicativo instalado.' }
  if (platform === 'darwin') return { on: app.getLoginItemSettings().openAtLogin, reason: null }
  const { openAtLogin, executableWillLaunchAtLogin } = app.getLoginItemSettings({ args: [QUIET] })
  // Desligado no Gerenciador de Tarefas, o registro continua lá e nada abre.
  return { on: openAtLogin && executableWillLaunchAtLogin, reason: null }
}

export function setAutostart(app: Login, platform: NodeJS.Platform, on: boolean): AutostartState {
  const { reason } = readAutostart(app, platform)
  if (reason) throw new Error(reason)
  app.setLoginItemSettings({ openAtLogin: on, ...(platform === 'win32' && { enabled: on, args: [QUIET] }) })
  const state = readAutostart(app, platform)
  if (state.on !== on) throw new Error('O sistema não deixou mudar o início automático.')
  return state
}

export const startsQuiet = (app: Login, platform: NodeJS.Platform, args: string[]): boolean =>
  args.includes(QUIET) || (platform === 'darwin' && app.getLoginItemSettings().wasOpenedAtLogin)
