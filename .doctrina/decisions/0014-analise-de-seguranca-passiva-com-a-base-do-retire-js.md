# ADR 0014 — Análise de segurança passiva com a base do Retire.js

- **Status:** proposed
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —


## Context

O dono do produto pediu uma varredura de vulnerabilidades da página acessada. Uma varredura ativa envia ataques, pode alterar dados e exige autorização do dono do sistema.

## Decision

Analisar só o que o navegador já recebeu, sem pedidos adicionais. As regras de cabeçalho, cookie e transporte são do projeto. As bibliotecas são reconhecidas com a base do Retire.js, de licença Apache-2.0, embarcada no aplicativo.

## Alternatives considered

1. Comandar o OWASP ZAP: exige Java ou Docker e mistura análise passiva e ativa.
2. Consultar um serviço externo: enviaria a terceiros o que o QA está acessando.

## Consequences

**Positive**

- Pode ser usada em qualquer página que o QA já acessa.
- Funciona sem internet.

**Negative**

- Não encontra falhas que só aparecem com um ataque.
- A base envelhece entre as versões do aplicativo.
