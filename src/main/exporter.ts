import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { bugToMarkdown } from '../shared/markdown'
import { toGherkin, toPlaywright, withoutSecrets } from '../shared/steps'
import type { Store } from './store'

export function slug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50)
      .replace(/-$/, '') || 'bug'
  )
}

/** Grava uma pasta nova com o Markdown e as capturas. Nunca sobrescreve uma exportação anterior. */
export function exportBug(store: Store, id: number, targetDir: string, mask: boolean): string {
  const bug = store.bug(id)
  // O título vira nome de pasta, então também precisa respeitar o mascaramento.
  const markdown = bugToMarkdown(bug, mask)
  const title = markdown.slice(2, markdown.indexOf('\n'))
  const base = `bug-${String(id).padStart(4, '0')}-${slug(title)}`
  let dir = join(targetDir, base)
  for (let n = 2; existsSync(dir); n++) dir = join(targetDir, `${base}-${n}`)
  mkdirSync(dir)
  for (const image of bug.images) writeFileSync(join(dir, image.name), store.image(id, image.name))
  const file = join(dir, 'bug.md')
  writeFileSync(file, markdown)
  return file
}

/** Grava o Gherkin e o código Playwright do teste, sem as senhas. */
export function exportTest(store: Store, id: number, targetDir: string): string {
  const test = store.test(id)
  const safe = { ...test, steps: withoutSecrets(test.steps) }
  const base = `teste-${String(id).padStart(4, '0')}-${slug(test.name)}`
  let name = base
  for (let n = 2; existsSync(join(targetDir, `${name}.feature`)) || existsSync(join(targetDir, `${name}.spec.ts`)); n++) {
    name = `${base}-${n}`
  }
  const file = join(targetDir, `${name}.feature`)
  writeFileSync(file, toGherkin(safe))
  writeFileSync(join(targetDir, `${name}.spec.ts`), toPlaywright(safe))
  return file
}
