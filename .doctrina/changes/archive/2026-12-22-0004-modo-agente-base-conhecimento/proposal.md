# Change 0004-modo-agente-base-conhecimento — Modo agente com base de conhecimento e testes reexecutáveis, com escolha do navegador e vários agentes em paralelo

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** modo-agente, testes, base-de-conhecimento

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

Modo agente com base de conhecimento e testes reexecutáveis, com escolha do navegador e vários agentes em paralelo

## What

- Agente de IA que opera o navegador escolhido, com vários agentes ao mesmo tempo, base de conhecimento, testes em Gherkin reexecutáveis sem IA e correção de seletor com aprovação.

## Scope boundaries

<!-- Anything adjacent that this change deliberately does NOT touch. -->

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

<!-- doctrina:applied-deltas specs/base-de-conhecimento/delta.md=8d4277a8,3cc137f2,4c02e17b,53154e6f,72eb6f75,d90b5a5b specs/modo-agente/delta.md=2043fb0e,bec3808d,35b74ee9,2c237deb,8d4277a8,df979046,541c6087,5757d257,4c02e17b,53154e6f,f7a50a7f,62641a67,33f0bfd3,63cfbb3d,d90b5a5b specs/testes/delta.md=808a6c01,8d4277a8,df979046,541c6087,4c02e17b,53154e6f,f7a50a7f,f3f6caa1,63cfbb3d,d90b5a5b -->
