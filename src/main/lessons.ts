import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { Lesson, LessonText } from '../shared/lessons'

const MAX_FILE = 200_000
const MAX_TITLE = 120
const MAX_LEARNED = 1_500

const sign = (title: string, content: string) => createHash('sha256').update(`${title}\n${content}`).digest('hex').slice(0, 16)
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()

/**
 * O que o agente aprendeu, em uma pasta de arquivos Markdown que a pessoa pode editar aqui ou em qualquer editor.
 * A conferência gravada no arquivo mostra se alguém mexeu no texto: a partir daí ele é da pessoa, e o agente não o altera.
 */
export class Lessons {
  constructor(readonly dir: string) {}

  list(): Lesson[] {
    if (!existsSync(this.dir)) return []
    return readdirSync(this.dir, { withFileTypes: true })
      .filter((item) => item.isFile() && /\.(md|txt)$/i.test(item.name))
      .flatMap(({ name }) => this.read(name) ?? [])
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
  }

  private read(file: string): Lesson | null {
    const path = join(this.dir, file)
    // Um arquivo que a pessoa apagou ou mantém aberto não pode parar o agente.
    try {
      if (statSync(path).size > MAX_FILE) return null
      const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
      const head = /^---\n([\s\S]*?)\n---\n?/.exec(text)
      const field = (name: string) => new RegExp(`^${name}: *(.*)$`, 'm').exec(head?.[1] ?? '')?.[1]?.trim() ?? ''
      const body = (head ? text.slice(head[0].length) : text).trim()
      const heading = /^# +(.+)(?:\n|$)/.exec(body)
      const title = heading?.[1]?.trim() || basename(file, extname(file))
      const content = (heading ? body.slice(heading[0].length) : body).trim()
      if (!content) return null
      const untouched = field('origem') === 'agente' && field('conferencia') === sign(title, content)
      return { file, title, content, origin: untouched ? 'agente' : 'pessoa', place: field('sistema') }
    } catch {
      return null
    }
  }

  private path(file: string): string {
    if (basename(file) !== file || !/^[^\\/:]+\.(md|txt)$/i.test(file)) throw new Error('Nome de arquivo inválido.')
    return join(this.dir, file)
  }

  private write(file: string | null, { title, content }: LessonText, origin: Lesson['origin'], place: string): string {
    mkdirSync(this.dir, { recursive: true })
    const base = plain(title).replaceAll(' ', '-').slice(0, 60) || 'aprendizado'
    let name = file ?? `${base}.md`
    for (let count = 2; file === null && existsSync(join(this.dir, name)); count++) name = `${base}-${count}.md`
    const head = [`origem: ${origin}`, ...(place ? [`sistema: ${place}`] : []), ...(origin === 'agente' ? [`conferencia: ${sign(title, content)}`] : [])]
    writeFileSync(this.path(name), `---\n${head.join('\n')}\n---\n# ${title}\n\n${content}\n`)
    return name
  }

  /** O que a pessoa escreve vale como dela, mesmo quando corrige uma anotação do agente. */
  save({ file, title, content }: LessonText & { file: string | null }): string {
    const text = { title: title.replace(/\s+/g, ' ').trim(), content: content.replace(/\r\n?/g, '\n').trim() }
    if (!text.title || !text.content) throw new Error('Dê um título e escreva o conteúdo.')
    const old = this.list().find((item) => item.file === file)
    if (old && old.title === text.title && old.content === text.content) return old.file
    return this.write(old ? file : null, text, 'pessoa', old?.place ?? '')
  }

  remove(file: string): void {
    rmSync(this.path(file), { force: true })
  }

  /** Guarda uma anotação do agente. O mesmo título atualiza a anterior, menos a que a pessoa escreveu ou corrigiu. */
  learn({ title, content }: LessonText, place: string): 'nova' | 'atualizada' | 'igual' | 'da-pessoa' {
    // Um título dentro do texto se passaria por outra anotação.
    const text = { title: title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE).trim(), content: content.replace(/\r\n?/g, '\n').replace(/^#+ */gm, '').trim().slice(0, MAX_LEARNED).trim() }
    if (!text.title || !text.content) throw new Error('A anotação precisa de título e texto.')
    const old = this.list().find((item) => plain(item.title) === plain(text.title))
    if (old?.origin === 'pessoa') return 'da-pessoa'
    if (old && plain(old.content) === plain(text.content)) return 'igual'
    this.write(old?.file ?? null, text, 'agente', place)
    return old ? 'atualizada' : 'nova'
  }
}
