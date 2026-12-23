import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { HelperFiles } from './android/helper'

/** Falta um arquivo da própria instalação: apagado por uma desinstalação ou por um antivírus. */
export const lacksFiles = (error: Error): boolean =>
  ['ENOENT', 'MODULE_NOT_FOUND'].includes((error as NodeJS.ErrnoException).code ?? '') && /app\.asar/.test(error.message)

export const REINSTALL = 'A instalação do SentinelQA está incompleta: faltam arquivos dela neste computador. Feche o SentinelQA e instale de novo. Os seus testes, bugs e configurações continuam guardados.'

/** O adb precisa de arquivos de verdade, fora do pacote do aplicativo. Só são lidos ao conectar um celular. */
export function helperFiles(from: string): HelperFiles {
  const require = createRequire(from)
  try {
    const manifest = require.resolve('appium-uiautomator2-server/package.json')
    const { version } = require(manifest) as { version: string }
    const folder = join(dirname(manifest).replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked'), 'apks')
    return { version, server: join(folder, `appium-uiautomator2-server-v${version}.apk`), test: join(folder, 'appium-uiautomator2-server-debug-androidTest.apk') }
  } catch (error) {
    throw lacksFiles(error as Error) ? new Error(REINSTALL) : error
  }
}
