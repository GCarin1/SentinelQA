# Change 0028-revisao-de-design-e-ux — Revisão de design e UX

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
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

Revisar o design e a experiência de uso de todas as telas: hierarquia, navegação, estados, transições e respostas visuais

## What

- Nova base visual (tokens, componentes e movimento), barra lateral em grupos e recolhível, tela inicial do navegador, painel de rede recolhível, listas com busca e histórico, menu Mais, diálogos e avisos próprios, abas em Bugs, seções em Configurações, arrastar arquivos em Conhecimento e comparação com o período anterior em Observabilidade

## Scope boundaries

- Nenhuma função sai. Captura de bugs muda só de layout: o que é coletado, mascarado e enviado continua igual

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

<!-- doctrina:applied-deltas specs/navegador/delta.md=d90b5a5b,f8f3eb13,a96e41eb,9243b181,191fd06d,e82b741e,bc24e9a5 -->
