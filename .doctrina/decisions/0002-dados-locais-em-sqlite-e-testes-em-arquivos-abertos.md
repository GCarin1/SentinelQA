# ADR 0002 — Dados locais em SQLite e testes em arquivos abertos

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —

## Context

A plataforma é local, sem conta, e o usuário deve poder exportar perfil e testes para não ficar preso.

## Decision

Guardar bugs, execuções e preferências em SQLite, evidências em arquivos e credenciais no cofre do sistema operacional. Exportar o perfil como um pacote com dados em JSON, testes em .feature e código Playwright, sem credenciais.

## Alternatives considered

1. Só arquivos: dificulta as consultas da observabilidade.
2. Banco em nuvem: contraria o uso local e exige conta.

## Consequences

**Positive**

- Funciona sem servidor.
- Os testes continuam úteis fora do SentinelQA.

**Negative**

- O formato do perfil precisa de versão e migração.
