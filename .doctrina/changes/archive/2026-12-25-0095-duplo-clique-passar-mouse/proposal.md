# Change 0095-duplo-clique-passar-mouse — Duplo clique, passar o mouse e arrastar um elemento até outro como passos de teste, gravados ao navegar e executados pelo aplicativo, pelo agente e pelo código exportado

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

Duplo clique, passar o mouse e arrastar um elemento até outro como passos de teste, gravados ao navegar e executados pelo aplicativo, pelo agente e pelo código exportado

## What

- Quatro passos novos: duplo clique, passar o mouse, arrastar e soltar. A gravação os reconhece, a execução e o agente os repetem, e o código exportado os leva às seis ferramentas.

## Scope boundaries

- O arrasto que termina no próprio elemento ou em um vazio, como mover um mapa, só avisa. O menu que aparece por código, sem regra de estilo, não é reconhecido na gravação: a pessoa acrescenta o passo. Envio de arquivo e quadros ficam em outras mudanças.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=511c9773,40fb9414,963c583e,47d63280,3a925ec7,d90b5a5b -->
