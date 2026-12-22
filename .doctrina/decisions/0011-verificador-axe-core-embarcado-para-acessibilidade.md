# ADR 0011 — Verificador axe-core embarcado para acessibilidade

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `src/shared/accessibility.ts`, `src/main/browsers/embedded.ts`, `test/e2e-quality.test.ts`
- **Landed:** —

## Context

O dono do produto pediu a verificação de acessibilidade da página, com o resultado pronto para virar bug. Escrever as regras no projeto exigiria manter critérios da WCAG por conta própria.

## Decision

O aplicativo leva o axe-core como dependência, com a tradução dele para o português, e o executa em um contexto isolado da página. O arquivo só é lido quando o usuário pede a verificação. Ele é distribuído sem alteração, com a licença MPL-2.0 no pacote.

## Consequences

As regras são as mesmas de outras ferramentas do mercado e funcionam sem internet. O instalador cresce cerca de 3 MB. A verificação automática encontra só parte dos problemas e não entra em iframes, e a tela e o README dizem que teclado e leitor de tela pedem teste manual.
