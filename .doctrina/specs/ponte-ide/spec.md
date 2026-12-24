# Spec — ponte-ide

**Capability:** ponte-ide
**Status:** active
**Implementation:** partial — provado com cliente MCP e Claude Code; falta uso no Cursor e no VS Code reais
**Realizes:** SC2
**Depends on:** navegador, captura-de-bugs, testes
**Last updated:** 2026-12-22
**Version:** 0.9.1

## Purpose

Servidor MCP que dá ao modo agente do VS Code, do Cursor ou do Claude Code acesso às ferramentas do SentinelQA, para quem só tem a IA da IDE.

## Requirements (EARS)

### Ubiquitous

- O sistema deve expor navegador, bugs e testes como ferramentas de um servidor MCP local.
- O sistema deve informar à IDE que os resultados das ferramentas podem ser grandes, para ela não os trocar por um arquivo.

### Event-driven

- Quando o agente da IDE entra em escuta, o sistema deve entregar a ele o próximo pedido do aplicativo e encerrar a escuta depois de 5 minutos sem pedido.
- Quando o usuário conecta uma IDE pela interface, o sistema deve registrar o servidor MCP na configuração dessa IDE, sem exigir um terminal.
- Quando o agente da IDE responde a um pedido, o sistema deve exibir o resultado na tela em que o pedido foi feito.
- Quando a IDE abre um navegador, o sistema deve mostrá-lo entre os agentes e permitir que o usuário oriente ou interrompa.
- Quando a IDE se desconecta com um pedido em andamento, o sistema deve devolver o pedido à espera e fechar o navegador dela.
- Quando o agente da IDE consulta as especificações, o sistema deve informar também os métodos existentes e aceitar o uso deles.
- Quando o agente da IDE simula uma API ou informa as regras conferidas, o sistema deve tratar o pedido como o do agente do aplicativo.
- Quando há mais de uma IDE conectada, o sistema deve permitir escolher qual delas recebe o pedido.
- Quando o usuário interrompe um agente ou cancela um pedido respondido por uma IDE, o sistema deve encerrar a escuta dela, a menos que outro agente ou pedido ainda dependa da mesma IDE.
- Quando o usuário escolhe modelo, esforço ou contexto para uma IDE, o sistema deve criar nela um agente com essa escolha e pedir que ele atenda os próximos pedidos.
- Quando a IDE responde a um pedido, o sistema deve registrar o consumo como estimativa pelo texto trocado, e o custo só quando o usuário informou os preços.

### Unwanted-behavior (must-not)

- O sistema não deve alterar a configuração de uma IDE quando não consegue interpretar o arquivo.
- O sistema não deve aceitar no canal local quem não apresenta o segredo da execução atual.
- O sistema não deve entregar a uma IDE o pedido destinado a outra.
- O sistema não deve alterar um agente da IDE que não criou.
- O sistema não deve abrir uma sessão pela IDE com só uma das medidas do viewport.

## Acceptance criteria

1. [unverified] O agente do Cursor lista e chama as ferramentas do SentinelQA depois da conexão pela interface.
2. [unverified] O agente do VS Code lista e chama as ferramentas do SentinelQA depois da conexão pela interface.
3. [verified] Um bug enviado à IDE volta com título e descrição escritos por ela, para revisão — verified by `test/e2e-ide.test.ts`
4. [verified] A conexão preserva os outros servidores MCP já configurados na IDE. — verified by `test/ide.test.ts`
5. [verified] O servidor iniciado pela configuração gravada abre o sistema, salva um teste e o reexecuta — verified by `test/e2e-ide.test.ts`
6. [verified] O navegador da IDE pode ser interrompido no aplicativo, e o pedido volta à espera quando a IDE fecha — verified by `test/e2e-ide.test.ts`
7. [verified] Um arquivo com comentários ou formato desconhecido fica como estava — verified by `test/ide.test.ts`
8. [verified] O canal local recusa quem não tem o segredo — verified by `test/ide.test.ts`
9. [verified] O agente da IDE lê e usa um método salvo — verified by `test/e2e-ide.test.ts`
10. [verified] O agente da IDE simula uma API, confere campos do JSON e salva um teste ligado à regra do documento — verified by `test/e2e-ide.test.ts`
11. [verified] Com duas IDEs conectadas, só a escolhida recebe o pedido — verified by `test/e2e-agent-control.test.ts`
12. [verified] Interromper encerra na hora a escuta parada e, se a IDE ainda pensava, a encerra quando ela responde — verified by `test/ide-connector.test.ts`, `test/e2e-ide.test.ts`
13. [verified] O modelo escolhido vira o agente da IDE no formato dela, e a escuta com o modelo antigo termina — verified by `test/ide-model.test.ts`, `test/e2e-ide.test.ts`
14. [verified] A observabilidade mostra tokens ou custo da IDE como estimativa — verified by `test/e2e-ide.test.ts`
15. [verified] As ferramentas informam o tamanho máximo do resultado — verified by `test/e2e-ide.test.ts`
16. [verified] Altura sem largura devolve um erro que diz o que falta — verified by `test/e2e-agent-limits.test.ts`

## Maturity

**MVP (committed):** servidor MCP local, escuta de pedidos e registro em Cursor, VS Code e Claude Code. **Future (aspirational, not committed):** extensão do VS Code que inicia a escuta sem confirmação no chat.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
