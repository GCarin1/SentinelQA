import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { Menu } from 'electron'

/** No Mac, os atalhos de copiar, colar e encerrar só existem se estiverem no menu. */
export function macMenu(): Menu {
  return Menu.buildFromTemplate([
    {
      role: 'appMenu',
      submenu: [
        { role: 'about', label: 'Sobre o SentinelQA' },
        { type: 'separator' },
        { role: 'hide', label: 'Ocultar o SentinelQA' },
        { role: 'hideOthers', label: 'Ocultar outros' },
        { role: 'unhide', label: 'Mostrar tudo' },
        { type: 'separator' },
        { role: 'quit', label: 'Encerrar o SentinelQA' },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        { role: 'undo', label: 'Desfazer' },
        { role: 'redo', label: 'Refazer' },
        { type: 'separator' },
        { role: 'cut', label: 'Recortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Colar' },
        { role: 'selectAll', label: 'Selecionar tudo' },
      ],
    },
    {
      label: 'Janela',
      role: 'windowMenu',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        { role: 'zoom', label: 'Zoom' },
        { role: 'togglefullscreen', label: 'Tela cheia' },
      ],
    },
  ])
}

/** Junta pastas ao PATH, sem repetir e sem mudar a ordem do que já estava. */
export const joinPath = (current: string, extra: string[]): string => [...new Set([...current.split(delimiter), ...extra].filter(Boolean))].join(delimiter)

const MARK = '__SENTINELQA__'

/** Um aplicativo aberto pelo Finder não recebe o PATH do Terminal, e sem ele não acha o Claude Code, o Cursor nem o Node. */
export function completePath(shell = process.env['SHELL'] ?? '/bin/zsh'): Promise<void> {
  const add = (dirs: string[]) => void (process.env['PATH'] = joinPath(process.env['PATH'] ?? '', dirs))
  add(['/opt/homebrew/bin', '/usr/local/bin', join(homedir(), '.local', 'bin'), join(homedir(), '.claude', 'local')])
  // O nvm e parecidos só entram no PATH pelo arquivo do shell. As marcas separam o que esse arquivo escrever.
  return new Promise((resolve) => {
    const child = execFile(shell, ['-ilc', `printf '${MARK}%s${MARK}' "$PATH"`], { timeout: 5_000, killSignal: 'SIGKILL' }, (_error, stdout) => {
      add((stdout.split(MARK)[1] ?? '').split(delimiter))
      resolve()
    })
    child.stdin?.end()
  })
}
