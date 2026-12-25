# Change 0098-conferir-tempo-pagina-passo — Conferir o tempo da página em um passo, com histórico

- **Status:** applied
- **Applied:** 2026-12-25
- **Date:** 2026-12-25
- **Owner:**
- **Lane:** product
- **Affects specs:** testes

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

Conferir o tempo da página em um passo, com histórico

## What

- Um passo confere quanto a última página aberta levou e falha acima do limite em segundos. A pessoa escolhe o que medir: conteúdo principal, carregamento completo ou resposta do servidor. O teste mostra as medidas das últimas execuções com o limite.

## Scope boundaries

- Usa as medidas que o próprio navegador faz. Uma mudança de tela sem abrir outra página e aplicativos Android ficam de fora. Não é teste de carga.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=0855b56b,b1503976,36d125d9,f751a2a2,7d5e1524,d90b5a5b -->
