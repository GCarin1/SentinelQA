# Change 0001-release-e-atualizacao — Release e atualização

- **Status:** proposed
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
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

Publicar releases automáticas por branch com SHA256, instalar por comando no terminal e atualizar pelo aplicativo

## What

- Workflow de release por branch, script de versão e notas, instalador NSIS, instalação pelo terminal e botão de atualização

## Scope boundaries

- Não assina o instalador.
- No GitHub Actions, só instala, abre e desinstala o aplicativo antes de publicar (pedido do dono do projeto). Os testes de unidade e de ponta a ponta continuam fora de lá.

## Verification

<!--
How you will know the change is correctly applied. Use checkboxes: every
box here is a claim that must be PROVEN before the change is done.
`doctrina change archive` refuses to archive while any box below is
unchecked (pass --force to archive anyway and record the gap). Distinguish
"task marked done" from "verification passed" — link the evidence.
-->

- [ ] Automated checks pass (`doctrina verify`, or the project's typecheck/test/build).
- [ ] Each criterion this change writes cites the proof that exists — a test, a signed-off [manual] check — or stays [unverified] in a spec that declares `Implementation: planned — <why>` (`doctrina coverage`).

## Open questions

<!-- List unresolved decisions. Empty if none. -->
