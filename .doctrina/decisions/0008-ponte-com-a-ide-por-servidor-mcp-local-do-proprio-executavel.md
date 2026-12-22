# ADR 0008 — Ponte com a IDE por servidor MCP local do próprio executável

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `src/bridge/mcp.ts`, `src/main/ide/server.ts`, `src/main/ide/tools.ts`
- **Landed:** —

## Context

Quem só tem a IA da IDE precisa usar o SentinelQA a partir dela, sem chave e sem terminal. A IDE inicia servidores MCP como processo, e o navegador, os testes e os bugs vivem no aplicativo aberto.

## Decision

A IDE inicia um servidor MCP pequeno, sem dependências, com o próprio executável do SentinelQA em modo Node. Ele declara as ferramentas e repassa cada chamada ao aplicativo por um canal local (named pipe no Windows). O nome do canal e o segredo mudam a cada abertura e ficam em um arquivo na pasta de dados do usuário, e a configuração da IDE só aponta para esse arquivo. As ferramentas usam o mesmo motor dos agentes, com o mesmo mascaramento e o mesmo limite de servidores.

## Consequences

- Não é preciso instalar Node nem abrir uma porta de rede.
- A sessão da IDE aparece entre os agentes, com registro e interrupção.
- O aplicativo precisa estar aberto, e quem inicia a conversa é a pessoa, na IDE.
- O protocolo MCP é implementado no projeto e precisa acompanhar as versões dele.
