import { existsSync } from 'node:fs'

/** Chromium já instalado na máquina, para os testes que abrem um navegador próprio. */
export const chrome = [process.env['SENTINELQA_CHROME'], '/opt/pw-browsers/chromium'].find((path) => path && existsSync(path))
export const launchOptions = chrome ? { executablePath: chrome } : { channel: 'chrome' }
