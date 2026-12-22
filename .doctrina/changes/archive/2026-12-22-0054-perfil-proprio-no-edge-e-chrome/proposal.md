# Change 0054-perfil-proprio-no-edge-e-chrome — Perfil próprio no Edge e Chrome

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** navegador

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

Quando a pessoa pede, o SentinelQA usa um perfil próprio no Edge ou Chrome instalado e guarda o login entre execuções

## What

- Perfil do SentinelQA no Chrome e no Edge instalados, com login guardado entre execuções.

## Scope boundaries

- O perfil do dia a dia da pessoa não é usado. Falta conferir no Edge e em um computador com políticas de empresa.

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

<!-- doctrina:applied-deltas specs/navegador/delta.md=64504cd2,d5be8ef3,05a7107e,9a929e40,4ec0aa4f,172cca84,535c4c7d,d90b5a5b -->
