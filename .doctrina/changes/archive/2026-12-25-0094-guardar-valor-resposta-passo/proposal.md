# Change 0094-guardar-valor-resposta-passo — Guardar um valor da resposta de um passo de API com um nome e usar esse valor como <nome> nos passos seguintes do teste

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

Guardar um valor da resposta de um passo de API com um nome e usar esse valor como <nome> nos passos seguintes do teste

## What

- Um passo de API guarda campos da resposta com um nome, e os passos seguintes do cenário usam <nome> no endereço, no corpo, nos cabeçalhos, no que digitam e no que conferem. Vale na execução, na depuração, no agente, na IDE e no código exportado.

## Scope boundaries

- O valor guardado vale só dentro do cenário. Passos de aplicativo Android não têm passo de API e ficam de fora.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=9ea015e7,4ebbaae0,26503ecd,9cb9544d,0c26275c,a55322ee,d90b5a5b -->
