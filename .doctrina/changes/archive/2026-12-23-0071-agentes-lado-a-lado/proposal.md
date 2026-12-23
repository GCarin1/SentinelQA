# Change 0071-agentes-lado-a-lado — Agentes lado a lado

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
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

Ver todos os agentes lado a lado na mesma tela ou um só ao clicar, com título do que cada um faz e sem abrir janela à parte

## What

- Com mais de um agente, a página mostra todos lado a lado, sem rolar, com a imagem atualizada enquanto trabalham. O embutido entra junto.
- Clicar em um agente mostra só ele. Um controle volta para todos.
- A lista e os quadros usam um título do trabalho, dado pela IA, e nunca o texto do pedido, que pode ter dados de acesso. O histórico e os bugs usam o mesmo título.
- O navegador externo trabalha sem abrir janela. Quem precisa entrar com as próprias mãos marca a opção.
- Até dez agentes ao mesmo tempo.

## Scope boundaries

- As imagens não aceitam clique no site: servem para acompanhar.
- Os navegadores abertos da pessoa continuam visíveis, porque são dela.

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

<!-- doctrina:applied-deltas specs/modo-agente/delta.md=9ebcf78c,a8d7ef66,8116a5d2,e1942798,eca61981,15b7ae67,f7bbf85b,d90b5a5b,acfd80ea -->
