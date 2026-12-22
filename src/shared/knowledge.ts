/** Base de práticas de teste que acompanha o aplicativo e vai a cada pedido do agente. */
export const TESTING_KNOWLEDGE = `Interface:
- Cubra primeiro o caminho principal, depois os alternativos e os de erro.
- Campos: vazio, só espaços, limite mínimo e máximo, um além do limite, formato inválido, acentos e caracteres especiais.
- Formulários: obrigatoriedade, mensagem junto ao campo, valores preservados após erro, envio duplicado, tecla Enter.
- Estados: carregando, vazio, erro, sucesso e sem permissão.
- Navegação: voltar do navegador, recarregar, acesso direto por endereço, sessão expirada.
- Listas: nenhum, um e muitos itens, ordenação, filtro sem resultado, paginação no início e no fim.
- Acessibilidade básica: rótulo nos campos, nome nos botões, uso por teclado.
- Texto cortado, sobreposto ou fora da tela no viewport atual é defeito.
- Erro no console ou requisição com falha é defeito, mesmo quando a tela parece certa.

API:
- Confira status, corpo e efeito, e não só o status.
- 400 ou 422 para dado inválido, 401 sem autenticação, 403 sem permissão, 404 para recurso inexistente, 409 para conflito. Um 500 é sempre defeito.
- Teste campo ausente, tipo errado, valor nulo e valor no limite.
- A mensagem de erro não pode expor detalhes internos, como pilha de execução ou SQL.

Verificações:
- Todo teste termina com uma verificação do resultado que importa para o usuário.
- Verifique texto ou elemento estável, não valores que mudam a cada execução, como data, hora e identificador.
- O que contraria a especificação é defeito. O que a especificação não cobre é dúvida, não defeito.`

export interface KnowledgeDoc {
  id: number
  title: string
  content: string
}

const LIMIT = 40_000

const words = (text: string) =>
  new Set(
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .match(/[a-z0-9]{4,}/g) ?? [],
  )

/** Junta as especificações. Quando não cabem, ficam os trechos com mais palavras em comum com o pedido. */
export function selectKnowledge(docs: KnowledgeDoc[], goal: string, limit = LIMIT): string {
  const whole = docs.map((doc) => `# ${doc.title}\n${doc.content}`).join('\n\n')
  if (whole.length <= limit) return whole
  const wanted = words(goal)
  const chunks = docs.flatMap((doc) =>
    split(doc.content).map((text) => ({ text: `# ${doc.title}\n${text}`, score: [...words(text)].filter((word) => wanted.has(word)).length })),
  )
  const kept = new Set<(typeof chunks)[number]>()
  let size = 0
  for (const chunk of [...chunks].sort((a, b) => b.score - a.score)) {
    if (size + chunk.text.length > limit) continue
    kept.add(chunk)
    size += chunk.text.length + 2
  }
  // A ordem original ajuda a leitura.
  return chunks.filter((chunk) => kept.has(chunk)).map(({ text }) => text).join('\n\n')
}

function split(content: string): string[] {
  const out: string[] = []
  for (const paragraph of content.split(/\n\s*\n/)) {
    const last = out.at(-1)
    if (last !== undefined && last.length + paragraph.length < 1500) out[out.length - 1] = `${last}\n\n${paragraph}`
    else for (let at = 0; at < paragraph.length || at === 0; at += 3000) out.push(paragraph.slice(at, at + 3000))
  }
  return out
}
