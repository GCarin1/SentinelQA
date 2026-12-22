# Change 0045-agente-reaproveita-testes — Agente reaproveita testes

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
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

O agente reaproveita os testes salvos: repete o caminho e o login de um teste, com a senha guardada, e aponta o teste que já cobre o pedido em vez de refazer

## What

- A IA recebe os passos dos testes relacionados e pode repetir um trecho com a ação usar-passos.
- O aplicativo preenche a senha salva e aponta o teste que já cobre o pedido.

## Scope boundaries

- O agente ainda não pausa à espera de um login feito pela pessoa.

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

<!-- doctrina:applied-deltas specs/modo-agente/delta.md=19033d27,0e4cedfe,6bd87a8d,90243989,e65f1b35,f0962f23,6f6d72ff,c972a739,f8af8012,d90b5a5b -->
