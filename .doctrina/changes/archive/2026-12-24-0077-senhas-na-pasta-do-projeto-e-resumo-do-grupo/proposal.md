# Change 0077-senhas-na-pasta-do-projeto-e-resumo-do-grupo — Senhas na pasta do projeto e resumo do grupo

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
- **Affects specs:** projeto-de-testes, testes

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

Senha numérica em JSON e no primeiro campo de um formulário não vai para a pasta do projeto, e o resumo da execução em grupo fica na página Testes

## What

- Senhas em número de JSON e no primeiro campo de um formulário dão lugar ao nome de um dado na pasta do projeto.
- O resultado de uma execução em grupo fica na página Testes.

## Scope boundaries

- A execução agendada continua avisando no canto da tela.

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

<!-- doctrina:applied-deltas specs/projeto-de-testes/delta.md=04747186,8efeeea8,d90b5a5b specs/testes/delta.md=e69dd941,7f5dd29d,d90b5a5b -->
