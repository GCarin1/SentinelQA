# Change 0102-trazer-volta-status-item — Trazer de volta o status do item no Jira e no Businessmap

- **Status:** proposed
- **Date:** 2026-12-25
- **Owner:**
- **Lane:** product
- **Affects specs:** exportacao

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

Trazer de volta o status do item no Jira e no Businessmap

## What

- O bug mostra o status atual do item criado no Jira ou a coluna do cartão no Businessmap. A página Bugs consulta ao abrir e em Atualizar status, e avisa quando o item de um bug aberto já foi concluído lá, com a opção de marcar como corrigido ou deixar como está.

## Scope boundaries

- Só lê das duas ferramentas: mudar o status aqui não muda nada lá. Não muda o status do bug sozinho. Consulta só o site configurado agora, e no máximo a cada dez minutos quando ninguém pediu.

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
