# Change 0069-acessibilidade-no-aplicativo-android — Acessibilidade no aplicativo Android

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** aplicativo-android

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

Verificar a acessibilidade da tela do aplicativo Android, como já existe na web, e relatar cada problema como bug

## What

- Botão **Acessibilidade** na página Aplicativo, que verifica a tela aberta e lista os problemas com o mesmo painel e os mesmos níveis da web.
- Regras: elemento que se toca sem nome para o leitor de tela, área de toque menor que 48 dp, campo sem rótulo, imagem com nome de arquivo, elementos diferentes com o mesmo nome e contraste baixo medido na captura.
- Cada problema mostra o elemento na tela do celular e vira relato de bug com a imagem.

## Scope boundaries

- Só a tela aberta, por pedido da pessoa. A verificação automática não substitui o TalkBack.
- Conteúdo web dentro do aplicativo fica de fora.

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

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=fc380150,bb1d4659,58192c76,345f13ad,8ee5bb44,d90b5a5b -->
