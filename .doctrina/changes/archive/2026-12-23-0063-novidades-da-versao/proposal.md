# Change 0063-novidades-da-versao — Novidades da versão

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product (confident; signals: opens with "mostrar")
- **Affects specs:** distribuicao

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

Mostrar as notas da versão nova antes de baixar, com um botão Novidades ao lado do Atualizar e uma seção provisória nas Configurações, junto do Perfil

## What

- Botão **Novidades** ao lado de **Atualizar**, na faixa e em Sobre, que abre as notas antes de baixar.
- Seção **Novidades** nas Configurações, logo abaixo de Perfil, em layout provisório: versões disponíveis abertas, a instalada e as anteriores recolhidas.
- As notas vêm da release do GitHub, sem hash, commit nem instruções de instalação.

## Scope boundaries

- O layout é provisório e deve ser revisto com o design.
- Sem internet não há notas: elas não ficam guardadas no aplicativo.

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

<!-- doctrina:applied-deltas specs/distribuicao/delta.md=b8556d12,a59d4da4,6f533116,068742e0,3be5bd74,d90b5a5b -->
