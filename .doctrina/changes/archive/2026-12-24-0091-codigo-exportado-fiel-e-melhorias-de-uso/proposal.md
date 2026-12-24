# Change 0091-codigo-exportado-fiel-e-melhorias-de-uso — Código exportado fiel e melhorias de uso

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
- **Affects specs:** testes, projeto-de-testes, exportacao, modo-agente, perfil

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

Código Playwright igual ao aplicativo, gravação do projeto protegida contra fechamento à força, opção vazia em listas, busca por pasta, busca das configurações, Configurar no aviso do Jira, Abrir o teste no resumo do agente e Pedir ao agente nas regras sem teste

## What

- O código Playwright exportado e o do projeto conferem texto, valor e opção como o aplicativo. A gravação do projeto pode ser completada depois de um fechamento à força, e projetos já criados recebem o código novo ao abrir. A opção vazia de uma lista pode ser salva. Cinco atalhos de uso: busca de testes por pasta, busca das Configurações que aponta outras páginas, Configurar no aviso de destino, Abrir o teste no resumo do agente e Pedir ao agente nas regras sem teste.

## Scope boundaries

- O código alterado à mão continua como está. O .gitignore de projetos já criados não muda.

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

<!-- doctrina:applied-deltas specs/exportacao/delta.md=fbe38bc5,bf9d9363,d90b5a5b specs/modo-agente/delta.md=26d637d9,6460e44f,a6eead4a,75b67ae6,d90b5a5b specs/perfil/delta.md=ed09cf78,f7e260fc,d90b5a5b specs/projeto-de-testes/delta.md=42c68115,5c155924,069964ce,f1652950,d90b5a5b specs/testes/delta.md=7c97ada8,5f89906c,561f3345,518e171f,d90b5a5b -->
