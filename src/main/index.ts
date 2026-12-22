import { join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron'
import { SEVERITIES, type Api, type BugText, type Draft, type Events } from '../shared/types'
import { connectors } from './agents/connectors'
import { organize } from './agents/organize'
import { SiteBrowser } from './browser'
import { exportBug } from './exporter'
import { Store } from './store'
import { Updater } from './updater'

function checkText(text: BugText): BugText {
  const title = String(text.title).trim()
  if (!title) throw new Error('Dê um título ao bug.')
  if (!SEVERITIES.includes(text.severity)) throw new Error('Severidade inválida.')
  return { title, description: String(text.description).trim(), severity: text.severity }
}

async function createWindow(): Promise<void> {
  const store = new Store(app.getPath('userData'))
  const drafts = new Map<string, Draft>()

  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'SentinelQA',
    backgroundColor: '#1b1c1e',
    webPreferences: { preload: join(__dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  const emit = <K extends keyof Events>(event: K, payload: Events[K]): void => {
    if (event === 'draft') drafts.set((payload as Draft).id, payload as Draft)
    if (!window.isDestroyed()) window.webContents.send(`event:${event}`, payload)
  }

  const browser = new SiteBrowser(window, emit, store.settings().viewport)
  const updater = new Updater((state) => emit('update', state))

  const draftById = (id: string): Draft => {
    const draft = drafts.get(id)
    if (!draft) throw new Error('Este rascunho não existe mais. Capture de novo.')
    return draft
  }
  const ask = (note: string, evidence: Draft['evidence']): Promise<BugText> => {
    const { connector, models, mask } = store.settings()
    return organize(connectors[connector], models[connector], note, evidence, mask)
  }

  const api: Api = {
    async navigate(url) {
      store.saveSettings({ lastUrl: await browser.navigate(url) })
    },
    goBack: async () => browser.goBack(),
    goForward: async () => browser.goForward(),
    reload: async () => browser.reload(),
    setBounds: async (rect) => browser.setBounds(rect),
    async setViewport(viewport) {
      browser.setViewport(viewport)
      store.saveSettings({ viewport })
    },
    setInspecting: (on) => browser.setInspecting(on),
    clearLogs: async () => browser.clearLogs(),
    requestDetail: async (id) => browser.detail(id),
    async reportRequest(id) {
      const draft = await browser.draftFromRequest(id)
      drafts.set(draft.id, draft)
      return draft
    },
    discardDraft: async (id) => void drafts.delete(id),
    async saveBug(draftId, text) {
      const bug = store.addBug(draftById(draftId), checkText(text))
      drafts.delete(draftId)
      return bug
    },
    listBugs: async () => store.bugs(),
    updateBug: async (id, text) => store.updateBug(id, checkText(text)),
    deleteBug: async (id) => store.deleteBug(id),
    bugImage: async (id, name) => `data:image/png;base64,${store.image(id, name).toString('base64')}`,
    async exportMarkdown(id) {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'Escolha a pasta da exportação',
        buttonLabel: 'Exportar aqui',
        properties: ['openDirectory', 'createDirectory'],
      })
      if (canceled || !filePaths[0]) return null
      const file = exportBug(store, id, filePaths[0], store.settings().mask)
      shell.showItemInFolder(file)
      return file
    },
    askDraft: (draftId, note) => ask(note, draftById(draftId).evidence),
    askBug: (id, note) => ask(note, store.bug(id).evidence),
    connectors: () =>
      Promise.all(
        Object.values(connectors).map((connector) =>
          connector.status().catch((error: Error) => ({
            id: connector.id,
            name: connector.name,
            state: 'incompativel' as const,
            detail: `Não foi possível verificar: ${error.message}`,
            models: [],
          })),
        ),
      ),
    getSettings: async () => store.settings(),
    setSettings: async (patch) => store.saveSettings(patch),
    version: async () => app.getVersion(),
    update: () => updater.install(),
  }
  for (const [name, handler] of Object.entries(api)) {
    ipcMain.handle(name, (event, ...args) => {
      // Só a interface do SentinelQA fala com o processo principal, nunca o site testado.
      if (event.sender !== window.webContents) throw new Error('Origem não autorizada.')
      return (handler as (...values: unknown[]) => unknown)(...args)
    })
  }

  window.webContents.on('did-finish-load', () => {
    browser.emitPage()
    emit('update', updater.state)
  })
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    browser.view.webContents?.close()
    store.close()
    app.quit()
  })

  await browser.start()
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) await window.loadURL(devUrl)
  else await window.loadFile(join(__dirname, '../renderer/index.html'))
  updater.start()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app
    .whenReady()
    .then(() => {
      if (app.isPackaged) Menu.setApplicationMenu(null)
      session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
      return createWindow()
    })
    .catch((error: Error) => {
      dialog.showErrorBox('O SentinelQA não conseguiu iniciar', error.message)
      app.exit(1)
    })
}
