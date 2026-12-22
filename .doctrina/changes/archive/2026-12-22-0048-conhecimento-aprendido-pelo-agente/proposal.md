# Change 0048-conhecimento-aprendido-pelo-agente — Conhecimento aprendido pelo agente

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** base-de-conhecimento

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

O agente registra o que aprendeu em uma pasta de arquivos que a pessoa pode alterar, apagar e completar

## What

- Pasta de aprendizados em Markdown, tela para editar e uso nos agentes do aplicativo e da IDE.
- Dados do ambiente disponíveis ao agente pelo nome.

## Scope boundaries

- A pasta fica nos dados do aplicativo e ainda não muda de lugar.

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

<!-- doctrina:applied-deltas specs/base-de-conhecimento/delta.md=71c98625,4b968489,c174e140,b147bd4f,3cbd4d0a,9bbb8502,a63b0038,3e96ad4e,d90b5a5b -->
