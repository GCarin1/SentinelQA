# Change 0093-mudar-tela-valor-item — Mudar pela tela o valor de um item: o aplicativo acha a API que fornece o valor, com a IA quando houver dúvida, simula a resposta com o valor novo e mostra o resultado no site

- **Status:** applied
- **Applied:** 2026-12-25
- **Date:** 2026-12-25
- **Owner:**
- **Lane:** product
- **Affects specs:** navegador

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

Mudar pela tela o valor de um item: o aplicativo acha a API que fornece o valor, com a IA quando houver dúvida, simula a resposta com o valor novo e mostra o resultado no site

## What

- Um item no menu do elemento, um painel com o valor novo e um módulo que procura o campo nas respostas da página. Quando só um campo serve, a troca é feita sem IA. Na dúvida, a IA escolhe entre campos numerados, com os dados sensíveis cobertos, e a resposta dela é conferida antes de virar simulação. A página é recarregada e o painel diz se o valor apareceu.

## Scope boundaries

- Só o navegador embutido. Um elemento dentro de um quadro, um endereço que atende a pedidos diferentes, como o do GraphQL, e um valor que não vem de uma API ficam de fora, com o motivo na tela.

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

<!-- doctrina:applied-deltas specs/navegador/delta.md=3d29c4ca,c915bee0,d6cf3690,0f6466f0,0206c82f,e2b78db1,d90b5a5b -->
