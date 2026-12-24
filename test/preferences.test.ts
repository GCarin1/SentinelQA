import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { checkEnvironments } from '../src/shared/environments'
import { checkPreferences, DEFAULT_PREFERENCES, LOCAL_PREFERENCES } from '../src/shared/preferences'

const newStore = () => new Store(mkdtempSync(join(tmpdir(), 'preferencias-')))

it('aceita os padrões e recusa o que não está nas listas', () => {
  expect(checkPreferences(DEFAULT_PREFERENCES)).toEqual(DEFAULT_PREFERENCES)
  expect(() => checkPreferences({ stepWait: 7 })).toThrow('Espera em cada passo: escolha uma das opções da lista.')
  expect(() => checkPreferences({ retries: 9 })).toThrow('Repetição')
  expect(() => checkPreferences({ goals: { pass: 95, unstable: 4 } })).toThrow('Testes instáveis')
  expect(checkPreferences({ agentLimits: { words: [' Excluir ', 'Excluir', ''], sites: [] } }).agentLimits.words).toEqual(['Excluir'])
  expect(checkPreferences({ testStyle: { keywords: 'en', tags: ['Regressão', 'web app'], nameRule: ' verbo ' } }).testStyle).toEqual({ keywords: 'en', tags: ['regressão', 'web', 'app'], nameRule: 'verbo' })
})

it('o ambiente guarda a cor e as esperas próprias só quando foram escolhidas', () => {
  const place = { name: 'Homologação', site: 'https://hml.app.test', api: '', data: [] }
  expect(checkEnvironments([place])).toEqual([place])
  expect(checkEnvironments([{ ...place, color: 'ambar', stepWait: 15 }])).toEqual([{ ...place, color: 'ambar', stepWait: 15 }])
  expect(() => checkEnvironments([{ ...place, color: 'neon' as never }])).toThrow('Homologação: escolha uma cor da lista.')
})

it('o perfil leva as opções de escrita e deixa as que só valem neste computador', () => {
  const [source, target] = [newStore(), newStore()]
  source.saveSettings({ stepWait: 15, retries: 2, cleanup: 30, startPage: 'bugs', agentLimits: { words: [], sites: ['a.test'] } })
  target.saveSettings({ agentLimits: { words: ['Excluir'], sites: [] } })
  const { settings } = importProfile(target, exportProfile(source))
  expect(settings).toMatchObject({ stepWait: 15, retries: 2 })
  for (const key of LOCAL_PREFERENCES) expect(settings).not.toHaveProperty(key)
  source.close()
  target.close()
})
