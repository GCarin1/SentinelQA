import { describe, expect, it } from 'vitest'
import { buildPrompt, parseBugText } from '../src/main/agents/organize'
import { bugToMarkdown } from '../src/shared/markdown'
import { MASK, maskBody, maskEvidence, maskText } from '../src/shared/mask'
import { bug, evidence, SECRETS } from './fixtures'

describe('mascaramento', () => {
  it('retira cada segredo da exportação e do pedido à IA', () => {
    for (const output of [bugToMarkdown(bug, true), buildPrompt('cliente ana@empresa.com', evidence, true)]) {
      for (const secret of SECRETS) expect(output).not.toContain(secret)
      expect(output).toContain(MASK)
    }
  })

  it('mantém tudo quando o usuário desliga a opção', () => {
    const output = bugToMarkdown(bug, false)
    for (const secret of SECRETS) expect(output).toContain(secret)
  })

  it('preserva o que não é sensível e não altera a evidência original', () => {
    const before = structuredClone(evidence)
    const masked = maskEvidence(evidence)
    expect(evidence).toEqual(before)
    expect(masked.request?.requestBody).toContain('"valor": 10')
    expect(masked.request?.status).toBe(500)
    expect(masked.pageUrl).toContain('aba=2')
  })

  it('cobre JSON cortado, formulário e texto solto', () => {
    expect(maskBody('{"senha":"duas palavras","itens":[{"a":')).not.toContain('palavras')
    expect(maskBody('usuario=ana&senha=s3nh4&ok=1')).toBe(`usuario=ana&senha=${MASK}&ok=1`)
    expect(maskText('token: abcdef')).toBe(`token: ${MASK}`)
    expect(maskText('botão de salvar desalinhado')).toBe('botão de salvar desalinhado')
  })
})

describe('markdown', () => {
  it('traz descrição, dados técnicos e capturas', () => {
    const output = bugToMarkdown(bug, false)
    for (const part of ['# Pagamento falha', 'Severidade: Alta', '390 x 844', 'Método: POST', 'Status: 500', '![Página](pagina.png)']) {
      expect(output).toContain(part)
    }
  })

  it('não deixa crases do conteúdo fecharem o bloco de código', () => {
    const tricky = structuredClone(bug)
    tricky.evidence.request!.responseBody = 'antes\n```\n# título falso'
    expect(bugToMarkdown(tricky, false)).toContain('````\nantes')
  })
})

describe('resposta da IA', () => {
  const answer = { title: 'T', description: 'D', severity: 'alta' }
  it('aceita JSON puro ou cercado por texto', () => {
    expect(parseBugText(JSON.stringify(answer))).toEqual(answer)
    expect(parseBugText('Segue:\n```json\n' + JSON.stringify(answer) + '\n```')).toEqual(answer)
  })
  it('recusa resposta sem os campos e corrige severidade desconhecida', () => {
    expect(() => parseBugText('não sei')).toThrow('formato')
    expect(() => parseBugText('{"title":""}')).toThrow('título')
    expect(parseBugText('{"title":"T","description":"D","severity":"urgente"}').severity).toBe('media')
  })
})
