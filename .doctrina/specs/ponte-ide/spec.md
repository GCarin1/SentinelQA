# Spec — ponte-ide

**Capability:** ponte-ide
**Status:** active
**Implementation:** partial — provado com cliente MCP e Claude Code; falta uso no Cursor e no VS Code reais
**Realizes:** SC2
**Depends on:** navegador, captura-de-bugs, testes
**Last updated:** 2026-12-22
**Version:** 0.5.0

## Purpose

Servidor MCP que dá ao modo agente do VS Code, do Cursor ou do Claude Code acesso às ferramentas do SentinelQA, para quem só tem a IA da IDE.

## Requirements (EARS)

### Ubiquitous

- O sistema deve expor navegador, bugs e testes como ferramentas de um servidor MCP local.

### Event-driven

- Quando o usuário envia uma tarefa para a IDE, o sistema deve colocar a tarefa em uma fila que o agente da IDE consulta.
- Quando o usuário conecta uma IDE pela interface, o sistema deve registrar o servidor MCP na configuração dessa IDE, sem exigir um terminal.
- Quando o agente da IDE conclui uma tarefa, o sistema deve exibir o resultado no aplicativo.
- Quando a IDE abre um navegador, o sistema deve mostrá-lo entre os agentes e permitir que o usuário oriente ou interrompa.
- Quando a IDE se desconecta com uma tarefa em andamento, o sistema deve devolver a tarefa à fila e fechar o navegador dela.
- Quando o agente da IDE consulta as especificações, o sistema deve informar também os métodos existentes e aceitar o uso deles.
- Quando o agente da IDE simula uma API ou informa as regras conferidas, o sistema deve tratar o pedido como o do agente do aplicativo.
- Quando há mais de uma IDE conectada, o sistema deve permitir escolher qual delas recebe a tarefa.

### Unwanted-behavior (must-not)

- O sistema não deve alterar a configuração de uma IDE quando não consegue interpretar o arquivo.
- O sistema não deve aceitar no canal local quem não apresenta o segredo da execução atual.
- O sistema não deve entregar a uma IDE a tarefa destinada a outra.

## Acceptance criteria

1. [unverified] O agente do Cursor lista e chama as ferramentas do SentinelQA depois da conexão pela interface.
2. [unverified] O agente do VS Code lista e chama as ferramentas do SentinelQA depois da conexão pela interface.
3. [verified] Um bug enfileirado no aplicativo volta com título e descrição escritos pelo agente da IDE. — verified by `test/e2e-ide.test.ts`
4. [verified] A conexão preserva os outros servidores MCP já configurados na IDE. — verified by `test/ide.test.ts`
5. [verified] O servidor iniciado pela configuração gravada abre o sistema, salva um teste e o reexecuta — verified by `test/e2e-ide.test.ts`
6. [verified] O navegador da IDE pode ser interrompido no aplicativo, e a tarefa volta para a fila quando a IDE fecha — verified by `test/e2e-ide.test.ts`
7. [verified] Um arquivo com comentários ou formato desconhecido fica como estava — verified by `test/ide.test.ts`
8. [verified] O canal local recusa quem não tem o segredo — verified by `test/ide.test.ts`
9. [verified] O agente da IDE lê e usa um método salvo — verified by `test/e2e-ide.test.ts`
10. [verified] O agente da IDE simula uma API, confere campos do JSON e salva um teste ligado à regra do documento — verified by `test/e2e-ide.test.ts`
11. [verified] Com duas IDEs conectadas, só a escolhida recebe a tarefa — verified by `test/e2e-agent-control.test.ts`

## Maturity

**MVP (committed):**

- Servidor MCP local, fila de tarefas e registro em Cursor, VS Code e Claude Code.

**Future (aspirational, not committed):**

- Extensão do VS Code que inicia o agente a partir do aplicativo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
