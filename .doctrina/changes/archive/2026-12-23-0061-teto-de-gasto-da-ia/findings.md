# Findings — 0061-teto-de-gasto-da-ia

- **Reviewer:** subagente revisor, somente leitura

## Findings

- perda de dados: fechar o aplicativo com um agente ligado apagava o gasto dele; agora cada resposta entra em um livro de gastos na hora, e a execução interrompida vai para o histórico.
- perda de dados: na virada do mês, o gasto de dezembro contava em janeiro; o livro guarda a data de cada resposta, e o agente parado no mês segue sozinho.
- segurança: limites e preços iam no perfil exportado; saíram dele.
- correção: pedidos interrompidos sumiam da conta; agora aparecem como custo desconhecido.
- correção: a correção por IA conferia o limite só antes de reproduzir o teste; confere de novo antes do pedido.
- correção: aumentar o limite usava uma medida antiga; o gasto é medido antes de validar.
- clareza: textos do preço, do limite máximo e do modelo local corrigidos.
- limite conhecido: cada agente em andamento pode passar do teto pelo custo de uma rodada, porque o custo só chega com a resposta.
