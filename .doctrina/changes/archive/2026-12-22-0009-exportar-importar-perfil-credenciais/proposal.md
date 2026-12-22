# Change 0009-exportar-importar-perfil-credenciais — Exportar e importar o perfil sem credenciais

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** perfil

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

Exportar e importar o perfil sem credenciais

## What

- Arquivo único com preferências, testes, especificações e bugs, e os testes também em .feature e Playwright
- Importação que soma ao que já existe, tudo ou nada, sem credenciais

## Scope boundaries

- O histórico de execuções não acompanha o perfil. Sem sincronização entre máquinas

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

<!-- doctrina:applied-deltas specs/perfil/delta.md=63cfbb3d,d90b5a5b,4c02e17b,eb505296,53154e6f,c3a81031,f7a50a7f,a4ac6ebd,ff1a709d,15711d0e,a27252a2,7bdef06c,d1b47122 -->
