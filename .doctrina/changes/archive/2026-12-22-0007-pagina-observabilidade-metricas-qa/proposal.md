# Change 0007-pagina-observabilidade-metricas-qa — Página de observabilidade com métricas de QA e atividade dos agentes por período

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** observabilidade

<!--
Optional, and usually absent. The closing docs gate reads COMMAND and FLAG
names out of the prose below and asks for documentation when it finds any.
It cannot tell a change from a mention: explaining an effect, or writing a
Scope boundaries line about what this deliberately does NOT touch, names
things just as loudly as changing them would.

When that happens, say so on the record instead of forcing the close:

- **Documented surface:** n/a — names two commands to explain an effect; alters neither

`none` reads the same as `n/a`, and a BARE one silences nothing — the
reason is the declaration.
-->

## Why

Página de observabilidade com métricas de QA e atividade dos agentes por período

## What

- Página com aprovação dos testes, execuções por dia, bugs por severidade e uso de IA no período escolhido
- Histórico com ações, duração e custo de cada execução; custo não informado aparece como indisponível

## Scope boundaries

- Sem alertas nem painéis personalizados

## Verification

<!--
How you will know the change is correctly applied. Use checkboxes: every
box here is a claim that must be PROVEN before the change is done.
`doctrina change archive` refuses to archive while any box below is
unchecked (pass --force to archive anyway and record the gap). Distinguish
"task marked done" from "verification passed" — link the evidence.
-->

- [x] Automated checks pass (`doctrina verify`, or the project's typecheck/test/build).
- [x] Each criterion this change writes cites the proof that exists — a test, a signed-off [manual] check — or stays [unverified] in a spec that declares `Implementation: planned — <why>` (`doctrina coverage`).

## Open questions

<!-- List unresolved decisions. Empty if none. -->

<!-- doctrina:applied-deltas specs/observabilidade/delta.md=63cfbb3d,d90b5a5b,4c02e17b,db1c4d1f,53154e6f,04778366,f7a50a7f,e7192a1b,7fac4c04,736aec46 -->
