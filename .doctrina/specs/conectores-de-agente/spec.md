# Spec — conectores-de-agente

**Capability:** conectores-de-agente
**Status:** active
**Implementation:** partial — assinatura, API e modelo local; falta teste do Cursor, das APIs e dos modelos locais reais
**Realizes:** SC2
**Last updated:** 2026-12-22
**Version:** 0.6.0
**Risk:** high

## Purpose

Liga o SentinelQA à IA que o usuário já tem. Todos os conectores oferecem a mesma interface às demais áreas, que não sabem qual modelo está em uso.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer conexão com IA por assinatura, API e modelo local.
- O sistema deve guardar chaves de API no cofre de credenciais do sistema operacional.
- O sistema deve permitir que o usuário escolha uma conexão e um modelo para cada tarefa: relatar bug, corrigir teste, criar teste, explorar e só executar.

### Event-driven

- Quando o usuário escolhe a conexão por assinatura Claude ou Cursor, o sistema deve usar o CLI oficial já autenticado na máquina, sem exigir um terminal.
- Quando uma conexão está ativa, o sistema deve permitir a escolha do modelo entre os disponíveis nela.
- Quando o usuário escolhe a conexão por modelo local, o sistema deve conectar ao Ollama ou ao LM Studio.
- Quando o usuário escolhe a conexão por API, o sistema deve conectar à Anthropic ou a um servidor compatível com a API da OpenAI.
- Quando o endereço do servidor muda para outro, o sistema deve apagar a chave guardada para o anterior.
- Quando uma IDE está conectada, o sistema deve oferecê-la no seletor de IA de todas as telas, ao lado das outras conexões.
- Quando o usuário envia um pedido à IDE, o sistema deve entregá-lo ao agente dela que está à escuta e usar a resposta como a de qualquer outra conexão.
- Quando nenhum agente da IDE está à escuta, o sistema deve abrir a IDE com o texto que inicia a escuta e manter o pedido em espera até a resposta ou o cancelamento.
- Quando uma conexão não está pronta, o sistema deve exibi-la desabilitada no seletor com o motivo.
- Quando uma conexão informa o consumo, o sistema deve registrar os tokens de entrada, de saída e reaproveitados do cache informados por ela.
- Quando o agente conversa com a API da Anthropic, o sistema deve marcar o começo fixo do pedido para reaproveitamento entre rodadas.
- Quando uma tarefa não tem escolha própria, o sistema deve usar a conexão e o modelo de sempre.
- Quando o usuário troca a IA na hora de usar, o sistema deve aplicar a troca só àquele pedido.
- Quando a conexão escolhida para uma tarefa não está pronta, o sistema deve informar o motivo e não enviar o pedido.

### State-driven

- Enquanto a opção de usar só a IDE está ligada, o sistema deve exibir somente as IDEs no seletor e não deve iniciar programas de terminal de outras conexões.

### Unwanted-behavior (must-not)

- O sistema não deve ler, armazenar ou transmitir o login ou o token de uma assinatura.
- O sistema não deve devolver uma chave guardada à interface.
- O sistema não deve enviar uma chave por conexão sem criptografia para outro computador.
- O sistema não deve enviar um pedido no chat da IDE sem a confirmação do usuário.
- O sistema não deve guardar no registro de consumo o texto do pedido, a resposta ou a chave.
- O sistema não deve trocar sozinho a conexão ou o modelo escolhido para uma tarefa.
- O sistema não deve trocar a escolha por tarefa ao importar um perfil.

## Acceptance criteria

1. [unverified] Com o Claude Code autenticado na máquina, o usuário envia um pedido e recebe a resposta sem chave de API e sem terminal.
2. [unverified] Com o CLI do Cursor autenticado na máquina, o usuário envia um pedido e recebe a resposta sem chave de API e sem terminal.
3. [verified] O modelo escolhido na interface é o modelo usado na execução. — verified by `test/e2e-ide.test.ts`
4. [verified] Nenhum arquivo do aplicativo contém chave de API em texto puro. — verified by `test/e2e-ide.test.ts`
5. [verified] O código do conector de assinatura não acessa os arquivos de credencial do CLI. — verified by `test/connectors.test.ts`
6. [verified] As conexões por API e modelo local usam o modelo escolhido e mostram o motivo quando falham — verified by `test/api-connectors.test.ts`
7. [verified] Sem cofre no sistema, a chave não é gravada — verified by `test/api-connectors.test.ts`
8. [verified] Trocar de servidor apaga a chave do servidor anterior — verified by `test/e2e-ide.test.ts`
9. [verified] A chave não volta em mensagens de erro nem segue um redirecionamento para outro servidor — verified by `test/api-connectors.test.ts`
10. [verified] O texto de um bug é organizado pela IDE escolhida no seletor — verified by `test/e2e-ide.test.ts`
11. [verified] Um agente do aplicativo conduz o navegador com as decisões da IDE e salva um teste — verified by `test/e2e-ide.test.ts`
12. [verified] Um pedido à IDE pode ser cancelado, e a resposta atrasada é descartada — verified by `test/ide-connector.test.ts`
13. [verified] Com a opção de usar só a IDE, nenhum CLI de assinatura é iniciado — verified by `test/e2e-ide.test.ts`
14. [verified] Cada conexão registra o consumo que informou, e a ausência dele não vira zero — verified by `test/api-connectors.test.ts`, `test/connectors.test.ts`
15. [verified] O pedido à Anthropic leva a marca de cache no fim da parte fixa, e só no agente — verified by `test/api-connectors.test.ts`
16. [verified] Cada tarefa usa a sua escolha, e a sem escolha usa a de sempre — verified by `test/e2e-task-models.test.ts`
17. [verified] Trocar a IA em um pedido não muda a preferência — verified by `test/e2e-task-models.test.ts`
18. [verified] Conexão indisponível e uso só da IDE recusam com o motivo, sem enviar a outra IA — verified by `test/task-models.test.ts`
19. [verified] O perfil não leva nem troca a escolha por tarefa — verified by `test/task-models.test.ts`

## Maturity

**MVP (committed):**

- Primeiro Claude e Cursor por assinatura; depois API, Ollama e LM Studio.

**Future (aspirational, not committed):**

- Outros CLIs com assinatura.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
