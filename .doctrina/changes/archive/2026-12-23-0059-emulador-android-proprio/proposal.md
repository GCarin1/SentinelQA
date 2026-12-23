# Change 0059-emulador-android-proprio — Emulador Android próprio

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

O dono do produto pediu um emulador dentro do aplicativo, para testar um APK sem ter um celular por perto.

## What

A página Aplicativo oferece o emulador oficial do Google. O SentinelQA baixa, confere, instala, liga, mostra a tela dele no lugar da de um celular, desliga e remove.

## Scope boundaries

- Só no Windows. No Mac, a oferta não aparece, e a página continua aceitando um celular ou um emulador já aberto.
- Um emulador só, com Android 13. Outras versões e vários ao mesmo tempo ficam para depois.
- Um teste não liga o emulador sozinho.
- Ver as chamadas de API é a mudança `0060`.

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

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=34b70721,0eb6d1cc,98f77256,6c9d4aa4,d475d837,0461df32,897a63c5,d0c8a455,270f533e,f609e301,d90b5a5b -->
