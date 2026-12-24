import type { TitleField } from './bug-template'
import { environmentOf, type Environment } from './environments'
import type { Evidence } from './types'

/** O que o relato sabe sobre onde o bug apareceu. */
export function titleValues({ pageUrl, pageTitle, test, app }: Evidence, { environments, environment }: { environments: Environment[]; environment: string }, project: string): Record<TitleField, string> {
  const path = URL.canParse(pageUrl) ? new URL(pageUrl).pathname : ''
  return {
    ambiente: test?.environment || environmentOf(pageUrl, environments, environment)?.name || '',
    página: app ? (app.activity.split('.').at(-1) ?? '') : pageTitle || (path === '/' ? '' : path),
    projeto: project,
  }
}
