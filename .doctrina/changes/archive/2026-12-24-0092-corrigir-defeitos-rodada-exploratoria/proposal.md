# Change 0092-corrigir-defeitos-rodada-exploratoria — Corrigir os defeitos da rodada exploratória do beta 14: texto perdido em formulários, pastas que só têm subpastas e medidas de tela recusadas

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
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

Corrigir os defeitos da rodada exploratória do beta 14: texto perdido em formulários, pastas que só têm subpastas e medidas de tela recusadas

## What

- Corrige os defeitos que a rodada exploratória do beta 14 provou: edições perdidas sem aviso, relato de falha que some ao trocar de página, pasta só com subpastas fora da lista, teste duplicado ao restaurar um descarte, botão de cobertura cortado, cliques duplos e mensagens que não dizem o motivo

## Scope boundaries

- Não muda a captura de bugs nem as regras do versionamento: neles, só volta a valer o que a especificação já diz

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

<!-- doctrina:applied-deltas specs/testes/delta.md=d90b5a5b,7631296a,0855b5dc,20fe12ac,541e1b6c,ba94de0e -->
