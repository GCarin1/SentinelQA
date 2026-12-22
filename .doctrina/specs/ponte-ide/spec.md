# Spec — ponte-ide

**Capability:** ponte-ide
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC2
**Depends on:** navegador, captura-de-bugs, testes
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Servidor MCP que dá ao modo agente do VS Code, do Cursor ou do Claude Code acesso às ferramentas do SentinelQA, para quem só tem a IA da IDE.

## Requirements (EARS)

### Ubiquitous

- O sistema deve expor navegador, bugs e testes como ferramentas de um servidor MCP local.

### Event-driven

- Quando o usuário envia uma tarefa para a IDE, o sistema deve colocar a tarefa em uma fila que o agente da IDE consulta.
- Quando o usuário conecta uma IDE pela interface, o sistema deve registrar o servidor MCP na configuração dessa IDE, sem exigir um terminal.
- Quando o agente da IDE conclui uma tarefa, o sistema deve exibir o resultado no aplicativo.

## Acceptance criteria

1. [unverified] O agente do Cursor lista e chama as ferramentas do SentinelQA depois da conexão pela interface.
2. [unverified] O agente do VS Code lista e chama as ferramentas do SentinelQA depois da conexão pela interface.
3. [unverified] Um bug enfileirado no aplicativo volta com título e descrição escritos pelo agente da IDE.
4. [unverified] A conexão preserva os outros servidores MCP já configurados na IDE.

## Maturity

**MVP (committed):**

- Servidor MCP local, fila de tarefas e registro em Cursor, VS Code e Claude Code.

**Future (aspirational, not committed):**

- Extensão do VS Code que inicia o agente a partir do aplicativo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
