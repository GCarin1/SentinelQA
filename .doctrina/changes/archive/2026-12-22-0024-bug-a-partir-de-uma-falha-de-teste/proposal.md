# Change 0024-bug-a-partir-de-uma-falha-de-teste — Bug a partir de uma falha de teste

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** captura-de-bugs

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

Relatar um bug a partir de um teste que falhou

## What

- Um teste que falhou ganha a ação Relatar bug, que abre o relato já preenchido para revisão antes de salvar.
- A decisão é sempre do usuário: a falha só oferece a opção, e o teste mostra os bugs já relatados a partir dele.

## Scope boundaries

- Nada é salvo nem enviado sem o usuário; não cria bugs automaticamente em execuções agendadas.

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=d90b5a5b,c42af70e,101d247d,07dc3465,4e09774e,455cf4e8,96ab72f2,d3972a7d,364c454f -->
