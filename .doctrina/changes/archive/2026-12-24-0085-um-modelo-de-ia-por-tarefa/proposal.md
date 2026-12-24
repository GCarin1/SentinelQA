# Change 0085-um-modelo-de-ia-por-tarefa — Um modelo de IA por tarefa

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
- **Affects specs:** conectores-de-agente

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

Escolher um modelo de IA para cada tarefa

## What

- Cinco listas em Configurações, Modelos e gastos, uma por tarefa. Todas começam em 'A IA de sempre', então nada muda para quem não mexer.
- Corrigir um teste com IA deixa de trocar a IA geral: a escolha passa a valer só para aquele pedido.

## Scope boundaries

- Fora: escolher modelo sozinho por custo ou falha, novas conexões, chaves e login. Nada muda em como cada conexão envia o pedido.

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

<!-- doctrina:applied-deltas specs/conectores-de-agente/delta.md=0a7f568c,9b16906c,8b8c58b5,ae9a7814,95a2dd70,a4db8830,f38cab43,ccda7cc1,0c579211,e8fab929,d90b5a5b -->
