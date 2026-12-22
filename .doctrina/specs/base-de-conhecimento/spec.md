# Spec — base-de-conhecimento

**Capability:** base-de-conhecimento
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC3
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Dá ao agente o contexto para saber o que validar: as especificações do sistema testado e uma base de práticas de teste de front e back.

## Requirements (EARS)

### Ubiquitous

- O sistema deve incluir uma base de conhecimento de testes de front e de back.

### Event-driven

- Quando o usuário adiciona especificações do sistema testado, o sistema deve armazená-las para uso do agente.
- Quando o agente cria ou explora testes, o sistema deve fornecer a ele as especificações e a base de conhecimento.

## Acceptance criteria

1. [unverified] Uma regra presente só na especificação adicionada aparece em um cenário gerado pelo agente.
2. [unverified] Sem especificação adicionada, o agente ainda recebe a base de conhecimento de testes.

## Maturity

**MVP (committed):**

- Especificações em texto e Markdown, base embutida de front e back.

**Future (aspirational, not committed):**

- Importação de OpenAPI, PDF e páginas de Jira.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
