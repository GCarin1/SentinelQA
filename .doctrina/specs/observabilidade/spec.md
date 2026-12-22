# Spec — observabilidade

**Capability:** observabilidade
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC4
**Depends on:** captura-de-bugs, testes, modo-agente
**Last updated:** 2026-12-22
**Version:** 0.2.0

## Purpose

Página que mostra a saúde do trabalho de QA e o que o agente fez.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer uma página de observabilidade com bugs, taxa de aprovação e execuções de teste.
- O sistema deve exibir as ações, o tempo e o custo da atividade do agente.

### Event-driven

- Quando o conector não informa o custo, o sistema deve indicar que o custo não está disponível.
- Quando o usuário escolhe um período, o sistema deve recalcular todos os números e gráficos da página para ele.

## Acceptance criteria

1. [verified] Os totais de bugs e de execuções coincidem com os registros do banco local. — verified by `test/e2e-data.test.ts`
2. [verified] Uma execução do agente aparece com ações e duração. — verified by `test/e2e-data.test.ts`
3. [verified] Uma execução sem custo informado mostra custo indisponível em vez de zero. — verified by `test/metrics.test.ts`
4. [verified] As execuções são somadas pelo dia local, e a soma da tabela é igual ao total — verified by `test/e2e-data.test.ts`

## Maturity

**MVP (committed):**

- Métricas de QA e histórico do agente por período.

**Future (aspirational, not committed):**

- Alertas e painéis personalizados.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
