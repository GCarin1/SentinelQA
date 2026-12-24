# Change 0079-espera-repeticao-e-rede-nos-testes — Espera, repetição e rede nos testes

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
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

Configurar o tempo de espera dos testes no geral e por ambiente, repetir um teste antes de dá-lo como falho e simular condições de rede

## What

- Permite escolher o tempo de espera, repetir um teste antes de dar falha e simular uma rede lenta ou sem conexão, e mostra essas escolhas no resultado.

## Scope boundaries

- Valem para testes, grupos e agendamentos. A repetição guarda uma execução só, com a primeira falha. A rede não é aplicada em testes de aplicativo.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=9331fea8,de0d6329,9c52a7cc,a4dcc97b,f55a532c,8aeb6a0f,24322fea,737b2a75,9558cf1b,d90b5a5b -->
