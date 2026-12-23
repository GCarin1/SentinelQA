# Change 0073-arrastar-passos-com-animacao — Arrastar passos com animação

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** chore (confident; signals: mover)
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

Arrastar um passo mostra a caixa acompanhando o ponteiro e as demais abrindo espaço, com animação ao incluir, mover e tirar

## What

- A caixa do passo acompanha o ponteiro, e as demais deslizam e abrem o espaço exato dela. Ao soltar, ela assenta no lugar. Esc devolve.
- A lista rola perto das bordas, e a alça também funciona pelo teclado.
- Incluir, duplicar, mover e tirar um passo são animados. Com a redução de movimento do sistema ligada, nada se anima.
- Vale no construtor, nos fluxos e no painel de novo teste do Navegador.

## Scope boundaries

- A ordem só muda ao soltar. O que a lista salva é igual ao de antes.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=981ba602,a3f9759e,07d02d21,e792ffe9,7cee40e0,d90b5a5b -->
