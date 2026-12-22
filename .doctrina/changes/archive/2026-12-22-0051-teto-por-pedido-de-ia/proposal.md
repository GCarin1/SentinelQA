# Change 0051-teto-por-pedido-de-ia — Teto por pedido de IA

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** modo-agente, observabilidade, ponte-ide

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

Cada pedido de IA cabe em um teto de tokens: o que não cabe sai por relevância, com aviso, e a observabilidade mostra o tamanho por bloco

## What

- Montador único do pedido, com teto por conexão, divisão do espaço por bloco e escolha por relevância.
- Tamanho por parte na observabilidade e limite em Configurações.

## Scope boundaries

- O consumo real e o cache ficam na 0050, porque mudam os conectores, de risco alto. Falta comparar a qualidade com um modelo real.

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

<!-- doctrina:applied-deltas specs/modo-agente/delta.md=76b417d6,c881e874,b3c9cddd,96f20d64,9ec98882,07faa56e,d90b5a5b specs/observabilidade/delta.md=928ca126,155608e5,d90b5a5b specs/ponte-ide/delta.md=c44e8bf5,275e7618,d90b5a5b -->
