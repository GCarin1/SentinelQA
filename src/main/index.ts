import { readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { needsKey, type ConnectorId, type KeyId } from '../shared/connectors'
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, safeStorage, screen, session, shell } from 'electron'
import { SEVERITIES, type Api, type BugText, type Draft, type Events } from '../shared/types'
import { createApiConnectors } from './agents/api'
import { connectors as cliConnectors, type Connector } from './agents/connectors'
import { organize } from './agents/organize'
import { Automation } from './automation'
import { SiteBrowser } from './browsers/embedded'
import { downloadBrowser, listBrowsers } from './browsers/external'
import { exportBug, exportTest } from './exporter'
import { IdeRegistry, launchFor } from './ide/register'
import { IdeServer } from './ide/server'
import { createIdeSession } from './ide/tools'
import { Store } from './store'
import { Updater } from './updater'
import { Vault } from './vault'

function checkText(text: BugText): BugText {
  const title = String(text.title).trim()
  if (!title) throw new Error('Dê um título ao bug.')
  if (!SEVERITIES.includes(text.severity)) throw new Error('Severidade inválida.')
  return { title, description: String(text.description).trim(), severity: text.severity }
}

const originOf = (url: string) => (URL.canParse(url) ? new URL(url).origin : url)

async function createWindow(): Promise<void> {
  const store = new Store(app.getPath('userData'))
  const drafts = new Map<string, Draft>()
  const vault = new Vault(join(app.getPath('userData'), 'chaves.json'), safeStorage)
  const connectors: Record<ConnectorId, Connector> = {
    ...cliConnectors,
    ...createApiConnectors({
      key: (id) => vault.get(id),
      endpoint: (id) => store.settings().endpoints[id],
      // A rede do Chromium respeita o proxy configurado no Windows.
      fetch: (url, init) => net.fetch(url, { ...init, credentials: 'omit' }),
    }),
  }
  const savedKeys = () => (Object.keys(connectors) as ConnectorId[]).filter(needsKey).filter((id) => vault.has(id))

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
  const selected = () => {
    const { connector, models } = store.settings()
    return { connector: connectors[connector], model: models[connector] }
  }
  const automation = new Automation(browser, store, emit, selected)
  const updater = new Updater((state) => emit('update', state))

  const handshakeFile = join(app.getPath('userData'), 'ponte.json')
  const registry = new IdeRegistry(launchFor(join(__dirname, 'mcp.js'), handshakeFile))
  const emitTasks = () => emit('ideTasks', store.ideTasks())
  const ide = new IdeServer(
    handshakeFile,
    () =>
      createIdeSession(store, automation, {
        tasksChanged: emitTasks,
        bugChanged: (id) => emit('bugChanged', id),
        windowPosition: () => windowPosition(null),
      }),
    (clients) => {
      ideOnline = clients
      emit('ideOnline', clients)
    },
  )
  let ideOnline: string[] = []

  const draftById = (id: string): Draft => {
    const draft = drafts.get(id)
    if (!draft) throw new Error('Este rascunho não existe mais. Capture de novo.')
    return draft
  }
  const ask = async (note: string, evidence: Draft['evidence']): Promise<BugText> => {
    const { connector, model } = selected()
    const started = Date.now()
    const record = (message: string | null, costUsd: number | null) =>
      store.addRun({
        kind: 'texto',
        title: note.split('\n')[0]?.slice(0, 200) || 'Texto de bug',
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: message === null,
        message,
        connector: connector.name,
        model: model || null,
        costUsd,
        browser: null,
        actions: [],
      })
    try {
      const { text, costUsd } = await organize(connector, model, note, evidence, store.settings().mask)
      record(null, costUsd)
      return text
    } catch (error) {
      record((error as Error).message, null)
      throw error
    }
  }
  let windowCount = 0
  /** Sem monitor escolhido, reparte as janelas entre os monitores e desloca as que caem no mesmo. */
  const windowPosition = (displayId: number | null) => {
    const displays = screen.getAllDisplays()
    const count = windowCount++
    const { workArea } = displays.find(({ id }) => id === displayId) ?? displays[count % displays.length]!
    const shift = 40 * (Math.floor(count / (displayId === null ? displays.length : 1)) % 6)
    return { x: workArea.x + shift, y: workArea.y + shift }
  }
  const pickFolder = async (): Promise<string | null> => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: 'Escolha a pasta da exportação',
      buttonLabel: 'Exportar aqui',
      properties: ['openDirectory', 'createDirectory'],
    })
    return canceled ? null : (filePaths[0] ?? null)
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
      const folder = await pickFolder()
      if (!folder) return null
      const file = exportBug(store, id, folder, store.settings().mask)
      shell.showItemInFolder(file)
      return file
    },
    askDraft: (draftId, note) => ask(note, draftById(draftId).evidence),
    askBug: (id, note) => ask(note, store.bug(id).evidence),
    browsers: async () => listBrowsers(),
    async downloadBrowser(id) {
      if (id !== 'firefox' && id !== 'webkit') throw new Error('Instale este navegador pelo site do fabricante.')
      await downloadBrowser(id)
      return listBrowsers()
    },
    displays: async () =>
      screen.getAllDisplays().map(({ id, size }, index) => ({ id, label: `Monitor ${index + 1} (${size.width} x ${size.height})` })),
    async startAgent(options) {
      const goal = options.goal.trim()
      if (!goal) throw new Error('Escreva o que o agente deve fazer.')
      return automation.startAgent({ ...options, goal }, windowPosition(options.displayId))
    },
    async instructAgent(id, text) {
      if (text.trim()) automation.instruct(id, text.trim())
    },
    stopAgent: async (id) => automation.stopAgent(id),
    removeAgent: async (id) => automation.remove(id),
    listTests: async () => store.tests(),
    runTest: (id) => automation.runTest(id),
    stopTest: async (id) => automation.stopTest(id),
    async renameTest(id, feature, name) {
      if (!feature.trim() || !name.trim()) throw new Error('Preencha a funcionalidade e o cenário.')
      return store.updateTest(id, { feature: feature.trim(), name: name.trim() })
    },
    async setTestSecret(id, index, value) {
      const { steps } = store.test(id)
      const step = steps[index]
      if (step?.action !== 'preencher' || !step.secret) throw new Error('Este passo não usa senha.')
      return store.updateTest(id, { steps: steps.with(index, { ...step, value }) })
    },
    deleteTest: async (id) => store.deleteTest(id),
    proposeRepair: (id) => automation.proposeRepair(id),
    applyRepair: async (id, repair) => automation.applyRepair(id, repair),
    async exportTest(id) {
      const folder = await pickFolder()
      if (!folder) return null
      const file = exportTest(store, id, folder)
      shell.showItemInFolder(file)
      return file
    },
    listKnowledge: async () => store.knowledge(),
    async saveKnowledge({ id, title, content }) {
      if (!title.trim() || !content.trim()) throw new Error('Preencha o título e o conteúdo.')
      store.saveKnowledge({ id, title: title.trim(), content })
      return store.knowledge()
    },
    async importKnowledge() {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'Escolha as especificações',
        filters: [{ name: 'Texto', extensions: ['md', 'txt', 'feature', 'json', 'yaml', 'yml', 'csv'] }],
        properties: ['openFile', 'multiSelections'],
      })
      for (const file of canceled ? [] : filePaths) {
        if (statSync(file).size > 2 * 1024 * 1024) throw new Error(`${basename(file)} passa de 2 MB. Divida o arquivo.`)
        store.saveKnowledge({ id: null, title: basename(file), content: readFileSync(file, 'utf8') })
      }
      return store.knowledge()
    },
    async deleteKnowledge(id) {
      store.deleteKnowledge(id)
      return store.knowledge()
    },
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
    savedKeys: async () => savedKeys(),
    async setKey(id: KeyId, key) {
      if (!needsKey(id)) throw new Error('Esta conexão não usa chave.')
      vault.set(id, key)
      return savedKeys()
    },
    ideClients: () => registry.status(),
    async connectIde(id) {
      await registry.connect(id)
      return registry.status()
    },
    async disconnectIde(id) {
      await registry.disconnect(id)
      return registry.status()
    },
    ideConfig: async () => registry.manual,
    async addIdeTask(request, bugId) {
      if (!request.trim()) throw new Error('Escreva o que a IDE deve fazer.')
      if (bugId !== null) store.bug(bugId)
      store.addIdeTask(request.trim(), bugId)
      emitTasks()
    },
    async removeIdeTask(id) {
      if (store.ideTasks().some((task) => task.id === id && task.state === 'andamento')) {
        throw new Error('A IDE está com esta tarefa. Espere terminar ou feche a conversa nela.')
      }
      store.deleteIdeTask(id)
      emitTasks()
    },
    copyText: async (text) => clipboard.writeText(text),
    getSettings: async () => store.settings(),
    async setSettings(patch) {
      const before = store.settings().endpoints.openai
      const saved = store.saveSettings(patch)
      // Uma chave pertence ao servidor para o qual foi criada: não segue para outro endereço.
      if (originOf(saved.endpoints.openai) !== originOf(before)) vault.set('openai', '')
      return saved
    },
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
    emit('agents', automation.agents)
    emitTasks()
    emit('ideOnline', ideOnline)
  })
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    ide.stop()
    automation.stopAll()
    browser.view.webContents?.close()
    store.close()
    app.quit()
  })

  await browser.start()
  await ide.start()
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) await window.loadURL(devUrl)
  else await window.loadFile(join(__dirname, '../renderer/index.html'))
  updater.start()
}

// Sem isto o Windows pausa a página quando outra janela cobre o SentinelQA, e os testes param.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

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
