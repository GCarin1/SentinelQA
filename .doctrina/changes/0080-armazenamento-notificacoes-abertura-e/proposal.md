# Change 0080-armazenamento-notificacoes-abertura-e — Armazenamento, notificações, abertura e diagnóstico

- **Status:** proposed
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** chore (signals: limpar)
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

Ver e limpar o armazenamento, escolher as notificações, o que acontece ao abrir o aplicativo e gerar um diagnóstico sem dados pessoais

## What

- Mostra e limpa o espaço usado, escolhe os avisos do sistema e o que abrir ao iniciar, e gera um diagnóstico sem dados da pessoa.

## Scope boundaries

- A limpeza só tira vídeos, telas de falha e histórico. Testes, bugs, documentos e o gasto do mês ficam. O diagnóstico é salvo em arquivo e nunca é enviado.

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
