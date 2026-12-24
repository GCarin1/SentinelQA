# Change 0076-temas-de-cores-e-tema-proprio-por-css — Temas de cores e tema próprio por CSS

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
- **Affects specs:** perfil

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

Temas de cores: padrões prontos, seguir o sistema e tema próprio por CSS

## What

- Nove temas prontos em Configurações > Aparência, mais a opção de seguir o computador.
- Temas próprios, com lista de cores, CSS livre, resultado na hora, aviso de contraste e arquivo .css.
- Todas as cores da interface saem de variáveis do tema.

## Scope boundaries

- O site testado, as capturas, o relatório em HTML e a barra de título do sistema não mudam com o tema.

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

<!-- doctrina:applied-deltas specs/perfil/delta.md=8b3a49a1,8e2f2bde,56654eba,fdf0f555,e9e39d68,775d0500,624c5a4a,a1c1353d,d6278d3a,09920d08,d90b5a5b -->
