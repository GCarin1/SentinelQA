# Change 0065-gerar-instalador-mac-apple — Gerar o instalador do Mac Apple Silicon na máquina Intel, sem depender da fila do GitHub

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** distribuicao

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

Gerar o instalador do Mac Apple Silicon na máquina Intel, sem depender da fila do GitHub

## What

- A máquina Mac com Intel gera os instaladores dos dois processadores. A do Apple Silicon deixa de ser exigida para publicar.

## Scope boundaries

- O instalador do Apple Silicon sai sem ter sido aberto em um Mac com esse processador. As notas da versão avisam.
- Os instaladores de Windows e de Intel continuam sendo abertos antes de publicar.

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

<!-- doctrina:applied-deltas specs/distribuicao/delta.md=94f042d9,46616c04,e389833e,b52a8584,d90b5a5b -->
