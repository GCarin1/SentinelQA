# Change 0044-gravar-localizar-executar-acoes — Gravar, localizar e executar ações em elementos dentro de shadow DOM (componentes web), em vez de recusar

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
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

Gravar, localizar e executar ações em elementos dentro de shadow DOM (componentes web), em vez de recusar

## What

- A busca de elementos, a leitura de texto, o clique e a gravação entram em componentes com shadow DOM aberto.
- Componentes fechados geram um aviso próprio.

## Scope boundaries

- Conteúdo de iframe continua fora da gravação.
- O que está dentro de um componente fechado continua fora do alcance.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=f3bf2d58,3be4aecb,1964390e,cf3f9b3e,d90b5a5b -->
