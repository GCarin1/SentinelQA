import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire, stripTypeScriptTypes } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createPackageWithOptions } from '@electron/asar'
import { afterAll, expect, it } from 'vitest'
import { helperFiles, lacksFiles, REINSTALL } from '../src/main/installed'

const folder = mkdtempSync(join(tmpdir(), 'instalado-'))
afterAll(() => rmSync(folder, { recursive: true, force: true }))

it('encontra o auxiliar do Android na instalação inteira', () => {
  const { server, test } = helperFiles(resolve('src/main/index.ts'))
  expect([server, test].map(existsSync)).toEqual([true, true])
})

it('uma instalação sem os arquivos de fora do pacote pede para instalar de novo', async () => {
  const source = join(folder, 'origem')
  const manifest = join('node_modules', 'appium-uiautomator2-server', 'package.json')
  mkdirSync(dirname(join(source, manifest)), { recursive: true })
  copyFileSync(resolve(manifest), join(source, manifest))
  writeFileSync(join(source, 'installed.mjs'), stripTypeScriptTypes(readFileSync('src/main/installed.ts', 'utf8')))
  writeFileSync(join(source, 'main.mjs'), "import { helperFiles } from './installed.mjs'\nimport { fileURLToPath } from 'node:url'\ntry { console.log(helperFiles(fileURLToPath(import.meta.url)).version) } catch (error) { console.log(error.message) }")
  const packed = join(folder, 'app.asar')
  await createPackageWithOptions(source, packed, { unpackDir: 'node_modules/**' })
  // O mesmo leitor de pacotes do aplicativo instalado.
  const electron = createRequire(import.meta.url)('electron') as unknown as string
  const run = () => execFileSync(electron, [join(packed, 'main.mjs')], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' }).trim()
  expect(run()).toMatch(/^\d+\.\d+/)
  rmSync(`${packed}.unpacked`, { recursive: true })
  expect(run()).toBe(REINSTALL)
})

it('só um arquivo da própria instalação leva ao pedido de instalar de novo', () => {
  const missing = (path: string) => Object.assign(new Error(`ENOENT: no such file or directory, open '${path}'`), { code: 'ENOENT' })
  expect(lacksFiles(missing('C:\\Users\\a\\AppData\\Local\\Programs\\SentinelQA\\resources\\app.asar.unpacked\\node_modules\\x\\package.json'))).toBe(true)
  expect(lacksFiles(missing('C:\\Users\\a\\testes\\package.json'))).toBe(false)
  expect(lacksFiles(new Error('app.asar'))).toBe(false)
})
