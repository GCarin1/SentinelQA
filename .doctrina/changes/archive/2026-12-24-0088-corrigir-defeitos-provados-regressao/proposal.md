# Change 0088-corrigir-defeitos-provados-regressao — Corrigir os defeitos provados na regressão do beta 13: senha no relatório HTML, perfil que não importa, ligação de regras ao renomear documento, passos gravados que o editor recusa, repetição e ordem ao importar perfil, e a dobra Navegador e tela do agente

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** chore (confident; signals: renomear)
- **Affects specs:** exportacao, perfil, testes, base-de-conhecimento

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

Corrigir os defeitos provados na regressão do beta 13: senha no relatório HTML, perfil que não importa, ligação de regras ao renomear documento, passos gravados que o editor recusa, repetição e ordem ao importar perfil, e a dobra Navegador e tela do agente

## What

- Relatório sem senhas também com o mascaramento desligado; perfil que volta com senha composta, na mesma ordem e sem repetir fluxos.
- Ligações das regras mantidas ao renomear um documento; cabeçalho vazio fora do teste criado de uma requisição.
- Dobra Navegador e tela do agente, lista de testes ao relatar, última data do gráfico e ícone de Depurar.

## Scope boundaries

- Código Playwright que diverge do aplicativo, sobras de uma gravação interrompida à força e opção sem texto em listas ficam no relatório: mudam arquivos dos projetos ou pedem uma escolha.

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

<!-- doctrina:applied-deltas specs/base-de-conhecimento/delta.md=0078fcbd,8c4a30ed,e7c38c12 specs/exportacao/delta.md=ac95434c,e7c38c12 specs/perfil/delta.md=49922830,abd19f99,e7c38c12 specs/testes/delta.md=70c3ff51,e7c38c12 -->
