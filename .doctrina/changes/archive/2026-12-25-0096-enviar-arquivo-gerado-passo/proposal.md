# Change 0096-enviar-arquivo-gerado-passo — Enviar um arquivo gerado em um passo de teste, gravado ao navegar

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

Enviar um arquivo gerado em um passo de teste, gravado ao navegar

## What

- Um passo envia um arquivo em um campo de arquivo, mesmo escondido atrás de um botão ou rótulo. O arquivo é gerado na hora com o nome, o tamanho e, nos tipos de texto, o conteúdo pedidos. A gravação reconhece a escolha de arquivo.

## Scope boundaries

- O teste não guarda o arquivo da pessoa: conteúdo com dados reais não vai para o teste nem para o projeto. PDF, PNG, JPG e GIF abrem de verdade; outros tipos levam texto. Arrastar um arquivo do computador até a página e mais de um arquivo por vez ficam de fora.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=e3ef282e,5d0be6be,217b01a5,862f1b80,8ddf52ab,d90b5a5b -->
