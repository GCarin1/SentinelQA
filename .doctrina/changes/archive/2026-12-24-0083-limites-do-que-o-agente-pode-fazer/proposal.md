# Change 0083-limites-do-que-o-agente-pode-fazer — Limites do que o agente pode fazer

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product (confident; signals: definir, opens with "definir")
- **Affects specs:** modo-agente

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

Definir o que o agente não pode fazer e em que sites ele pode entrar

## What

- Permite definir palavras que o agente não pode acionar e os sites em que ele pode entrar, com liberação de uma ação por vez pela pessoa.

## Scope boundaries

- Vale para o agente e para a IDE, no navegador e no aplicativo Android. Testes salvos executados pela pessoa não são limitados. Fora: caixas de marcar e de opção, texto em canvas, componentes fechados e sites dentro de aplicativos.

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

Nenhuma.

<!-- doctrina:applied-deltas specs/modo-agente/delta.md=9cd816bd,eee3bc6d,942872be,a6cfcb7f,03cdcb0f,e61889c1,02f87886,a63e6feb,463939c0,537b32d5,a2addfab,d90b5a5b -->
