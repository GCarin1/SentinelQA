# ADR 0003 — Conexão por assinatura usa o CLI oficial e nunca o token

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —

## Context

A conexão por assinatura é a mais importante para o dono. A Anthropic não permite que terceiros ofereçam login do Claude.ai nem encaminhem requisições com credenciais de assinatura, mas permite que o usuário entre com a própria assinatura no Claude Code sem modificações. A documentação não diz se outro aplicativo pode comandar esse binário.

## Decision

Executar o CLI oficial, instalado e autenticado pelo próprio usuário, como processo filho. O SentinelQA não distribui nem modifica o CLI e não lê credenciais. Cada conector fica isolado atrás de uma interface comum e pode ser desligado sozinho. A ponte MCP é o caminho paralelo, em que a IDE ou o Claude Code é quem inicia a conversa.

## Alternatives considered

1. Usar o token da assinatura direto na API: proibido pelos termos.
2. Só chave de API: contraria o requisito principal.
3. Só MCP: não permite iniciar o pedido dentro do aplicativo.

## Consequences

**Positive**

- Nenhuma credencial de assinatura passa pelo aplicativo.
- Uma mudança de política afeta um conector, não o produto.

**Negative**

- O usuário precisa do CLI instalado.
- A permissão da Anthropic para esse uso segue em aberto.
