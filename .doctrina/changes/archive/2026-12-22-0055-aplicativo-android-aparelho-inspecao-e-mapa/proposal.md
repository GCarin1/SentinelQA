# Change 0055-aplicativo-android-aparelho-inspecao-e-mapa — Aplicativo Android: aparelho, inspeção e mapa

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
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

Testar aplicativos Android: conectar um celular, instalar o APK, usar a tela espelhada, inspecionar elementos e mapear as telas enquanto a pessoa navega

## What

- Nova página Aplicativo: conexão com celular ou emulador Android, instalação de APK, tela espelhada com toque e digitação, inspeção de elementos e mapa das telas entregue enquanto a pessoa navega. ADR 0015.

## Scope boundaries

- Ficam para as próximas mudanças: relato de bug, mensagens e fechamento do aplicativo, gravação, agente e chamadas de API. iOS fica de fora. Conferido em um emulador Android 9 sem aceleração; faltam celulares reais, versões mais novas do Android e o Windows.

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

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=text:37047207 -->
