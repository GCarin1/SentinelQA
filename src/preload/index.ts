import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Api, Bridge, Events } from '../shared/types'

// A lista fecha a ponte: a interface só alcança estes canais.
const METHODS = [
  'navigate', 'goBack', 'goForward', 'reload', 'setBounds', 'focusSite', 'setViewport', 'setInspecting', 'clearLogs',
  'startRecording', 'startOpenRecording', 'startAppRecording', 'takeRecording', 'pickElement', 'recordCheck', 'undoRecording', 'finishRecording', 'discardRecording',
  'requestDetail', 'reportRequest', 'copyCurl', 'exportHar', 'testFromRequest', 'setSimulations', 'setNetworkCondition', 'checkAccessibility', 'highlight', 'reportAccessibility', 'discardDraft', 'saveBug', 'setCollecting', 'collectDraft', 'openCollected', 'dropCollected', 'createCollected', 'mergeBugs', 'splitBug', 'listBugs', 'seeBugs', 'changeBugs', 'bugThumb', 'exportBugs', 'exportTests', 'exportAutomation', 'addTags', 'updateBug', 'deleteBugs', 'setReporting', 'dropApiCall', 'reportApiCapture', 'endApiCapture', 'changeValue', 'endValueChange', 'reportMeasures', 'saveTest', 'readContract', 'createContractTests', 'bugImage', 'replaceBugImage', 'replaceDraftImage',
  'exportMarkdown', 'exportObsidian', 'sendBug', 'checkLinks', 'keepOpen', 'openLink', 'jiraProjects', 'jiraTypes', 'boards', 'boardPlaces', 'chooseVault',
  'history', 'exportProfile', 'importProfile', 'askDraft', 'askBug', 'browsers', 'browserProfiles', 'openBrowserProfile', 'clearBrowserProfile', 'openBrowsers', 'connectBrowser', 'disconnectBrowser', 'copyInspectAddress', 'downloadBrowser', 'displays', 'startAgent', 'instructAgent',
  'concludeAgent', 'resumeAgent', 'releaseAgentLimit', 'continueAgent', 'spending', 'stopAgent', 'removeAgent', 'projectDefaults', 'chooseProjectPlace', 'createProject', 'openProject', 'closeProject', 'revealProject', 'projectCode', 'setProjectLogin', 'keepProjectCode', 'regenerateProjectCode', 'checkVersions', 'refreshVersions', 'installGit', 'startVersions', 'setVersionsAuthor', 'listChanges', 'saveVersion', 'discardChanges', 'listDiscarded', 'restoreDiscarded', 'syncVersions', 'bringBranch', 'concludeJoining', 'giveUpJoining', 'cancelVersions', 'listIncoming', 'listOutgoing', 'listVersions', 'versionChanges', 'listBranches', 'branchChanges', 'createBranch', 'switchBranch', 'linkBranch', 'openNewRepository', 'previewPublish', 'publishProject', 'requestReview', 'testLineage', 'compareTestVersion', 'restoreTestVersion', 'listTests', 'testHistory', 'failureImage', 'failureVideo', 'hasFailureVideo', 'saveVideo', 'hasVideoRecorder', 'downloadVideoRecorder', 'reportTest', 'reportProblem', 'checkSecurity', 'testSecurity', 'recordTag', 'testTag', 'reportTag', 'reportSecurity', 'acceptProblem', 'rejectProblem', 'runTest', 'startDebug', 'debugStep', 'pauseDebug', 'stopDebug', 'runTests', 'setTags', 'moveTests', 'setSession', 'setCovers', 'screenChanges', 'approveScreen', 'duplicateTest', 'exportReport', 'stopTest', 'stopTests', 'renameTest', 'setTestSecret', 'deleteTest', 'deleteTests',
  'proposeRepair', 'applyRepair', 'listManual', 'saveScript', 'deleteScript', 'startScript', 'startSession', 'setManualResult', 'addManualNote', 'removeManualNote', 'finishManual', 'deleteManual', 'reportManual', 'manualImage', 'manualText', 'exportManual', 'explainFailure', 'stopExplaining', 'setCause', 'exportTest', 'listMethods', 'saveMethod', 'dissolveMethod', 'listScreens', 'saveScreen', 'deleteScreen', 'proposeScreens', 'confirmScreens', 'pageElements', 'checkScreen', 'showElement', 'listDoubts', 'answerDoubt', 'deleteDoubt',
  'listKnowledge', 'saveKnowledge', 'importKnowledge', 'deleteKnowledge', 'listLessons', 'saveLesson', 'deleteLesson', 'openLessons',
  'connectors', 'savedKeys', 'setKey', 'ideClients', 'connectIde', 'disconnectIde', 'ideConfig', 'cancelIdeRequest',
  'androidWatch', 'androidDownload', 'androidTerms', 'androidSelect', 'emulatorInstall', 'emulatorCancel', 'emulatorTurnOn', 'emulatorTurnOff', 'emulatorRemove', 'emulatorFeatures', 'androidApps', 'androidInstall', 'androidOpen', 'androidClear', 'androidRemoveHelper', 'androidInput', 'androidInspect', 'androidAccessibility', 'androidReportIssue', 'androidReport', 'androidDismissCrash', 'androidNetworkStart', 'androidNetworkStop', 'androidNetworkChoose', 'androidNetworkClear', 'androidRequest', 'androidTagsStart', 'androidTagsStop', 'androidTagsClear', 'androidCopyCurl', 'androidExportHar', 'androidNetworkConfig', 'androidDraftCalls', 'androidReopen',
  'androidStartMap', 'androidStopMap', 'androidMapNow', 'androidScreenImage', 'androidRenameScreen', 'androidRemoveScreen', 'androidSaveMap',
  'reopenIde', 'copyText', 'closeWindow', 'getSettings', 'setSettings', 'version', 'checkUpdate', 'update', 'releaseNotes',
  'storage', 'cleanStorage', 'cleanupPreview', 'cleanOld', 'unusedSecrets', 'deleteUnusedSecrets', 'failureCleaned', 'noticeSupport', 'testNotice', 'autostart', 'setAutostart', 'diagnostic', 'saveDiagnostic', 'logError',
] as const satisfies (keyof Api)[]

// O compilador acusa aqui qualquer pedido da interface que faltar na lista.
type Missing = Exclude<keyof Api, (typeof METHODS)[number]>
const complete: [Missing] extends [never] ? true : Missing = true
void complete

const bridge = Object.fromEntries(
  METHODS.map((name) => [name, (...args: unknown[]) => ipcRenderer.invoke(name, ...args)]),
)

/** Estados enviados quando a página carrega. A interface pode começar a escutar depois, e ficaria sem eles até a próxima mudança. */
const STATES = ['page', 'project', 'versions', 'update', 'agents', 'recording', 'simulations', 'networkCondition', 'unseenBugs', 'manual', 'collection', 'ide', 'android', 'androidNetwork', 'tags', 'androidTags'] satisfies (keyof Events)[]
const latest = new Map<string, unknown>()
for (const state of STATES) ipcRenderer.on(`event:${state}`, (_event, payload) => latest.set(state, payload))

const on: Bridge['on'] = (event, listener) => {
  if (latest.has(event)) listener(latest.get(event) as Parameters<typeof listener>[0])
  const handler = (_event: unknown, payload: Parameters<typeof listener>[0]) => listener(payload)
  ipcRenderer.on(`event:${event}`, handler)
  return () => void ipcRenderer.off(`event:${event}`, handler)
}

contextBridge.exposeInMainWorld('sentinel', { ...bridge, on, pathOf: (file: File) => webUtils.getPathForFile(file) })
