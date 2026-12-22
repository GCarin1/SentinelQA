# ADR 0006 — Motor único de automação no navegador embutido

- **Status:** superseded by 0007
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto), por delegação técnica
- **Supersedes:** 0004
- **Superseded by:** 0007
- **Evidence:** `src/main/driver.ts`, `src/shared/steps.ts`
- **Landed:** —

## Context

A ADR 0004 previa reexecutar os testes com playwright-core no Edge. O modo agente já exige um motor que aja no navegador embutido, e expor uma porta de depuração para o Playwright controlá-lo abriria o navegador a outros programas da máquina.

## Decision

Agente, ponte MCP e reexecução usam um só motor, que age no navegador embutido pelo protocolo DevTools. Cada ação continua registrada como passo estruturado, e o Gherkin e o código Playwright continuam derivados desses passos por código determinístico. O código Playwright serve para leitura e exportação.

## Alternatives considered

1. playwright-core no Edge só para reexecutar: dois motores com esperas e seletores diferentes, e o login feito no aplicativo não valeria nos testes.
2. Playwright ligado ao aplicativo por porta de depuração: expõe a sessão do usuário.

## Consequences

**Positive**

- O teste reexecuta o que o agente fez, na mesma sessão e no mesmo viewport.
- O usuário acompanha a execução na tela.

**Negative**

- Uma execução por vez.
- O código exportado roda em outro motor e pode exigir login próprio.
