# Change 0056-gravar-reexecutar-testes-aplicativo — Gravar e reexecutar testes em aplicativo Android

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** aplicativo-android, testes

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

Gravar e reexecutar testes em aplicativo Android

## What

- A gravação de testes passa a funcionar também no celular, na página Aplicativo, com o mesmo painel do navegador
- O motor de testes ganha uma versão para o celular, com passos próprios: abrir o aplicativo, tocar, segurar, rolar até e voltar para a tela anterior
- Testes de aplicativo ficam na mesma lista dos outros, rodam no aparelho conectado e são exportados só em Gherkin

## Scope boundaries

- O agente no aplicativo fica para a mudança seguinte, com o mesmo motor
- Fora: iPhone, chamadas de API do aplicativo, vídeo da falha, vários aparelhos ao mesmo tempo, comparação de telas e código Playwright
- O que a pessoa faz com o dedo no próprio celular durante a gravação não é gravado
- Sem teste em celular real: só no emulador com Android 9 e no celular simulado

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

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=aa7d14fe,1960953b,72577e8c,40e9e6cb,761f9389,147b62fd,9a6034bf,144907de,b074fe52,52fec49b,5f127978,6e8a622c,ba0d3c76,2673a15f,8149c2b8,f5caa684,d90b5a5b specs/testes/delta.md=b4a2e200,01e3acf6,3e105718,d90b5a5b -->
