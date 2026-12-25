# Change 0100-testes-manuais-roteiro-sessao — Testes manuais com roteiro e sessão exploratória

- **Status:** applied
- **Applied:** 2026-12-25
- **Date:** 2026-12-25
- **Owner:**
- **Lane:** product
- **Affects specs:** testes-manuais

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

Testes manuais com roteiro e sessão exploratória

## What

- A página Testes manuais guarda roteiros com passo e resultado esperado. A pessoa executa um roteiro ao lado do site, marca passou, falhou ou bloqueado e relata o bug no passo. Ela também abre uma sessão exploratória, com objetivo e tempo, anota, guarda telas e recebe um resumo com páginas, chamadas com falha e bugs.

## Scope boundaries

- Os dados ficam neste computador e entram no perfil exportado, sem as telas. Um trabalho por vez fica em andamento. A pasta do projeto não leva os roteiros. O relógio da sessão não pausa.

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

<!-- doctrina:applied-deltas specs/testes-manuais/delta.md=text:17e6c21b -->
