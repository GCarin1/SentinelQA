# ADR 0004 — Passos estruturados como origem do Gherkin e do código

- **Status:** superseded by 0006
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** 0006
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —

## Context

Os testes criados pela IA devem ser lidos em Gherkin e reexecutados sem IA.

## Decision

Registrar cada ação do agente como passo estruturado, com ação, alvo, seletores alternativos e verificação. O Gherkin e o código Playwright são derivados desses passos por código determinístico. A execução usa playwright-core com o Microsoft Edge instalado no Windows.

## Alternatives considered

1. Pedir à IA que escreva o código livremente: resultado instável e difícil de corrigir.
2. Guardar só o Gherkin e interpretá-lo com IA a cada execução: tem custo e varia entre execuções.

## Consequences

**Positive**

- Reexecução sem custo de IA.
- Gherkin e código não divergem.

**Negative**

- Ações novas exigem suporte no formato dos passos.
