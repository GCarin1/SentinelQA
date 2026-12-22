# Spec — observabilidade

**Capability:** observabilidade
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC4
**Depends on:** captura-de-bugs, testes, modo-agente
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Página que mostra a saúde do trabalho de QA e o que o agente fez.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer uma página de observabilidade com bugs, taxa de aprovação e execuções de teste.
- O sistema deve exibir as ações, o tempo e o custo da atividade do agente.

### Event-driven

- Quando o conector não informa o custo, o sistema deve indicar que o custo não está disponível.

## Acceptance criteria

1. [unverified] Os totais de bugs e de execuções coincidem com os registros do banco local.
2. [unverified] Uma execução do agente aparece com ações e duração.
3. [unverified] Uma execução sem custo informado mostra custo indisponível em vez de zero.

## Maturity

**MVP (committed):**

- Métricas de QA e histórico do agente por período.

**Future (aspirational, not committed):**

- Alertas e painéis personalizados.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
