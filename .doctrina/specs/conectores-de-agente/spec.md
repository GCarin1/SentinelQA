# Spec — conectores-de-agente

**Capability:** conectores-de-agente
**Status:** active
**Implementation:** partial — assinatura, API e modelo local; falta teste do Cursor, das APIs e dos modelos locais reais
**Realizes:** SC2
**Last updated:** 2026-12-22
**Version:** 0.3.0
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
- Quando o usuário escolhe a conexão por API, o sistema deve conectar à Anthropic ou a um servidor compatível com a API da OpenAI.
- Quando o endereço do servidor muda para outro, o sistema deve apagar a chave guardada para o anterior.

### Unwanted-behavior (must-not)

- O sistema não deve ler, armazenar ou transmitir o login ou o token de uma assinatura.
- O sistema não deve devolver uma chave guardada à interface.
- O sistema não deve enviar uma chave por conexão sem criptografia para outro computador.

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

## Maturity

**MVP (committed):**

- Primeiro Claude e Cursor por assinatura; depois API, Ollama e LM Studio.

**Future (aspirational, not committed):**

- Outros CLIs com assinatura.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
