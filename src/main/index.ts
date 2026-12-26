import { bugOfStep, plainUrl, workToMarkdown } from '../shared/manual'
import type { Seen } from './manual'
import { CAUSES } from '../shared/failure'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { getCACertificates } from 'node:tls'
import { issueText } from '../shared/accessibility'
import { markedBox, placeOf } from '../shared/bug-list'
import { SECRET_IDS, type ConnectorId, type SecretId } from '../shared/connectors'
import { periodStart } from '../shared/metrics'
import { BUG_SEVERITY, problemBugText } from '../shared/problems'
import { toProblems } from '../shared/security'
import type { FieldCheck } from '../shared/response'
import { runOfFirstFailure, type LeafStep } from '../shared/steps'
import { tagBugText } from '../shared/analytics'
import { checkLeaf } from '../shared/editing'
import { hasSecretPath, safeUrl } from '../shared/security-rules'
import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, Menu, net, nativeImage, nativeTheme, safeStorage, screen, session, shell, Notification } from 'electron'
import { charsFor, checkLimits, estimateTokens, limitFor } from '../shared/budget'
import { usualAi } from '../shared/task-models'
import { ValueChanger } from './value-change'
import { checkPrices, checkSpendLimits } from '../shared/spending'
import { type AiChoice, BUG_STATUSES, SEVERITIES, type Api, type BugItem, type BugText, type CollectedBug, type Draft, type Events, type NetworkDetail, type Run, type Settings } from '../shared/types'
import type { AndroidFrame } from '../shared/android'
import { Android } from './android'
import { Authority } from './android/network'
import { AppCapture } from './android/capture'
import { proxyOf } from './android/proxy'
import { helperFiles, lacksFiles, REINSTALL } from './installed'
import { createApiConnectors } from './agents/api'
import { selectAi } from './agents/task-ai'
import { connectors as cliConnectors, spent, spentOn, type Answer, type Connector } from './agents/connectors'
import { titleValues } from '../shared/bug-place'
import { ownerOf } from '../shared/bug-merge'
import { checkReport, titleStart, withStart } from '../shared/bug-template'
import { organize, type ReportModel } from './agents/organize'
import { Automation, pageOnly } from './automation'
import { SiteBrowser } from './browsers/embedded'
import { downloadBrowser, hasVideoRecorder, listBrowsers } from './browsers/external'
import { inspectAddress, isOpenBrowser, OPEN_BASE } from '../shared/browsers'
import { OpenBrowsers } from './browsers/open'
import { OpenCapture } from './browsers/open-capture'
import { ProfileFolders } from './browsers/profiles'
import { thumbnail } from './browsers/image'
import { readable } from './disk-errors'
import { AUTOMATION_TARGETS } from '../shared/automation'
import { exportAutomation, exportBug, exportManual, exportTest, exportToVault, insideVault } from './exporter'
import { secureBase, siteOrigin } from './http'
import { checkIdeModel, idePrompt, modelLabel, NO_IDE_MODEL, type IdeModel } from '../shared/ide-model'
import { writeIdeAgent } from './ide/agent-file'
import { IdeRegistry, launchFor } from './ide/register'
import { IdeServer } from './ide/server'
import { createIdeConnector, openIde } from './ide/connector'
import { IdeDesk } from './ide/desk'
import { createIdeSession } from './ide/tools'
import { docxToText } from './docx'
import { pdfToText } from './pdf'
import { contractOf, contractTests, type Contract } from '../shared/contract'
import { summarizeOpenApi } from '../shared/openapi'
import { MAX_BODY, normalizeUrl } from './browsers/port'
import { checkData, checkEnvironments } from '../shared/environments'
import { openMethods, reuseMethods } from '../shared/methods'
import { proposeScreens, screenName, screenPath } from '../shared/screens'
import { testReport } from '../shared/report'
import { readText } from './text'
import { requestToTest, toCurl, toHar } from '../shared/network'
import { cleanApp } from '../shared/app-bug'
import { maskRequest, maskText } from '../shared/mask'
import { checkSimulation } from '../shared/simulate'
import { SESSION_LABEL } from '../shared/session'
import { inGroup, parseFolder, parseTags } from '../shared/tags'
import { paint, type Mark } from '../shared/marks'
import { markedPng, pngUrl } from './png'
import { elementGoal } from '../shared/knowledge'
import { FAILURE_IMAGE, FIRST_FAILURE_IMAGE, bugFromFailure, bugFromProblem } from '../shared/test-bug'
import { describeBatch } from '../shared/schedule'
import { checkSuites, isSuiteGroup, suiteOf, testsOfSuite } from '../shared/suites'
import { Recorder } from './recorder'
import { Scheduler } from './scheduler'
import { exportProfile, importProfile } from './profile'
import { Store } from './store'
import { dataNames, secretValues } from '../shared/data'
import { checkPreferences, NETWORKS } from '../shared/preferences'
import { zoomFor } from '../shared/text-size'
import { checkThemes, resolveTheme, THEMES } from '../shared/themes'
import { Trackers } from './trackers'
import { Updater } from './updater'
import { completePath, macMenu } from './mac'
import { ProjectSecrets, Vault } from './vault'
import { Projects } from './projects'
import { readAutostart, setAutostart, startsQuiet } from './autostart'
import { ErrorLog } from './diagnostic'
import { Notices } from './notices'
import { Storage } from './storage'
import { diagnosticText } from '../shared/diagnostic'
import type { NoticeTarget, NoticeText } from '../shared/notices'
import { fileSize } from '../shared/storage'
import { isTestVersion } from '../shared/version'
import { installGit } from './git'
import { Versions } from './versions'

/** Intervalo entre as consultas que ninguém pediu ao Jira e ao Businessmap. */
const LINKS_EVERY = 10 * 60_000
const DOCUMENTS = ['md', 'txt', 'docx', 'pdf', 'feature', 'json', 'yaml', 'yml', 'csv']

function checkText(text: BugText): BugText {
  const title = String(text.title).trim()
  if (!title) throw new Error('Dê um título ao bug.')
  if (!SEVERITIES.includes(text.severity)) throw new Error('Severidade inválida.')
  return { title, description: String(text.description).trim(), severity: text.severity }
}

/** A quem cada credencial pertence. Se o dono muda, ela não vale mais e não pode seguir para outro endereço. */
const secretOwners = ({ endpoints, jira, businessmap }: Settings): Record<SecretId, string> => ({
  anthropic: siteOrigin(endpoints.anthropic),
  openai: siteOrigin(endpoints.openai),
  jira: `${siteOrigin(jira.site)} ${jira.email}`,
  businessmap: siteOrigin(businessmap.site),
})

/** Captura do celular no tamanho da janela. Uma tela protegida chega toda preta, e não vira imagem. */
function toFrame(png: Buffer): AndroidFrame {
  const image = nativeImage.createFromBuffer(png)
  const { width, height } = image.getSize()
  if (!width || !height) return { dataUrl: null, width: 0, height: 0 }
  // As barras do sistema aparecem mesmo quando o aplicativo se protege: só o miolo conta.
  const middle = image.crop({ x: 0, y: Math.round(height * 0.15), width, height: Math.round(height * 0.7) }).toBitmap()
  let dark = true
  for (let at = 0; dark && at < middle.length; at += 4) dark = !middle[at] && !middle[at + 1] && !middle[at + 2]
  if (dark) return { dataUrl: null, width, height }
  const small = height > 1400 ? image.resize({ height: 1400, quality: 'good' }) : image
  return { dataUrl: `data:image/jpeg;base64,${small.toJPEG(82).toString('base64')}`, width, height }
}

async function createWindow(): Promise<void> {
  const store = new Store(app.getPath('userData'))
  /** Nomes e valores da pessoa, que não podem ficar no registro de erros. */
  const errors = new ErrorLog(join(app.getPath('userData'), 'erros.log'), {
    code: __filename,
    names() {
      const { environments, data, suites, projects: known, jira, businessmap, themes } = store.settings()
      const lists = [store.tests().flatMap(({ name, feature, folder = '', tags = [], steps }) => [name, feature, folder, ...folder.split('/'), ...tags, ...steps.flatMap(secretValues)]), store.bugs().map(({ title }) => title)]
      const shared = [store.methods(), store.siteScreens(), suites, known, environments, themes].flatMap((list) => list.map(({ name }) => name))
      const values = [...data, ...environments.flatMap((item) => item.data ?? [])].flatMap(({ name, value }) => [name, value])
      return [...lists.flat(), ...shared, ...values, ...store.knowledge().map(({ title }) => title), ...Object.values(jira), ...Object.values(businessmap)].filter((text) => typeof text === 'string')
    },
  })
  // Só observa: o Electron segue com o que faria sem isto.
  process.on('uncaughtExceptionMonitor', (error) => errors.add('principal', error))
  // O Electron só escreve estes no console e segue. Com quem escute, ele deixa de escrever.
  process.on('unhandledRejection', (error) => {
    console.error(error)
    errors.add('principal', error)
  })
  const drafts = new Map<string, Draft>()
  // As imagens de um bug são sempre PNG.
  const failureImages = (image: Buffer | null, first = false): Draft['images'] =>
    image ? [{ name: first ? FIRST_FAILURE_IMAGE : FAILURE_IMAGE, label: first ? 'Tela da primeira falha' : 'Tela no momento da falha', dataUrl: nativeImage.createFromBuffer(image).toDataURL() }] : []
  const vault = new Vault(join(app.getPath('userData'), 'chaves.json'), safeStorage)
  // A rede do Chromium respeita o proxy configurado no Windows.
  const request = (url: string, init?: RequestInit) => net.fetch(url, { ...init, credentials: 'omit' })
  const handshakeFile = join(app.getPath('userData'), 'ponte.json')
  const registry = new IdeRegistry(launchFor(join(__dirname, 'mcp.js'), handshakeFile), {
    quiet: () => store.settings().ideOnly,
    read: () => store.settings().claudeConnected,
    write: (claudeConnected) => void store.saveSettings({ claudeConnected }),
  })
  const ideModel = (client: string): IdeModel => store.settings().ideModels[client] ?? NO_IDE_MODEL
  const desk = new IdeDesk(
    (state) => emit('ide', state),
    (client) => openIde(client, (url) => shell.openExternal(url), store.settings().ideOnly, idePrompt(client, ideModel(client))),
  )
  const connectors: Record<ConnectorId, Connector> = {
    ide: createIdeConnector(desk, () => registry.status(), ideModel),
    ...cliConnectors,
    ...createApiConnectors({
      key: (id) => vault.get(id),
      endpoint: (id) => store.settings().endpoints[id],
      fetch: request,
    }),
  }
  /** Quando o status dos itens de outras ferramentas foi consultado pela última vez. */
  let linksCheckedAt = 0
  const trackers = new Trackers({
    key: (id) => vault.get(id),
    settings: () => store.settings(),
    image: (bugId, name) => store.image(bugId, name),
    fetch: request,
  })
  const sending = new Set<string>()
  /** O endereço criado lá volta para o número do bug: ele não pode mudar no meio do envio. */
  const notSending = (ids: readonly number[]) => {
    const busy = ids.find((id) => [...sending].some((task) => task.endsWith(` ${id}`)))
    if (busy !== undefined) throw new Error(`O bug ${busy} está sendo enviado. Espere terminar.`)
  }
  /** O que a pessoa interrompe aqui para também na IDE, a menos que outro agente ainda dependa dela. */
  const haltIde = (client: string, except = 0) => {
    if (!automation.agents.some(({ id, running, connector, model }) => running && id !== except && connector === 'ide' && model === client)) desk.halt(client)
  }
  const savedKeys = () => SECRET_IDS.filter((id) => vault.has(id))
  const applySettings = (patch: Partial<Settings>): Settings => {
    const before = secretOwners(store.settings())
    const saved = store.saveSettings(patch.themes ? { ...patch, themes: checkThemes(patch.themes) } : patch)
    const after = secretOwners(saved)
    for (const id of SECRET_IDS) if (after[id] !== before[id] && vault.has(id)) vault.set(id, '')
    scheduler.set(saved.schedule)
    if (patch.textSize) fitText()
    // O que falta em cada relato da lista depende do modelo.
    if (patch.bugTemplate) emit('collection', collected())
    return saved
  }

  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'SentinelQA',
    backgroundColor: resolveTheme(store.settings().theme, store.settings().themes, nativeTheme.shouldUseDarkColors).preset.colors.bg,
    webPreferences: { preload: join(__dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  const emit = <K extends keyof Events>(event: K, payload: Events[K]): void => {
    if (event === 'draft') drafts.set((payload as Draft).id, payload as Draft)
    if (event === 'notice' && !(payload as Events['notice']).ok) errors.add('aviso', (payload as Events['notice']).text)
    if (!window.isDestroyed()) window.webContents.send(`event:${event}`, payload)
  }

  store.onUnseen = (count) => emit('unseenBugs', count)
  store.manual.onChange = (work) => emit('manual', work)
  store.collection.onChange = () => emit('collection', collected())
  /** Passo do roteiro de cada relato aberto a partir dele. */
  const draftSteps = new Map<string, number>()
  const browser = new SiteBrowser(window, (event, payload) => {
    emit(event, payload)
    if (event === 'page' && !(payload as Events['page']).loading) lookAround()
  }, store.settings().viewport)
  /** O site é uma camada à parte: precisa saber o zoom para continuar no lugar dele. */
  const fitText = () => {
    const [width, height] = window.getContentSize() as [number, number]
    const zoom = zoomFor(store.settings().textSize, width, height)
    window.webContents.setZoomFactor(zoom)
    browser.setZoom(zoom)
  }
  window.on('resize', fitText)
  window.webContents.on('dom-ready', fitText)
  browser.onHelp = () => {
    window.webContents.focus()
    emit('help', true)
  }
  /** Há um relato aberto na interface. */
  let reporting = false
  browser.onElementMenu = (target) => {
    const act = (work: () => Promise<string | void>) => () =>
      void work().then(
        (text) => text && emit('notice', { ok: true, text }),
        (error: Error) => emit('notice', { ok: false, text: error.message }),
      )
    const { name, info } = target
    const capture = (element: typeof target, purpose: 'relatar' | 'simular') => {
      values.end()
      return browser.captureApis(element, purpose)
    }
    Menu.buildFromTemplate([
      { label: `${info.tag}: ${name.length > 40 ? `${name.slice(0, 40)}…` : name}`.replaceAll('&', '&&'), enabled: false },
      { type: 'separator' },
      { label: 'Relatar bug deste elemento', enabled: !reporting, click: act(async () => emit('draft', await browser.reportElement(target))) },
      { label: 'Ver medidas e estilos', enabled: !reporting, click: act(async () => {
          values.end()
          await browser.measure(target)
        }) },
      { label: 'Verificar acessibilidade', click: act(() => browser.auditElement(target)) },
      { type: 'separator' },
      { label: 'Capturar APIs que ele aciona', enabled: !reporting && !target.framed, click: act(() => capture(target, 'relatar')) },
      { label: 'Mudar este valor pela API', enabled: !reporting && !target.framed, click: act(() => values.start(target)) },
      { label: 'Simular falha na API que ele aciona', enabled: !reporting && !target.framed, click: act(() => capture(target, 'simular')) },
      { type: 'separator' },
      // Os passos de um teste não alcançam o que está dentro de um quadro.
      { label: 'Criar teste a partir dele', enabled: !reporting && !target.framed, click: act(() => browser.testFromElement(target)) },
      { label: 'Testar com o agente', click: () => emit('agentGoal', elementGoal(name, info.selector)) },
      { type: 'separator' },
      {
        label: 'Copiar seletor',
        click: act(async () => {
          await clipboard.writeText(info.selector)
          return 'Seletor copiado.'
        }),
      },
      {
        label: 'Copiar imagem do elemento',
        click: act(async () => {
          const png = new Uint8Array((await browser.elementImage(target)).toPNG())
          await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })])
          return 'Imagem do elemento copiada.'
        }),
      },
    ]).popup({ window })
  }
  const selected = (choice: AiChoice) => selectAi(store.settings(), connectors, choice)
  /** Sem esta referência, o aviso some da memória e o clique não chega. */
  const shownNotices = new Set<Notification>()
  /** Aviso do sistema. O clique traz o aplicativo para a frente, no destino dele. */
  const notifyPerson = (text: NoticeText & { silent: boolean }, target: NoticeTarget | null) => {
    if (!Notification.isSupported()) return
    const notification = new Notification(text)
    shownNotices.add(notification)
    if (shownNotices.size > 20) shownNotices.delete(shownNotices.values().next().value!)
    notification.on('click', () => {
      shownNotices.delete(notification)
      if (window.isDestroyed()) return
      if (window.isMinimized()) window.restore()
      window.show()
      window.focus()
      if (target) emit('openNotice', target)
    })
    notification.show()
  }
  // São vários GB: não podem ir para a pasta que o Windows da empresa copia pela rede.
  const emulatorFolder = join(process.env['LOCALAPPDATA'] ?? app.getPath('userData'), 'SentinelQA-emulador')
  let authorities: string[] | null = null
  const android = new Android({
    folder: join(app.getPath('userData'), 'android'),
    emulatorFolder,
    files: () => helperFiles(__filename),
    request,
    toFrame,
    toPixels(png) {
      const image = nativeImage.createFromBuffer(png)
      return { data: image.toBitmap(), ...image.getSize() }
    },
    toJpeg: (png) => nativeImage.createFromBuffer(png).toJPEG(90),
    clean: (text) => automation.withoutSecrets()(text),
    crop(png, box) {
      const image = nativeImage.createFromBuffer(png)
      const size = image.getSize()
      const [x, y] = [Math.max(0, box.x), Math.max(0, box.y)]
      const [width, height] = [Math.min(size.width, box.x + box.width) - x, Math.min(size.height, box.y + box.height) - y]
      return width > 0 && height > 0 ? image.crop({ x, y, width, height }).toDataURL() : null
    },
    masked: () => store.settings().mask,
    onState: (state) => emit('android', state),
    onFrame: (frame) => emit('androidFrame', frame),
    onNotice: (text) => emit('notice', { ok: false, text }),
    network: {
      authority: new Authority({ get: () => vault.get('aplicativo'), set: (text) => vault.set('aplicativo', text) }),
      hosts: (name) => store.settings().appHosts[name] ?? [],
      // A mesma saída que o Windows usa: proxy da empresa e certificados instalados.
      route: async (url) => proxyOf(await session.defaultSession.resolveProxy(url)),
      trusted: () => (authorities ??= [...new Set([...getCACertificates('default'), ...getCACertificates('system')])]),
      onCalls: (calls) => emit('androidNetwork', calls),
    },
    onTags: (state) => emit('androidTags', state),
  })
  const profiles = new ProfileFolders(join(app.getPath('userData'), 'navegadores'), (state) => emit('browserProfiles', state))
  const openBrowsers = new OpenBrowsers((state) => emit('openBrowsers', state))
  const automation = new Automation(browser, store, emit, selected, (slot) => windowPosition(null, slot), profiles, openBrowsers, android)
  const notices = new Notices(
    {
      settings: () => store.settings().notices,
      away: () => !window.isDestroyed() && (!window.isFocused() || window.isMinimized()),
      show: notifyPerson,
      project: () => store.project && { id: store.project.content.id, name: store.project.content.name },
    },
    automation.spending.month(),
  )
  automation.onWaiting = (agent) => notices.waiting(agent)
  automation.onEnded = (agent) => notices.agentEnded(agent)
  automation.onSpending = () => notices.spending(automation.spending.month(), store.settings().spendLimits.month)
  const testsOf = (group: string) => {
    if (!isSuiteGroup(group)) {
      const tests = store.tests().filter((test) => inGroup(test, group))
      if (group && !tests.length) throw new Error('Nenhum teste tem mais a funcionalidade ou a etiqueta agendada. Escolha outra em Testes > Como executar.')
      return tests
    }
    const suite = suiteOf(group, store.settings().suites)
    if (!suite) throw new Error('A suíte agendada não existe mais. Escolha outra em Testes > Como executar.')
    return testsOfSuite(suite, store.tests())
  }
  const scheduler = new Scheduler(async ({ feature }) => {
    const report = (ok: boolean, text: string) => emit('scheduled', { ok, text: `Execução agendada: ${text}` })
    try {
      const result = await automation.runTests(testsOf(feature))
      report(result.failed.length === 0 && !result.skipped && !result.blocked, describeBatch(result))
      notices.scheduled(result)
    } catch (error) {
      if (window.isDestroyed()) return
      const text = `não terminou. ${(error as Error).message}`
      report(false, text)
      notices.scheduleBroken(`Execução agendada: ${text}`)
    }
  }, () => !automation.testing)
  const capture = new AppCapture(android, () => store.settings().appClear)
  const appRecorder: Recorder = new Recorder(
    capture,
    () => android.use('gravacao', () => appRecorder.lost()),
    (test) => store.addTest(test),
    (state) => emit('recording', state),
    () => store.settings().mask,
    (steps) => reuseMethods(steps, store.methods()),
    () => store.settings().testStyle.keywords,
  )
  const siteRecorder = new Recorder(
    browser,
    () => automation.holdEmbedded(),
    (test) => store.addTest(test),
    (state) => emit('recording', state),
    () => store.settings().mask,
    (steps, start) => reuseMethods(automation.screens.adopt(steps, start && screenPath(start)), store.methods()),
    () => store.settings().testStyle.keywords,
  )
  const openCapture = new OpenCapture(() => ({ url: browser.url, viewport: browser.viewport }))
  const openRecorder = new Recorder(
    openCapture,
    () => () => {},
    (test) => store.addTest(test),
    (state) => emit('recording', state),
    () => store.settings().mask,
    (steps, start) => reuseMethods(automation.screens.adopt(steps, start && screenPath(start)), store.methods()),
    () => store.settings().testStyle.keywords,
  )
  /** A gravação em andamento. Só há uma por vez. */
  const recorder = () => (appRecorder.state ? appRecorder : openRecorder.state ? openRecorder : siteRecorder)
  const updater = new Updater(
    (state) => emit('update', state),
    () => store.settings().updateChannel,
    () => automation.busy ?? (recorder().state ? 'Há uma gravação em andamento.' : null),
  )

  const secrets = new ProjectSecrets(join(app.getPath('userData'), 'senhas-dos-projetos'), safeStorage)
  const storage = new Storage(store, { dir: app.getPath('userData'), emulator: emulatorFolder, secrets, busy: () => automation.busy !== null })
  const cleaning = setInterval(() => {
    try {
      storage.tick()
    } catch (error) {
      errors.add('limpeza', error)
    }
  }, 60_000)
  const projects = new Projects(store, {
    secrets: (project) => secrets.of(project),
    copies: join(app.getPath('userData'), 'codigo-substituido'),
    busy: () => (automation.busy || recorder().state ? 'Espere o teste, o agente ou a gravação terminar para trocar de projeto.' : null),
    onChange: (view) => {
      emit('project', view)
      readVersions()
    },
    onProblem: (text) => emit('notice', { ok: false, text }),
  })
  const versions = new Versions({
    project: () => store.project,
    copies: join(app.getPath('userData'), 'mudancas-descartadas'),
    busy: () => (automation.busy || recorder().state ? 'Espere o teste, o agente ou a gravação terminar para mexer nas versões.' : null),
    reload: () => projects.refresh(),
    onChange: (view) => emit('versions', view),
  })
  automation.blocked = () => (versions.active ? 'Espere a operação de versões terminar.' : null)
  let reading: NodeJS.Timeout | undefined
  /** Uma edição grava vários arquivos: a leitura espera a última e só depois procura novidades. */
  function readVersions(): void {
    clearTimeout(reading)
    reading = setTimeout(() => {
      versions
        .refresh()
        .then(() => versions.check(false))
        .catch((error: unknown) => emit('notice', { ok: false, text: error instanceof Error ? error.message : String(error) }))
    }, 300)
  }
  const checking = setInterval(readVersions, 5 * 60_000)

  const ide = new IdeServer(
    handshakeFile,
    (client) =>
      createIdeSession(
        store,
        automation,
        {
          bugChanged: (id) => emit('bugChanged', id),
          windowPosition: () => windowPosition(null),
        },
        desk,
        client,
      ),
  )

  const draftById = (id: string): Draft => {
    const draft = drafts.get(id)
    if (!draft) throw new Error('Este rascunho não existe mais. Capture de novo.')
    return draft
  }
  /** A tela guardada no teste só recebe a cobertura. Caixas e setas pertencem ao relato. */
  const coverFailure = (evidence: Draft['evidence'], name: string, covers: Mark[]) => {
    if (!covers.length) return
    store.coverFailure(evidence, name, (jpeg) => {
      const image = nativeImage.createFromBuffer(jpeg)
      const size = image.getSize()
      const data = image.toBitmap()
      paint({ ...size, data }, covers.map((mark) => ({ ...mark, kind: 'cobrir' })))
      return nativeImage.createFromBitmap(data, size).toJPEG(80)
    })
  }
  /** Modelo de um relato novo, com o começo do título já preenchido. */
  const modelOf = (evidence: Draft['evidence']): ReportModel => {
    const settings = store.settings()
    const { severity, sections, title } = settings.bugTemplate
    return { severity, sections, start: titleStart(title, titleValues(evidence, settings, store.project?.content.name ?? '')) }
  }
  const problemOf = (evidence: Draft['evidence'], text: BugText): string | null => {
    const { start, sections } = modelOf(evidence)
    try {
      checkReport(text, start, sections)
      return null
    } catch (error) {
      return (error as Error).message
    }
  }
  const collected = (): CollectedBug[] =>
    store.collection.list().map(({ id, title, description, severity, evidence, thumb }) => ({ id, title, description, severity, place: placeOf({ evidence }), thumb, problem: problemOf(evidence, { title, description, severity }) }))
  const collect = (draft: Draft, text: BugText) => {
    const [first] = draft.images
    const { active } = store.manual
    const step = draftSteps.get(draft.id)
    // A falha de um teste automatizado não faz parte do trabalho manual.
    const work = active && !draft.evidence.test ? { work: active.id, ...(step !== undefined && { step }) } : undefined
    store.collection.put(draft, text, first ? thumbnail(Buffer.from(first.dataUrl.split(',')[1]!, 'base64'), markedBox(draft), draft.evidence.viewport.width) : null, work)
  }
  browser.onCollect = (draft) => {
    const { start, severity } = modelOf(draft.evidence)
    collect(draft, { title: withStart(start, draft.title), description: '', severity })
  }
  /** Um pedido de texto à IA, com o gasto conferido antes e registrado depois, também quando ele falha. */
  const billed = async <T>(title: string, { connector, model }: ReturnType<typeof selected>, work: () => Promise<Omit<Answer, 'text'> & Pick<Run, 'context'> & { text: T }>): Promise<T> => {
    automation.spending.check(connector)
    const started = Date.now()
    const record = (message: string | null, answer: Partial<Omit<Answer, 'text'>> & Partial<Pick<Run, 'context'>> = {}) =>
      store.addRun({
        kind: 'texto',
        title,
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: message === null,
        message,
        connector: connector.name,
        model: answer.model ?? (model || null),
        costUsd: automation.spending.add(randomUUID(), connector, model, { costUsd: answer.costUsd ?? null, ...(answer.usage && { usage: answer.usage }) }),
        ...(answer.estimatedTokens !== undefined && { estimatedTokens: answer.estimatedTokens }),
        ...(answer.usage && { usage: answer.usage }),
        ...(answer.context && { context: answer.context }),
        browser: null,
        actions: [],
      })
    try {
      const { text, ...answer } = await work()
      record(null, answer)
      return text
    } catch (error) {
      record((error as Error).message, spentOn(error))
      throw error
    }
  }
  const ask = async (note: string, evidence: Draft['evidence'], ai?: AiChoice, template?: ReportModel, items: BugItem[] = []): Promise<BugText> => {
    const chosen = selected(await automation.readyAi('bug', ai))
    const { mask, contextLimits } = store.settings()
    return billed(note.split('\n')[0]?.slice(0, 200) || 'Texto de bug', chosen, () => organize(chosen.connector, chosen.model, note, evidence, mask, contextLimits, template, items))
  }
  const values = new ValueChanger(browser, {
    emit: (value) => emit('valueChange', value),
    mask: () => store.settings().mask,
    async ask(title, prompt, read) {
      const { connector, model } = selected(usualAi(store.settings()))
      const limit = limitFor(store.settings().contextLimits, connector.id)
      // As regras e os blocos do pedido ocupam cerca de 3 mil letras.
      const text = prompt(charsFor(limit) - 3_000)
      return billed(title, { connector, model }, async () => {
        const answer = await connector.ask(text, model)
        try {
          return { ...answer, text: read(answer.text), context: { limit, calls: 1, largest: estimateTokens(text), parts: {} } }
        } catch (error) {
          throw spent(error, answer)
        }
      })
    },
  })
  let windowCount = 0
  /** Sem monitor escolhido, reparte as janelas entre os monitores e desloca as que caem no mesmo. */
  const windowPosition = (displayId: number | null, count = windowCount++) => {
    const displays = screen.getAllDisplays()
    const { workArea } = displays.find(({ id }) => id === displayId) ?? displays[count % displays.length]!
    const shift = 40 * (Math.floor(count / (displayId === null ? displays.length : 1)) % 6)
    return { x: workArea.x + shift, y: workArea.y + shift }
  }
  /** Página de agora do navegador embutido, para uma nota ou um relato do teste manual. */
  const pageDraft = async (title: string): Promise<Draft> => {
    if (!browser.url) throw new Error('Abra o sistema na página Navegador para guardar a tela.')
    if (automation.embeddedInUse) throw new Error('O navegador embutido está com um agente ou um teste. Espere terminar.')
    return browser.draft(title)
  }
  const seenNow = (since: string): Seen =>
    automation.embeddedInUse
      ? { url: '', calls: [] }
      : { url: browser.url, calls: browser.failures().filter(({ startedAt }) => startedAt >= since).map(({ method, url, status, error }) => `${method} ${plainUrl(url)} -> ${status ?? error}`) }
  const lookAround = () => {
    const { active } = store.manual
    if (active) store.manual.see(seenNow(active.startedAt))
  }
  const manualText = (id: number): string => {
    const text = workToMarkdown(store.manual.work(id), store.bugs())
    return store.settings().mask ? maskText(text) : text
  }

  const pickFolder = async (): Promise<string | null> => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: 'Escolha a pasta da exportação',
      buttonLabel: 'Exportar aqui',
      properties: ['openDirectory', 'createDirectory'],
    })
    return canceled ? null : (filePaths[0] ?? null)
  }

  /** Requisição como ela pode sair do aplicativo. */
  const visibleRequest = (id: number, from: Pick<typeof browser, 'detail'> = browser): NetworkDetail => {
    const request = from.detail(id)
    if (!request) throw new Error('Esta requisição não está mais na lista.')
    return store.settings().mask ? maskRequest(request) : request
  }
  const saveHar = async (ids: number[], from: Pick<typeof browser, 'detail'> = browser): Promise<string | null> => {
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: 'Exportar requisições',
      defaultPath: join(app.getPath('documents'), `requisicoes-${new Date().toLocaleDateString('sv')}.har`),
      filters: [{ name: 'Registro HTTP', extensions: ['har'] }],
    })
    if (canceled || !filePath) return null
    writeFileSync(filePath, toHar(ids.filter((id) => from.detail(id)).map((id) => visibleRequest(id, from)), app.getVersion()))
    shell.showItemInFolder(filePath)
    return filePath
  }

  const tagStep = (event: string, params: FieldCheck[]): LeafStep => checkLeaf({ action: 'ver-evento', event, params }, 0)
  /** O último texto mostrado, que é o que vai para o arquivo. */
  let diagnostic = ''
  /** Último contrato escolhido, até a pessoa criar os testes dele. */
  let contract: { found: Contract; summary: { title: string; content: string } } | null = null
  const api: Api = {
    androidWatch: async (on) => android.watch(on === true),
    androidDownload: () => android.download(),
    androidTerms: () => shell.openExternal('https://developer.android.com/studio/terms'),
    androidSelect: (serial) => android.select(serial),
    emulatorInstall: () => android.emulator.install(),
    emulatorCancel: async () => android.emulator.cancel(),
    emulatorTurnOn: () => android.openEmulator(),
    emulatorTurnOff: () => android.closeEmulator(),
    emulatorRemove: () => android.closeEmulator(true),
    async emulatorFeatures() {
      const failed = await shell.openPath(join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'OptionalFeatures.exe'))
      if (failed) throw new Error('O Windows não abriu a janela. Procure por Recursos do Windows no menu Iniciar.')
    },
    androidApps: () => android.apps(),
    async androidInstall(replace) {
      if (replace === true) return android.install(null, true)
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'Escolher o APK',
        filters: [{ name: 'Aplicativo Android', extensions: ['apk'] }],
        properties: ['openFile'],
      })
      return canceled || !filePaths[0] ? null : android.install(filePaths[0], false)
    },
    androidOpen: (name) => android.open(String(name)),
    androidClear: () => android.clear(),
    androidRemoveHelper: () => android.removeHelper(),
    androidInput: (input) => android.input(input),
    androidInspect: () => android.inspect(),
    async androidAccessibility() {
      if (android.state.busy) throw new Error('O celular está ocupado. Espere terminar para verificar.')
      return android.checkAccessibility()
    },
    async androidReportIssue(issue, index) {
      const node = issue.nodes[index]
      if (!node) throw new Error('Este elemento não está mais na lista. Verifique de novo.')
      const draft = await api.androidReport('elemento', Number(node.selector))
      const report: Draft = { ...draft, title: automation.withoutSecrets()(issue.title), description: automation.withoutSecrets()(issueText(issue, node)) }
      drafts.set(report.id, report)
      return report
    },
    async androidReport(from, element) {
      if (android.state.busy) throw new Error('O celular está ocupado. Espere terminar para relatar.')
      const { reporter, crashes } = android
      let report: Omit<Draft, 'id'>
      if (from === 'fechamento') {
        const { closed } = crashes
        if (!closed) throw new Error('Este fechamento não está mais disponível.')
        report = await android.reportCrash(closed)
        crashes.dismiss()
      } else {
        const taken = from === 'elemento' ? reporter.still : await android.shoot()
        const shot = await reporter.check(taken)
        const chosen = from === 'elemento' ? shot.screen?.elements[Number(element)] : undefined
        report = reporter.draft(shot, chosen ?? null)
      }
      const { evidence } = report
      const draft: Draft = { id: randomUUID(), ...report, evidence: { ...evidence, app: cleanApp(evidence.app!, automation.withoutSecrets()) } }
      draft.title = automation.withoutSecrets()(draft.title)
      drafts.set(draft.id, draft)
      return draft
    },
    async androidReopen(bugId) {
      const { app } = store.bug(bugId).evidence
      if (!app) throw new Error('Este bug não é de um aplicativo.')
      const wait = new AbortController()
      const timer = setTimeout(() => wait.abort(new Error('O celular não conectou. Veja a página Aplicativo.')), 30_000)
      try {
        await android.ready(wait.signal)
      } finally {
        clearTimeout(timer)
      }
      const { version } = await android.open(app.package)
      return `Aplicativo do bug ${bugId} aberto, com os dados como estavam. ${version === app.version ? `A versão é a mesma do relato, ${version}.` : `A versão instalada é ${version || 'desconhecida'}, e o relato foi feito na ${app.version || 'desconhecida'}.`} Confira e marque o status na página Bugs.`
    },
    androidDismissCrash: async () => android.crashes.dismiss(),
    androidNetworkStart: () => android.startNetwork(),
    androidNetworkStop: () => android.stopNetwork(),
    async androidNetworkChoose(host, on) {
      const { app } = android.network.state
      const name = String(host).toLowerCase()
      if (!app || !/^[\w.:-]{1,253}$/.test(name)) throw new Error('Endereço inválido.')
      const { appHosts } = store.settings()
      const others = (appHosts[app] ?? []).filter((item) => item !== name)
      store.saveSettings({ appHosts: { ...appHosts, [app]: on ? [...others, name].slice(-100) : others } })
      android.network.choose(name)
    },
    androidNetworkClear: async () => android.network.clear(),
    androidTagsStart: () => android.startTags(),
    androidTagsStop: () => android.tags.stop(),
    androidTagsClear: async () => android.tags.clear(),
    androidRequest: async (id) => android.network.detail(id),
    async androidCopyCurl(id) {
      clipboard.writeText(toCurl(visibleRequest(id, android.network)))
    },
    androidExportHar: (ids) => saveHar(ids, android.network),
    async androidNetworkConfig() {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, { title: 'Escolha onde salvar os arquivos', buttonLabel: 'Salvar aqui', properties: ['openDirectory', 'createDirectory'] })
      if (canceled || !filePaths[0]) return null
      const folder = android.network.exportConfig(filePaths[0])
      shell.showItemInFolder(folder)
      return folder
    },
    async androidDraftCalls(draftId, ids) {
      const draft = draftById(draftId)
      if (!draft.evidence.app || draft.evidence.app.package !== android.network.state.app) throw new Error('As chamadas são de outro aplicativo.')
      const clean = automation.withoutSecrets()
      const cleanMap = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).map(([name, value]) => [name, clean(value)]))
      const calls = [...new Set(ids)].slice(0, 20).flatMap((id) => android.network.detail(id) ?? []).map((call) => ({
        ...call,
        url: clean(call.url),
        requestHeaders: cleanMap(call.requestHeaders),
        requestBody: call.requestBody && clean(call.requestBody),
        responseHeaders: cleanMap(call.responseHeaders),
        responseBody: call.responseBody && clean(call.responseBody),
      }))
      const { apis: _old, ...evidence } = draft.evidence
      const next: Draft = { ...draft, evidence: { ...evidence, ...(calls.length && { apis: calls }) } }
      drafts.set(draftId, next)
      return next
    },
    androidStartMap: () => android.startMap(),
    androidStopMap: async () => android.stopMap(),
    androidMapNow: () => android.mapNow(),
    androidScreenImage: async (id) => android.screenImage(id),
    androidRenameScreen: async (id, name) => android.renameScreen(id, String(name)),
    androidRemoveScreen: async (id) => android.removeScreen(id),
    async androidSaveMap() {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, { title: 'Pasta para o mapa', properties: ['openDirectory', 'createDirectory'] })
      return canceled || !filePaths[0] ? null : android.saveMap(filePaths[0])
    },
    async navigate(url) {
      siteRecorder.opened(normalizeUrl(url))
      store.saveSettings({ lastUrl: await browser.navigate(url) })
      return !browser.failedToOpen
    },
    goBack: async () => browser.goBack(),
    goForward: async () => browser.goForward(),
    reload: async () => browser.reload(),
    setBounds: async (rect) => browser.setBounds(rect),
    focusSite: async () => browser.takeKeyboard(),
    async setViewport(viewport) {
      browser.setViewport(viewport)
      store.saveSettings({ viewport })
    },
    setInspecting: (on) => browser.setInspecting(on),
    async startRecording(into) {
      if (recorder().state) throw new Error('Já existe uma gravação em andamento.')
      if (versions.active) throw new Error('Espere a operação de versões terminar.')
      await siteRecorder.start(into)
    },
    async startOpenRecording(id) {
      if (!isOpenBrowser(id)) throw new Error('Navegador desconhecido.')
      const { state } = recorder()
      if (state && (recorder() !== siteRecorder || state.insert || state.count)) throw new Error('A gravação em andamento já tem passos. Salve ou descarte antes de gravar em outro navegador.')
      if (openBrowsers.state[id] !== 'ligado') throw new Error(`Ligue o ${OPEN_BASE[id].name} antes de gravar nele.`)
      if (versions.active) throw new Error('Espere a operação de versões terminar.')
      await siteRecorder.discard()
      openCapture.target = { label: OPEN_BASE[id].name, open: () => openBrowsers.work(id) }
      await openRecorder.start()
    },
    async startAppRecording() {
      if (recorder().state) throw new Error('Já existe uma gravação em andamento.')
      if (versions.active) throw new Error('Espere a operação de versões terminar.')
      if (android.state.link !== 'conectado') throw new Error('Nenhum celular conectado.')
      await appRecorder.start()
    },
    takeRecording: () => recorder().take(),
    pickElement: () => browser.pickOnce(),
    recordCheck: () => recorder().check(),
    async undoRecording() {
      if (appRecorder.state) await capture.settled()
      recorder().undo()
    },
    finishRecording: (feature, name, tags) => recorder().finish(feature, name, tags),
    discardRecording: () => recorder().discard(),
    clearLogs: async () => browser.clearLogs(),
    requestDetail: async (id) => browser.detail(id),
    async reportRequest(id) {
      const draft = await browser.draftFromRequest(id)
      drafts.set(draft.id, draft)
      return draft
    },
    async copyCurl(id) {
      clipboard.writeText(toCurl(visibleRequest(id)))
    },
    exportHar: (ids) => saveHar(ids),
    async testFromRequest(id) {
      const request = browser.detail(id)
      if (!request) throw new Error('Esta requisição não está mais na lista.')
      const test = requestToTest(request, MAX_BODY)
      // Os parâmetros da página podem trazer dados da sessão.
      const { origin, pathname } = new URL(browser.url || request.url)
      return store.addTest({ ...test, tags: store.settings().testStyle.tags, steps: [{ action: 'abrir', url: origin + (browser.url ? pathname : '/') }, ...test.steps] })
    },
    async setNetworkCondition(condition) {
      if (automation.embeddedInUse) throw new Error('O navegador embutido está em uso por um teste, um agente ou uma gravação. Espere terminar.')
      if (!NETWORKS.includes(condition)) throw new Error('Escolha uma condição de rede.')
      await browser.setNetwork(condition)
    },
    async setSimulations(rules) {
      if (automation.embeddedInUse) throw new Error('O navegador embutido está em uso por um teste, um agente ou uma gravação. Espere terminar.')
      await browser.simulate(
        rules.map((rule) => {
          try {
            return checkSimulation(rule)
          } catch (error) {
            throw new Error(`Simulação: ${(error as Error).message}`)
          }
        }),
      )
    },
    async checkSecurity() {
      if (automation.embeddedInUse) throw new Error('O navegador embutido está em uso por um teste, um agente ou uma gravação. Espere terminar.')
      return browser.checkSecurity()
    },
    async testSecurity(impact) {
      if (!browser.url) throw new Error('Abra uma página antes de criar o teste.')
      if (hasSecretPath(browser.url)) throw new Error('O endereço desta página traz um código ou dado pessoal, que ficaria escrito no teste. Crie o teste a partir de outra página.')
      const { origin, pathname, hostname } = new URL(browser.url)
      return store.addTest({
        feature: hostname,
        name: `Segurança de ${pathname}`,
        steps: [
          { action: 'abrir', url: origin + pathname.replace(/;[^/]*/g, '') },
          { action: 'ver-seguranca', impact },
        ],
        viewport: browser.viewport,
        examples: null,
        tags: store.settings().testStyle.tags,
        covers: [],
        folder: '',
      })
    },
    async reportSecurity(finding) {
      const draft = await browser.draft(finding.title)
      const report: Draft = {
        ...draft,
        severity: BUG_SEVERITY[finding.level],
        // O endereço e o console podem trazer o próprio valor que o achado esconde.
        evidence: { ...draft.evidence, pageUrl: safeUrl(draft.evidence.pageUrl), consoleErrors: [] },
        description: problemBugText({ ...toProblems([finding])[0]!, step: 0, state: 'falha', total: finding.elements.length }),
      }
      drafts.set(report.id, report)
      return report
    },
    recordTag: async (event, params) => recorder().add(tagStep(event, params)),
    async testTag(from, event, params) {
      const step = tagStep(event, params)
      const site = from === 'site'
      const place = site ? browser.url : android.state.app?.package
      if (!place) throw new Error(site ? 'Abra uma página antes de criar o teste.' : 'Escolha o aplicativo antes de criar o teste.')
      if (site && hasSecretPath(place)) throw new Error('O endereço desta página traz um código ou dado pessoal, que ficaria escrito no teste. Crie o teste a partir de outra página.')
      const { origin = '', pathname = '', hostname = place } = site ? new URL(place) : {}
      return store.addTest({
        feature: hostname,
        name: `Evento ${event}${site ? ` em ${pathname}` : ''}`,
        steps: [site ? { action: 'abrir', url: origin + pathname } : { action: 'abrir-app', app: place }, step],
        viewport: site ? browser.viewport : null,
        examples: null,
        tags: store.settings().testStyle.tags,
        covers: [],
        folder: '',
      })
    },
    async reportTag(from, event, id) {
      const site = from === 'site'
      const events = site ? browser.tags(0) : android.tags.state.events
      const found = events.find((item) => item.id === id) ?? null
      if (id !== undefined && !found) throw new Error('Este evento não está mais na lista.')
      const name = String(event).slice(0, 100)
      const title = found ? `Evento ${name} com valor errado` : `Evento ${name} não é enviado`
      const clean = automation.withoutSecrets()
      const description = clean(tagBugText(name, found && { ...found, params: Object.fromEntries(Object.entries(found.params).map(([key, value]) => [key, /^page_(location|referrer)$/.test(key) ? safeUrl(value) : value])) }, [...new Set(events.map((item) => item.name))]))
      const draft: Draft = site ? await browser.draft(title) : await api.androidReport('tela')
      const report: Draft = { ...draft, title, severity: store.settings().bugTemplate.severity, description }
      drafts.set(report.id, report)
      return report
    },
    checkAccessibility: () => browser.checkAccessibility(),
    highlight: (selector) => browser.highlight(selector),
    async reportAccessibility(issue, node) {
      const draft = await browser.reportAccessibility(issue, node)
      drafts.set(draft.id, draft)
      return draft
    },
    discardDraft: async (id) => void drafts.delete(id),
    setReporting: async (on) => void (reporting = on),
    dropApiCall: async (id) => browser.dropCall(id),
    async reportApiCapture() {
      const draft = browser.reportCapture()
      drafts.set(draft.id, draft)
      browser.endCapture()
      return draft
    },
    endApiCapture: async () => browser.endCapture(),
    async changeValue(wanted) {
      if (automation.embeddedInUse) throw new Error('O navegador embutido está em uso por um teste, um agente ou uma gravação. Espere terminar.')
      return values.apply(wanted)
    },
    endValueChange: async () => values.end(),
    async reportMeasures() {
      const draft = browser.reportMeasures()
      drafts.set(draft.id, draft)
      return draft
    },
    saveTest: async (form) => automation.saveTest(form, browser.viewport),
    async readContract() {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'Escolha o contrato da API',
        filters: [{ name: 'OpenAPI ou Swagger', extensions: ['json', 'yaml', 'yml'] }],
        properties: ['openFile'],
      })
      const [file] = filePaths
      if (canceled || !file) return null
      if (statSync(file).size > 20 * 1024 * 1024) throw new Error(`${basename(file)} passa de 20 MB.`)
      const text = readText(readFileSync(file))
      const found = contractOf(text)
      if (!found) throw new Error(`${basename(file)} não é um contrato OpenAPI ou Swagger.`)
      if (!found.operations.length) throw new Error(`${basename(file)} não tem nenhuma operação.`)
      contract = { found, summary: summarizeOpenApi(text)! }
      return found
    },
    async createContractTests(choice) {
      if (!contract) throw new Error('Escolha o contrato de novo.')
      const { found, summary } = contract
      const made = contractTests(found, choice)
      const folder = `API/${found.title.replace(/[\\/]+/g, ' ')}`
      const before = new Set(store.tests().map(({ folder: at = '', feature, name }) => JSON.stringify([at, feature, name])))
      const fresh = made.filter(({ feature, name }) => !before.has(JSON.stringify([folder, feature, name])))
      store.transaction(() => {
        // A Cobertura mostra as operações do contrato, e os testes se ligam a elas.
        if (!store.knowledge().some(({ title }) => title === summary.title)) store.saveKnowledge({ id: null, ...summary })
        const tags = [...store.settings().testStyle.tags, 'api']
        for (const { feature, name, rule, steps } of fresh) automation.saveTest({ id: null, feature, name, folder, tags, covers: [{ doc: summary.title, rule }], steps, examples: null }, browser.viewport)
      })
      return { created: fresh.length, repeated: made.length - fresh.length, folder }
    },
    async saveBug(draftId, text, into) {
      const draft = draftById(draftId)
      const { start, sections } = modelOf(draft.evidence)
      checkReport(text, start, sections)
      if (into !== undefined) notSending([into])
      const bug = into === undefined ? store.addBug(draft, checkText(text)) : store.addItem(into, draft, checkText(text))
      const step = draftSteps.get(draftId)
      // A falha de um teste automatizado não faz parte do trabalho manual.
      if (!draft.evidence.test) store.manual.linkBug(bug.id, { ...(step !== undefined && { step }), ...(into !== undefined && { item: bug.items.at(-1)!.createdAt }) })
      draftSteps.delete(draftId)
      drafts.delete(draftId)
      return bug
    },
    setCollecting: (on) => browser.setCollecting(on),
    async collectDraft(draftId, text) {
      // O texto pode estar pela metade: ele só é conferido quando a lista vira bug.
      const severity = SEVERITIES.includes(text.severity) ? text.severity : 'media'
      collect(draftById(draftId), { title: String(text.title).trim(), description: String(text.description).trim(), severity })
      draftSteps.delete(draftId)
      drafts.delete(draftId)
    },
    async openCollected(id) {
      const draft = store.collection.draft(id)
      drafts.set(draft.id, draft)
      return draft
    },
    dropCollected: async (id) => store.collection.remove(id === null ? store.collection.list().map((item) => item.id) : [id]),
    async createCollected(mode) {
      const items = store.collection.list()
      const problems = items.flatMap((item, index) => {
        const problem = item.title ? problemOf(item.evidence, item) : 'Dê um título ao bug.'
        return problem ? [`Item ${index + 1}: ${problem}`] : []
      })
      if (problems.length) throw new Error(`Nenhum bug foi criado. ${problems.join(' ')}`)
      const bugs = store.saveCollection(mode)
      for (const [index, { work }] of items.entries()) {
        if (!work) continue
        const bug = bugs[mode === 'separados' ? index : 0]!
        const item = mode === 'juntos' && index > 0 ? bug.items[index - 1]!.createdAt : undefined
        store.manual.linkBug(bug.id, { ...work, ...(item && { item }) })
      }
      return bugs
    },
    async mergeBugs(main, others) {
      notSending([main, ...others])
      return store.mergeBugs(main, others)
    },
    async splitBug(id, index) {
      notSending([id])
      return store.splitBug(id, index)
    },
    listManual: async () => ({ scripts: store.manual.scripts(), works: store.manual.works() }),
    saveScript: async (id, text) => (id === null ? store.manual.addScript(text) : store.manual.updateScript(id, text)),
    deleteScript: async (id) => store.manual.deleteScript(id),
    startScript: async (id) => store.manual.startScript(id, store.settings().environment),
    startSession: async (goal, minutes) => store.manual.startSession(goal, minutes, store.settings().environment),
    setManualResult: async (id, step, result, note) => store.manual.setResult(id, step, result, note),
    async addManualNote(id, kind, text, shot) {
      const work = store.manual.work(id)
      if (!shot) return store.manual.addNote(id, kind, text, seenNow(work.startedAt))
      const [image] = (await pageDraft('')).images
      return store.manual.addNote(id, kind, text, seenNow(work.startedAt), Buffer.from(image!.dataUrl.split(',')[1]!, 'base64'))
    },
    removeManualNote: async (id, at) => store.manual.removeNote(id, at),
    async finishManual(id, summary) {
      lookAround()
      return store.manual.finish(id, summary)
    },
    deleteManual: async (id) => store.manual.deleteWork(id),
    async reportManual(id, step) {
      const work = store.manual.work(id)
      const draft = await pageDraft('')
      const text = work.kind === 'roteiro' && step !== undefined ? bugOfStep(work, step) : null
      if (text) draftSteps.set(draft.id, step!)
      emit('draft', { ...draft, ...text })
    },
    async manualImage(id, name) {
      const data = store.manual.image(id, name)
      return data && `data:image/png;base64,${data.toString('base64')}`
    },
    manualText: async (id) => manualText(id),
    async exportManual(id) {
      const work = store.manual.work(id)
      const text = manualText(id)
      const folder = await pickFolder()
      return folder && exportManual(store, work, text, folder)
    },
    listBugs: async () => store.bugs(),
    seeBugs: async (ids) => store.seeBugs(ids),
    async changeBugs(ids, { status, severity }) {
      if (status && !BUG_STATUSES.includes(status)) throw new Error('Este status não existe.')
      if (severity && !SEVERITIES.includes(severity)) throw new Error('Esta severidade não existe.')
      store.changeBugs(ids, { status, severity })
    },
    async bugThumb(id) {
      const bug = store.bug(id)
      return bug.images[0] ? thumbnail(store.image(id, bug.images[0].name), markedBox(bug), bug.evidence.viewport.width) : null
    },
    async exportBugs(ids) {
      const folder = await pickFolder()
      if (!folder) return null
      const { mask } = store.settings()
      const files = ids.map((id) => exportBug(store, id, folder, mask))
      if (files[0]) shell.showItemInFolder(dirname(files[0]))
      return folder
    },
    updateBug: async (id, text) => store.updateBug(id, checkText(text)),
    deleteBugs: async (ids) => store.deleteBugs(ids),
    bugImage: async (id, name) => `data:image/png;base64,${store.image(id, name).toString('base64')}`,
    async replaceBugImage(id, name, dataUrl, covers) {
      markedPng(dataUrl, store.image(id, name))
      // A tela do teste vem primeiro: se ela falhar, nada mudou, e a pessoa pode repetir.
      const owner = ownerOf(store.bug(id), name)
      if (owner) coverFailure(owner.report.evidence, owner.name, covers)
      store.replaceImage(id, name, dataUrl)
    },
    async replaceDraftImage(draftId, name, dataUrl, covers) {
      const draft = draftById(draftId)
      const image = draft.images.find((item) => item.name === name)
      if (!image) throw new Error('Imagem não encontrada.')
      const data = markedPng(dataUrl, Buffer.from(image.dataUrl.split(',')[1] ?? '', 'base64'))
      coverFailure(draft.evidence, name, covers)
      const next = { ...draft, images: draft.images.map((item) => (item === image ? { ...item, dataUrl: pngUrl(data) } : item)) }
      drafts.set(draftId, next)
      return next
    },
    async exportMarkdown(id) {
      const folder = await pickFolder()
      if (!folder) return null
      const file = exportBug(store, id, folder, store.settings().mask)
      shell.showItemInFolder(file)
      return file
    },
    async exportObsidian(id) {
      const { vault: folder, mask } = store.settings()
      return exportToVault(store, id, folder, mask)
    },
    async sendBug(id, target) {
      const task = `${target} ${id}`
      if (sending.has(task)) throw new Error('Este bug já está sendo enviado.')
      sending.add(task)
      try {
        const sent = await trackers.send(target, store.bug(id), store.settings().mask)
        store.addLink(id, sent.link)
        return sent
      } finally {
        sending.delete(task)
      }
    },
    async checkLinks(asked) {
      const links = store.bugs().flatMap((bug) => bug.links)
      if (!links.length || (!asked && Date.now() - linksCheckedAt < LINKS_EVERY)) return null
      linksCheckedAt = Date.now()
      const problems: string[] = []
      let checked = 0
      for (const target of ['jira', 'businessmap'] as const) {
        try {
          const states = await trackers.states(target, links)
          checked += states.size
          store.setLinkStates(states)
        } catch (error) {
          problems.push((error as Error).message)
        }
      }
      return { checked, problems }
    },
    keepOpen: async (ids) => store.keepOpen(ids),
    async openLink(id, url) {
      if (!store.bug(id).links.some((link) => link.url === url) || !/^https?:/.test(url)) throw new Error('Endereço não encontrado no bug.')
      await shell.openExternal(url)
    },
    jiraProjects: () => trackers.jiraProjects(),
    jiraTypes: (project) => trackers.jiraTypes(project),
    boards: () => trackers.boards(),
    boardPlaces: (board) => trackers.boardPlaces(board),
    async chooseVault() {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'Escolha a pasta do cofre do Obsidian',
        buttonLabel: 'Usar este cofre',
        properties: ['openDirectory'],
      })
      const folder = canceled ? undefined : filePaths[0]
      if (!folder) return store.settings()
      if (!insideVault(folder)) throw new Error('Esta pasta não é um cofre do Obsidian. Escolha a pasta que você abre nele.')
      return applySettings({ vault: folder })
    },
    async history(days) {
      const since = periodStart(days).toISOString()
      const bugs = store.bugs().filter(({ createdAt }) => createdAt >= since)
      return { runs: store.runs(since), tests: store.tests().map(({ id, name }) => ({ id, name })), bugs: bugs.map(({ severity, createdAt }) => ({ severity, createdAt })) }
    },
    async exportProfile() {
      const { canceled, filePath } = await dialog.showSaveDialog(window, {
        title: 'Exportar perfil',
        defaultPath: join(app.getPath('documents'), `sentinelqa-perfil-${new Date().toLocaleDateString('sv')}.zip`),
        filters: [{ name: 'Perfil do SentinelQA', extensions: ['zip'] }],
      })
      if (canceled || !filePath) return null
      writeFileSync(filePath, store.local(() => exportProfile(store)))
      shell.showItemInFolder(filePath)
      return filePath
    },
    async importProfile() {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'Importar perfil',
        filters: [{ name: 'Perfil do SentinelQA', extensions: ['zip'] }],
        properties: ['openFile'],
      })
      const file = canceled ? undefined : filePaths[0]
      if (!file) return null
      // O perfil é deste computador: com um projeto aberto, nada dele vai para a pasta.
      const { summary, viewport } = store.local(() => {
        const { summary, settings } = importProfile(store, readFileSync(file))
        return { summary, viewport: applySettings(settings).viewport }
      })
      browser.setViewport(viewport)
      return summary
    },
    async askDraft(draftId, note, ai) {
      const { evidence, severity } = draftById(draftId)
      const model = modelOf(evidence)
      return ask(note, evidence, ai, { ...model, severity: severity ?? model.severity })
    },
    askBug: (id, note, ai) => {
      const { evidence, items } = store.bug(id)
      return ask(note, evidence, ai, undefined, items)
    },
    browsers: async () => listBrowsers(),
    browserProfiles: async () => profiles.state,
    openBrowsers: async () => openBrowsers.state,
    async connectBrowser(id) {
      if (!isOpenBrowser(id)) throw new Error('Navegador desconhecido.')
      await openBrowsers.connect(id)
    },
    async disconnectBrowser(id) {
      if (isOpenBrowser(id)) await openBrowsers.disconnect(id)
    },
    async copyInspectAddress(id) {
      if (isOpenBrowser(id)) clipboard.writeText(inspectAddress(id))
    },
    openBrowserProfile: (id) => profiles.open(id, pageOnly(browser.url)),
    clearBrowserProfile: (id) => profiles.clear(id),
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
      const ai = await automation.readyAi(options.mode, options.ai)
      return automation.startAgent({ ...options, ai, goal, context: options.context.trim() }, windowPosition(options.displayId))
    },
    async instructAgent(id, text) {
      if (text.trim()) automation.instruct(id, text.trim())
    },
    concludeAgent: async (id) => automation.conclude(id),
    resumeAgent: async (id) => automation.resume(id),
    releaseAgentLimit: async (id, entry) => automation.releaseLimit(id, entry),
    continueAgent: async (id, choice) => automation.continue(id, choice),
    spending: async () => automation.spending.view(),
    async stopAgent(id) {
      const agent = automation.agents.find((item) => item.id === id)
      automation.stopAgent(id)
      if (agent?.connector === 'ide' && agent.model) haltIde(agent.model, id)
    },
    removeAgent: async (id) => automation.remove(id),
    projectDefaults: async () => projects.defaults(app.getPath('documents')),
    async chooseProjectPlace() {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, { title: 'Onde guardar o projeto', properties: ['openDirectory', 'createDirectory'] })
      return canceled ? null : (filePaths[0] ?? null)
    },
    createProject: async (options) => projects.create(options),
    async openProject(dir) {
      if (dir) return projects.open(String(dir))
      const { canceled, filePaths } = await dialog.showOpenDialog(window, { title: 'Abrir projeto', properties: ['openDirectory'] })
      return canceled || !filePaths[0] ? null : projects.open(filePaths[0])
    },
    closeProject: async () => projects.close(),
    async revealProject(file) {
      if (store.project) shell.showItemInFolder(store.project.folder.locate(file ?? 'package.json'))
    },
    projectCode: async (kind, id) => store.project?.folder.code(kind, id) ?? [],
    setProjectLogin: async (method) => projects.setLogin(method),
    keepProjectCode: async (kind, id) => projects.keepCode(kind, id),
    regenerateProjectCode: async (kind, id) => projects.regenerate(kind, id),
    checkVersions: () => versions.check(true),
    refreshVersions: async () => void (await versions.refresh()),
    async installGit() {
      await installGit()
      await versions.refresh()
    },
    startVersions: () => versions.start(),
    setVersionsAuthor: (name, email) => versions.setAuthor(String(name), String(email)),
    async listChanges() {
      const list = await versions.changes()
      const numbers = new Map(store.tests().map(({ id }) => [store.project?.uidOf(id), id]))
      return list.map((change) => ({ ...change, test: numbers.get(change.id) }))
    },
    saveVersion: (keys, message) => versions.save(keys, String(message)),
    discardChanges: (keys) => versions.discard(keys),
    listDiscarded: async () => versions.discarded(),
    restoreDiscarded: (id) => versions.restoreDiscarded(id),
    syncVersions: () => versions.sync(),
    bringBranch: (name) => versions.bring(name),
    concludeJoining: (choices) => versions.conclude(choices),
    giveUpJoining: () => versions.giveUp(),
    cancelVersions: async () => versions.cancel(),
    listIncoming: () => versions.incoming(),
    listOutgoing: () => versions.outgoing(),
    listVersions: (limit) => versions.history(limit),
    versionChanges: (sha) => versions.versionChanges(sha),
    listBranches: () => versions.branches(),
    branchChanges: (name) => versions.branchChanges(name),
    createBranch: (name) => versions.createBranch(String(name)),
    switchBranch: (name, carry) => versions.switchTo(name, carry === true),
    linkBranch: (name, what, other) => versions.setLink(name, what === 'destino' ? 'destino' : 'origem', other),
    async openNewRepository() {
      const name = basename(store.project?.folder.dir ?? '')
      await shell.openExternal(`https://github.com/new?name=${encodeURIComponent(name)}&visibility=private`)
    },
    previewPublish: (url) => versions.publishPreview(String(url)),
    publishProject: (url) => versions.publish(String(url)),
    requestReview: async () => shell.openExternal(await versions.pullRequest()),
    testLineage: (id) => versions.lineage(id),
    compareTestVersion: (id, sha) => versions.compareTest(id, sha),
    async restoreTestVersion(id, sha) {
      if (automation.busy || recorder().state) throw new Error('Espere o teste, o agente ou a gravação terminar.')
      const old = await versions.testAt(id, sha)
      await versions.keepTest(id)
      store.updateTest(id, old)
      projects.refresh()
      readVersions()
    },
    listTests: async () => store.tests(),
    runTest: (id) => automation.runTest(id),
    startDebug: (form) => automation.startDebug(form),
    debugStep: (step, examples, row) => automation.debugStep(step, examples, row),
    pauseDebug: async () => automation.pauseDebug(),
    stopDebug: () => automation.stopDebug(),
    testHistory: async () => store.testHistory(),
    async failureImage(id, first) {
      const image = store.failureImage(id, first === true)
      return image && `data:image/jpeg;base64,${image.toString('base64')}`
    },
    failureVideo: async (id, first) => store.failureVideo(id, first === true),
    hasFailureVideo: async (id, first) => store.hasFailureVideo(id, first === true),
    failureCleaned: async (id) => store.failureCleaned(id),
    async saveVideo(id, first) {
      const video = store.failureVideo(id, first === true)
      if (!video) throw new Error('Este teste não tem vídeo guardado.')
      const { canceled, filePath } = await dialog.showSaveDialog(window, {
        title: 'Salvar vídeo da falha',
        defaultPath: join(app.getPath('documents'), `falha-do-teste-${id}.webm`),
        filters: [{ name: 'Vídeo WebM', extensions: ['webm'] }],
      })
      if (canceled || !filePath) return null
      writeFileSync(filePath, video)
      shell.showItemInFolder(filePath)
      return filePath
    },
    hasVideoRecorder: async () => hasVideoRecorder(),
    downloadVideoRecorder: () => downloadBrowser('ffmpeg'),
    async reportTest(id, first) {
      const { environments, viewport, data } = store.settings()
      const test = store.test(id)
      const failed = first ? { ...test, lastRun: test.lastRun && runOfFirstFailure(test.lastRun) } : test
      const report = bugFromFailure(openMethods(failed, store.methods()), environments, viewport ?? browser.viewport, data)
      const image = store.failureImage(id, first === true)
      const draft: Draft = {
        id: randomUUID(),
        ...report,
        // A tela de outro aplicativo fica só no resultado do teste.
        images: report.evidence.app?.notice ? [] : failureImages(image, first),
      }
      drafts.set(draft.id, draft)
      return draft
    },
    async reportProblem(id, index) {
      const { environments, viewport, data } = store.settings()
      const test = store.test(id)
      const problem = test.lastRun?.problems?.[index]
      // A captura é do momento em que o teste parou: só serve para o passo que falhou.
      const image = problem && problem.step === test.lastRun?.failedStep && problem.part === test.lastRun.failedPart ? store.failureImage(id) : null
      const draft: Draft = { id: randomUUID(), images: failureImages(image), ...bugFromProblem(test, store.methods(), index, environments, viewport ?? browser.viewport, data) }
      drafts.set(draft.id, draft)
      return draft
    },
    acceptProblem: async (id, index, why) => automation.acceptProblem(id, index, why),
    rejectProblem: async (id, index) => automation.rejectProblem(id, index),
    async runTests(ids) {
      const result = await automation.runTests(ids.map((id) => ({ id })))
      if (ids.length > 1) notices.batch(result)
      return result
    },
    async setTags(ids, tags) {
      const checked = parseTags(tags.join(' '))
      for (const id of ids) store.updateTest(id, { tags: checked })
      return store.tests()
    },
    async addTags(ids, tags) {
      const checked = parseTags(tags.join(' '))
      store.transaction(() => ids.forEach((id) => store.updateTest(id, { tags: [...new Set([...(store.test(id).tags ?? []), ...checked])] })))
      return store.tests()
    },
    async moveTests(ids, folder) {
      const checked = parseFolder(folder)
      store.transaction(() => ids.forEach((id) => store.updateTest(id, { folder: checked })))
      return store.tests()
    },
    async setSession(id, session) {
      if (!Object.hasOwn(SESSION_LABEL, session)) throw new Error('Esta sessão não existe.')
      return store.updateTest(id, { session })
    },
    setCovers: async (id, covers) => store.updateTest(id, { covers }),
    screenChanges: async (id) => store.screenChanges(id),
    async approveScreen(id, key) {
      store.approveScreen(id, key)
      return store.screenChanges(id)
    },
    async duplicateTest(id) {
      const test = store.test(id)
      return store.addTest({ ...test, name: `${test.name} (cópia)`, copyOf: id })
    },
    stopTest: async (id) => automation.stopTest(id),
    stopTests: async () => automation.stopTests(),
    async renameTest(id, feature, name) {
      if (!feature.trim() || !name.trim()) throw new Error('Preencha a funcionalidade e o cenário.')
      return store.updateTest(id, { feature: feature.trim(), name: name.trim() })
    },
    async setTestSecret(id, index, value) {
      const { steps } = store.test(id)
      const step = steps[index]
      if (step?.action === 'usar' && step.secret) {
        const values = { ...step.values }
        for (const name of step.secret) values[name] ||= value
        return store.updateTest(id, { steps: steps.with(index, { ...step, values }) })
      }
      if (step?.action !== 'preencher' || !step.secret) throw new Error('Este passo não usa senha.')
      return store.updateTest(id, { steps: steps.with(index, { ...step, value }) })
    },
    deleteTest: async (id) => store.deleteTest(id),
    deleteTests: async (ids) => store.deleteTests(ids),
    proposeRepair: (id, ai) => automation.proposeRepair(id, ai),
    explainFailure: (id, ai) => automation.explainFailure(id, ai),
    stopExplaining: async (id) => automation.stopExplaining(id),
    setCause: async (id, startedAt, cause) => {
      if (!CAUSES.includes(cause)) throw new Error('Escolha de onde veio a falha.')
      return store.noteFailure(id, startedAt, { cause })
    },
    applyRepair: async (id, repair) => automation.applyRepair(id, repair),
    async exportTest(id) {
      const folder = await pickFolder()
      if (!folder) return null
      const file = exportTest(store, id, folder)
      shell.showItemInFolder(file)
      return file
    },
    async exportTests(ids) {
      const folder = await pickFolder()
      if (!folder) return null
      const files = ids.map((id) => exportTest(store, id, folder))
      if (files[0]) shell.showItemInFolder(files[0])
      return folder
    },
    async exportAutomation(target, ids) {
      if (!AUTOMATION_TARGETS.includes(target)) throw new Error('Escolha uma linguagem da lista.')
      const folder = await pickFolder()
      if (!folder) return null
      const result = exportAutomation(store, target, ids, folder)
      shell.showItemInFolder(join(result.dir, 'README.md'))
      return result
    },
    async exportReport(ids) {
      const { canceled, filePath } = await dialog.showSaveDialog(window, {
        title: 'Exportar relatório',
        defaultPath: join(app.getPath('documents'), `relatorio-de-testes-${new Date().toLocaleDateString('sv')}.html`),
        filters: [{ name: 'Página HTML', extensions: ['html'] }],
      })
      if (canceled || !filePath) return null
      writeFileSync(filePath, testReport(store.tests().filter(({ id }) => ids.includes(id)), store.settings().mask, (id) => store.failureImage(id)?.toString('base64') ?? null, new Date(), store.settings().testStyle.keywords, dataNames(store.settings().environments, store.settings().data)))
      shell.showItemInFolder(filePath)
      return filePath
    },
    listMethods: async () => store.methods(),
    saveMethod: async (name, next) => automation.saveMethod(name, next),
    dissolveMethod: async (name) => automation.dissolveMethod(name),
    listScreens: async () => store.siteScreens(),
    saveScreen: async (screen, confirmed) => automation.screens.save(screen, confirmed),
    deleteScreen: async (id, confirmed) => automation.screens.delete(id, confirmed),
    proposeScreens: async () => proposeScreens(store.tests(), store.methods(), store.siteScreens()),
    confirmScreens: async (proposals) => automation.screens.confirm(proposals),
    pageElements: async () => ({ url: screenPath(browser.url), name: screenName(browser.url), elements: await browser.pageElements() }),
    async checkScreen(id) {
      const screen = store.siteScreens().find((item) => item.id === id)
      if (!screen) throw new Error('Esta tela não existe mais.')
      // Em outra página, tudo apareceria como não achado.
      if (browser.url && screen.url && screenPath(browser.url) !== screen.url) throw new Error(`O navegador está em ${screenPath(browser.url)}. Abra ${screen.url} para conferir a tela ${screen.name}.`)
      return automation.screens.checked(id, await browser.checkElements(screen.elements.map(({ selectors }) => selectors)))
    },
    showElement: (selectors) => browser.showElement(selectors),
    listDoubts: async () => store.doubts(),
    async answerDoubt(id, answer) {
      store.answerDoubt(id, answer?.trim() || null)
      return store.doubts()
    },
    async deleteDoubt(id) {
      store.deleteDoubt(id)
      return store.doubts()
    },
    listKnowledge: async () => store.knowledge(),
    async saveKnowledge({ id, title, content }) {
      if (!title.trim() || !content.trim()) throw new Error('Preencha o título e o conteúdo.')
      store.saveKnowledge({ id, title: title.trim(), content })
      return store.knowledge()
    },
    async importKnowledge(dropped) {
      const choose = async () => {
        const { canceled, filePaths } = await dialog.showOpenDialog(window, {
          title: 'Escolha as especificações',
          filters: [{ name: 'Documentos', extensions: DOCUMENTS }],
          properties: ['openFile', 'multiSelections'],
        })
        return canceled ? [] : filePaths
      }
      for (const file of dropped ?? (await choose())) {
        // Um arquivo arrastado não passou pelo filtro da janela de escolha.
        if (!DOCUMENTS.includes(extname(file).slice(1).toLowerCase())) throw new Error(`${basename(file)} não é aceito. Use ${DOCUMENTS.join(', ')}.`)
        // Um contrato de API é resumido, então pode ser maior que um texto que entra inteiro.
        const { size } = statSync(file)
        if (size > 20 * 1024 * 1024) throw new Error(`${basename(file)} passa de 20 MB.`)
        const read = /\.docx$/i.test(file) ? docxToText : /\.pdf$/i.test(file) ? pdfToText : null
        if (read) {
          try {
            store.saveKnowledge({ id: null, title: basename(file), content: await read(readFileSync(file)) })
          } catch (error) {
            throw new Error(`${basename(file)} ${(error as Error).message}`)
          }
          continue
        }
        const content = readText(readFileSync(file))
        if (!content.trim()) throw new Error(`${basename(file)} está vazio.`)
        const api = summarizeOpenApi(content)
        if (!api && size > 2 * 1024 * 1024) throw new Error(`${basename(file)} passa de 2 MB. Divida o arquivo.`)
        store.saveKnowledge({ id: null, ...(api ?? { title: basename(file), content }) })
      }
      return store.knowledge()
    },
    listLessons: async () => store.lessons.list(),
    saveLesson: async (lesson) => store.lessons.save(lesson),
    async deleteLesson(file) {
      store.lessons.remove(file)
      return store.lessons.list()
    },
    async openLessons() {
      mkdirSync(store.lessons.dir, { recursive: true })
      const problem = await shell.openPath(store.lessons.dir)
      if (problem) throw new Error(`Não foi possível abrir a pasta: ${store.lessons.dir}`)
    },
    async deleteKnowledge(id) {
      store.deleteKnowledge(id)
      return store.knowledge()
    },
    connectors: () =>
      Promise.all(
        // Verificar uma assinatura abre o programa dela.
        (store.settings().ideOnly ? [connectors.ide] : Object.values(connectors)).map((connector) =>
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
    async setKey(id, key) {
      if (!SECRET_IDS.includes(id)) throw new Error('Esta conexão não usa chave.')
      vault.set(id, key)
      return savedKeys()
    },
    ideClients: () => registry.status(),
    async connectIde(id) {
      await registry.connect(id)
      const clients = await registry.status()
      const { models } = store.settings()
      const connected = clients.find((item) => item.id === id && item.state === 'conectado')
      // A primeira IDE conectada já fica escolhida.
      if (!models.ide && connected) store.saveSettings({ models: { ...models, ide: connected.client } })
      return clients
    },
    async disconnectIde(id) {
      await registry.disconnect(id)
      const { ideModels } = store.settings()
      const client = id === 'copilot' ? 'vscode' : id
      // O VS Code tem dois formatos: o agente só sai quando nenhum deles está em uso.
      if (ideModels[client]?.model && !(await registry.status()).some((item) => item.client === client && item.state === 'conectado')) {
        writeIdeAgent(client, NO_IDE_MODEL)
        store.saveSettings({ ideModels: { ...ideModels, [client]: NO_IDE_MODEL } })
      }
      return registry.status()
    },
    ideConfig: async () => registry.manual,
    async cancelIdeRequest(id) {
      const request = desk.state.requests.find((item) => item.id === id)
      desk.cancel(id)
      if (request) haltIde(request.client)
    },
    reopenIde: async (id) => desk.reopen(id),
    closeWindow: async () => window.destroy(),
    copyText: async (text) => clipboard.writeText(text),
    getSettings: async () => store.settings(),
    async setSettings(patch) {
      if (patch.endpoints) {
        const entries = Object.entries(patch.endpoints).map(([id, address]) => [id, secureBase(address, false)])
        patch = { ...patch, endpoints: Object.fromEntries(entries) as Settings['endpoints'] }
      }
      patch = checkPreferences(patch)
      if (patch.data) patch = { ...patch, data: checkData(patch.data, '') }
      // Só abrir e fechar um projeto muda qual está aberto.
      const { project: _project, projects: _projects, ...allowed } = patch
      patch = allowed
      if (patch.suites) patch = { ...patch, suites: checkSuites(patch.suites) }
      if (patch.contextLimits) patch = { ...patch, contextLimits: checkLimits(patch.contextLimits) }
      if (patch.ideModels) {
        const before = store.settings().ideModels
        const next = Object.fromEntries(Object.entries(patch.ideModels).map(([client, choice]) => [client, checkIdeModel(choice)]))
        patch = { ...patch, ideModels: next }
        for (const [client, choice] of Object.entries(next)) {
          writeIdeAgent(client, choice)
          // Quem está à escuta continua no modelo antigo: encerra, e o próximo pedido abre o chat com o novo.
          if (modelLabel(client, choice) !== modelLabel(client, before[client] ?? NO_IDE_MODEL)) haltIde(client)
        }
      }
      if (patch.spendLimits) patch = { ...patch, spendLimits: checkSpendLimits(patch.spendLimits) }
      if (patch.prices) patch = { ...patch, prices: checkPrices(patch.prices) }
      const apply = (next: Partial<Settings>): Settings => {
        const saved = applySettings(next)
        if (next.spendLimits || next.prices) automation.limitsChanged()
        return saved
      }
      if (!patch.environments) return apply(patch)
      const environments = checkEnvironments(patch.environments)
      const chosen = patch.environment ?? store.settings().environment
      return apply({ ...patch, environments, environment: environments.some(({ name }) => name === chosen) ? chosen : '' })
    },
    storage: () => storage.view(),
    cleanStorage: async (kind) => storage.clean(kind),
    cleanupPreview: async (days) => storage.previewOf(days),
    cleanOld: async () => storage.cleanOld(),
    unusedSecrets: async () => storage.unusedSecrets(),
    deleteUnusedSecrets: async (keys) => storage.deleteUnusedSecrets(keys),
    noticeSupport: async () => Notification.isSupported(),
    testNotice: async () => notifyPerson({ title: 'Aviso de teste', body: 'Os avisos do SentinelQA aparecem assim.', silent: !store.settings().notices.sound }, null),
    autostart: async () => readAutostart(app, process.platform),
    setAutostart: async (on) => setAutostart(app, process.platform, on === true),
    async diagnostic() {
      const settings = store.settings()
      const [width, height] = window.getContentSize() as [number, number]
      const memory = process.getSystemMemoryInfo()
      return (diagnostic = diagnosticText({
        now: new Date(),
        version: app.getVersion(),
        testVersion: isTestVersion(app.getVersion()),
        beta: (settings.updateChannel || (isTestVersion(app.getVersion()) ? 'beta' : 'estavel')) === 'beta',
        system: `${process.platform} ${process.getSystemVersion()}, ${process.arch}`,
        memory: { total: fileSize(memory.total * 1024), free: fileSize(memory.free * 1024) },
        language: app.getLocale(),
        window: { width, height },
        theme: settings.theme === 'sistema' ? 'sistema' : THEMES.some(({ id }) => id === settings.theme) ? 'padrao' : 'proprio',
        tests: store.tests().length,
        bugs: store.bugs().length,
        connections: await api.connectors(),
        errors: errors.entries(),
      }))
    },
    async saveDiagnostic() {
      const { canceled, filePath } = await dialog.showSaveDialog(window, {
        title: 'Salvar diagnóstico',
        defaultPath: join(app.getPath('documents'), `sentinelqa-diagnostico-${new Date().toLocaleDateString('sv')}.txt`),
        filters: [{ name: 'Texto', extensions: ['txt'] }],
      })
      if (canceled || !filePath) return null
      try {
        writeFileSync(filePath, diagnostic)
      } catch {
        throw new Error('Não foi possível salvar nesta pasta. Escolha outra.')
      }
      shell.showItemInFolder(filePath)
      return filePath
    },
    async logError(message, stack) {
      errors.add('interface', Object.assign(new Error(String(message)), { stack: String(stack) }))
    },
    version: async () => app.getVersion(),
    checkUpdate: () => updater.check(),
    update: () => updater.install(),
    releaseNotes: () => updater.notes(),
  }
  for (const [name, handler] of Object.entries(api)) {
    ipcMain.handle(name, (event, ...args) => {
      // Só a interface do SentinelQA fala com o processo principal, nunca o site testado.
      if (event.sender !== window.webContents) throw new Error('Origem não autorizada.')
      // O erro segue para a tela: aqui ele só é anotado.
      const failed = (error: unknown) => {
        errors.add(name, error)
        throw readable(error)
      }
      try {
        const answer = (handler as (...values: unknown[]) => unknown)(...args)
        return answer instanceof Promise ? answer.catch(failed) : answer
      } catch (error) {
        failed(error)
      }
    })
  }

  window.webContents.on('did-finish-load', () => {
    browser.emitPage()
    emit('project', projects.view)
    emit('versions', versions.view)
    emit('update', updater.state)
    emit('agents', automation.agents)
    emit('recording', recorder().state)
    emit('simulations', browser.simulations)
    emit('networkCondition', browser.networkCondition)
    emit('unseenBugs', store.unseenBugs())
    emit('manual', store.manual.active)
    emit('collection', collected())
    emit('ide', desk.state)
    emit('android', android.state)
  })
  window.webContents.on('render-process-gone', (_event, { reason }) => errors.add('interface', `The renderer process is gone: ${reason}`))
  window.webContents.on('will-prevent-unload', () => emit('closing', true))
  // Aberto pelo sistema ao entrar, ele não toma a tela.
  const quiet = startsQuiet(app, process.platform, process.argv)
  window.once('ready-to-show', () => (quiet ? window.minimize() : window.show()))
  // Sem isto, o Electron sairia antes de fechar as abas abertas no navegador da pessoa.
  let stopping = false
  app.on('will-quit', (event) => stopping && event.preventDefault())
  window.on('closed', () => {
    clearInterval(checking)
    clearInterval(cleaning)
    notices.stop()
    clearTimeout(reading)
    versions.cancel()
    scheduler.stop()
    ide.stop()
    desk.stop()
    automation.close()
    // Antes do banco: um aviso de aba fechada chegaria a uma gravação sem onde ler as preferências.
    void openCapture.stopCapture().catch(() => {})
    browser.view.webContents?.close()
    store.close()
    // O auxiliar não fica aberto no celular. Um cabo solto não pode prender o encerramento.
    stopping = true
    void Promise.race([Promise.all([android.stop(), openBrowsers.disconnectAll()]), new Promise((done) => setTimeout(done, 3000))]).finally(() => {
      stopping = false
      app.quit()
    })
  })

  // Quem volta ao aplicativo pode ter mexido na pasta, e nem todo disco avisa.
  window.on('focus', () => {
    projects.refresh()
    readVersions()
  })
  await browser.start()
  await ide.start()
  const problem = projects.start()
  if (problem) window.webContents.once('did-finish-load', () => emit('notice', { ok: false, text: problem }))
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) await window.loadURL(devUrl)
  else await window.loadFile(join(__dirname, '../renderer/index.html'))
  updater.start()
  scheduler.set(store.settings().schedule)
}

// Sem isto o sistema pausa a página quando outra janela cobre o SentinelQA, e os testes param.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,MacWebContentsOcclusion')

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
      if (process.platform === 'darwin') {
        Menu.setApplicationMenu(macMenu())
        void completePath()
      } else if (app.isPackaged) Menu.setApplicationMenu(null)
      // O Windows só mostra avisos de um aplicativo que ele reconhece pelo atalho instalado (appId do electron-builder).
      if (process.platform === 'win32') app.setAppUserModelId('com.gcarin1.sentinelqa')
      session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
      return createWindow()
    })
    .catch((error: Error) => {
      dialog.showErrorBox('O SentinelQA não conseguiu iniciar', lacksFiles(error) ? `${REINSTALL}\n\n${error.message}` : error.message)
      app.exit(1)
    })
}
