# Change 0008-exportar-bugs-jira-businessmap — Exportar bugs para Jira, Businessmap e Obsidian

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** exportacao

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

Exportar bugs para Jira, Businessmap e Obsidian

## What

- Envio do bug ao Jira com capturas e ao Businessmap, com o endereço guardado no bug
- Nota no cofre do Obsidian com a captura visível

## Scope boundaries

- Sem sincronização de status. A API do Businessmap não recebe arquivos, então as capturas não acompanham o cartão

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

<!-- doctrina:applied-deltas specs/exportacao/delta.md=e7cafda2,d90b5a5b,53154e6f,04778366,f7a50a7f,a4ac6ebd,b8771573,05719e6e,0d004f98,cebf7466,746d8f76,7c4f7c81,b2ea1564 -->
