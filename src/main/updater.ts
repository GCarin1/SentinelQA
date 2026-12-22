import { app } from 'electron'
import electronUpdater from 'electron-updater'
import type { UpdateState } from '../shared/types'

const CHECK_EVERY = 4 * 60 * 60 * 1000

export class Updater {
  state: UpdateState = { status: 'nenhuma', version: null, percent: 0, message: null }

  constructor(private emit: (state: UpdateState) => void) {}

  start(): void {
    // Fora do app instalado não existe o que atualizar.
    if (!app.isPackaged) return
    const { autoUpdater } = electronUpdater
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    // Quem instalou a versão estável só recebe versões estáveis.
    autoUpdater.allowPrerelease = app.getVersion().includes('-')
    autoUpdater.on('update-available', ({ version }) => {
      if (this.state.status === 'nenhuma') this.set({ status: 'disponivel', version })
    })
    autoUpdater.on('download-progress', ({ percent }) => this.set({ status: 'baixando', percent: Math.round(percent) }))
    const check = () => {
      // Sem internet, a próxima verificação tenta de novo.
      if (this.state.status === 'nenhuma') autoUpdater.checkForUpdates().catch(() => {})
    }
    check()
    setInterval(check, CHECK_EVERY)
  }

  /** Baixa, instala em silêncio e reabre o aplicativo. */
  async install(): Promise<void> {
    if (this.state.status !== 'disponivel' && this.state.status !== 'erro') return
    const { autoUpdater } = electronUpdater
    this.set({ status: 'baixando', percent: 0, message: null })
    try {
      await autoUpdater.downloadUpdate()
      this.set({ status: 'instalando' })
      autoUpdater.quitAndInstall(true, true)
    } catch (error) {
      this.set({ status: 'erro', message: `A atualização falhou: ${(error as Error).message.slice(0, 200)}` })
    }
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    this.emit(this.state)
  }
}
