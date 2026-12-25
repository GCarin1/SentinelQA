# Change 0099-explicar-falha-teste — Explicar a falha de um teste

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

Explicar a falha de um teste

## What

- A IA lê o que a execução guardou e sugere se a falha é defeito do sistema, teste desatualizado ou problema do ambiente, com o motivo e os sinais. A pessoa confirma ou escolhe outra causa, que aparece no relatório.

## Scope boundaries

- O teste não roda de novo e a IA não vê a captura. A escolha vale até a próxima execução. A sugestão não relata bug nem muda o teste.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=2fb76ad1,29b589e0,56c9f7e5,d7cac01e,c8f2b353,d90b5a5b -->
