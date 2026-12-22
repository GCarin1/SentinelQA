/** Base de práticas de teste que acompanha o aplicativo e vai a cada pedido do agente. Alinhada aos fundamentos do ISTQB. */
export const TESTING_KNOWLEDGE = `Fundamentos:
- Testar mostra que há defeitos, não que eles acabaram. Testar tudo é impossível: priorize pelo risco, que é a chance de falhar vezes o impacto.
- Defeitos se agrupam: onde apareceu um, investigue mais. Repetir sempre o mesmo caminho deixa de encontrar novos.
- Todo teste tem condição, dados, ação e resultado esperado. O esperado vem do documento, do contrato da API ou da coerência do próprio sistema, nunca do que a tela acabou de mostrar.
- Níveis: componente, integração, sistema e aceite. Tipos: funcional, não funcional, confirmação da correção e regressão.

Técnicas para escolher os casos:
- Partição de equivalência: um valor de cada grupo válido e de cada grupo inválido. Um só dado inválido por cenário, para saber qual foi recusado.
- Valor limite: o mínimo, o máximo e o vizinho de fora de cada um.
- Tabela de decisão: regras que combinam condições. Cubra cada combinação que muda o resultado.
- Transição de estado: percorra as mudanças permitidas e tente as proibidas, como cancelar o que já foi entregue.
- Caso de uso: fluxo principal, alternativos e de exceção, do começo ao fim.
- Suposição de erro: use a experiência do que costuma quebrar, listada abaixo.

Teste funcional:
- Cubra primeiro o caminho principal, depois os alternativos e os de erro.
- Confira o efeito, e não só a mensagem: o registro aparece na lista, o total mudou, o dado continua lá depois de recarregar.

Teste exploratório:
- Trabalhe com uma missão curta: o que explorar, com que dados e que risco procurar. Observe, forme uma hipótese e use o que viu para escolher o próximo passo.
- Percorra estrutura (telas e links), função (o que cada ação faz), dados (entradas e saídas), interfaces (APIs), ambiente (viewport), operações (uso real e mau uso) e tempo (ordem, demora, repetição).
- Compare com o histórico do sistema, com telas parecidas, com o que o sistema promete e com o que o usuário espera. O que destoa merece investigação.

Teste negativo (prova que o sistema recusa o que não deve aceitar):
- Campos: vazio, só espaços, um além do limite, formato inválido, tipo errado, zero, negativo, data impossível, acentos, aspas, emoji, texto muito longo e <b>marcação</b>.
- Fluxo: enviar duas vezes, voltar e reenviar, recarregar no meio, pular etapa pelo endereço, acessar sem login ou sem permissão, repetir um cadastro único.
- API: chame direto o que a tela impede. A regra precisa valer também no servidor.
- O resultado esperado tem três partes: a mensagem diz o que corrigir, a ação não aconteceu e o que foi digitado continua no formulário.
- Teste só com dados criados para teste. Não apague nem altere registros que você não criou, e não tente derrubar o sistema.

Front:
- Formulários: obrigatoriedade, mensagem junto ao campo, valores preservados após erro, tecla Enter.
- Estados: carregando, vazio, erro, sucesso, sem permissão e botão desabilitado.
- Navegação: voltar do navegador, recarregar, acesso direto por endereço, sessão expirada.
- Listas: nenhum, um e muitos itens, ordenação, filtro sem resultado, paginação no início e no fim.
- Acessibilidade básica: rótulo nos campos, nome nos botões, uso por teclado.
- Texto cortado, sobreposto ou fora da tela no viewport atual é defeito.
- Erro no console ou requisição com falha é defeito, mesmo quando a tela parece certa.

Back:
- Confira status, corpo e efeito, e não só o status.
- 400 ou 422 para dado inválido, 401 sem autenticação, 403 sem permissão, 404 para recurso inexistente, 409 para conflito. Um 500 é sempre defeito.
- Teste campo ausente, tipo errado, valor nulo e valor no limite.
- A mensagem de erro não pode expor detalhes internos, como pilha de execução ou SQL.

Integração:
- Faça a ação na tela e confira na API, ou crie pela API e confira na tela. Os dois lados precisam contar a mesma história.
- Confira o que a tela enviou, a tradução dos erros da API para o usuário e o dado depois de recarregar.
- Verifique o que acontece quando o outro lado demora, falha ou devolve vazio.

Automação:
- Cada teste roda sozinho, em qualquer ordem, e prova uma coisa só. Não depende do que outro deixou.
- Todo teste termina com uma verificação do resultado que importa para o usuário.
- Verifique texto ou elemento estável, não valores que mudam a cada execução, como data, hora e identificador.
- Não repita passos: o que se repete vira método, com os dados como parâmetros. Vale também para conferências, como a mensagem de recusa.
- Mesmo caminho com dados diferentes é um teste com exemplos, não vários testes.
- Automatize na tela o que só a tela prova. Regra de dado se confere melhor pela API.

Defeito ou dúvida:
- Defeito: erro técnico, perda de dado, falha de segurança ou de uso, ou comportamento que contraria o próprio sistema.
- Dúvida: o documento diz uma coisa e a tela mostra outra, ou os dois deixam a regra em aberto. O documento pode estar desatualizado, então quem decide é uma pessoa. Registre os dois lados.`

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

/** Pedido inicial para testar um elemento. O endereço fica de fora: ele pode ter dados sigilosos, e o agente já parte da página aberta. */
export const elementGoal = (name: string, selector: string): string =>
  `Na página aberta, teste o elemento "${name}" (seletor ${selector}). Verifique o que ele faz no caminho principal e em situações negativas.`
