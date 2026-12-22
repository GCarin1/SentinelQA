# Spec — conectores-de-agente

**Capability:** conectores-de-agente
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC2
**Last updated:** 2026-12-22
**Version:** 0.1.0
**Risk:** high

## Purpose

Liga o SentinelQA à IA que o usuário já tem. Todos os conectores oferecem a mesma interface às demais áreas, que não sabem qual modelo está em uso.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer conexão com IA por assinatura, API e modelo local.
- O sistema deve guardar chaves de API no cofre de credenciais do sistema operacional.

### Event-driven

- Quando o usuário escolhe a conexão por assinatura Claude ou Cursor, o sistema deve usar o CLI oficial já autenticado na máquina, sem exigir um terminal.
- Quando uma conexão está ativa, o sistema deve permitir a escolha do modelo entre os disponíveis nela.
- Quando o usuário escolhe a conexão por modelo local, o sistema deve conectar ao Ollama ou ao LM Studio.

### Unwanted-behavior (must-not)

- O sistema não deve ler, armazenar ou transmitir o login ou o token de uma assinatura.

## Acceptance criteria

1. [unverified] Com o Claude Code autenticado na máquina, o usuário envia um pedido e recebe a resposta sem chave de API e sem terminal.
2. [unverified] Com o CLI do Cursor autenticado na máquina, o usuário envia um pedido e recebe a resposta sem chave de API e sem terminal.
3. [unverified] O modelo escolhido na interface é o modelo usado na execução.
4. [unverified] Nenhum arquivo do aplicativo contém chave de API em texto puro.
5. [unverified] O código do conector de assinatura não acessa os arquivos de credencial do CLI.

## Maturity

**MVP (committed):**

- Primeiro Claude e Cursor por assinatura; depois API, Ollama e LM Studio.

**Future (aspirational, not committed):**

- Outros CLIs com assinatura.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
