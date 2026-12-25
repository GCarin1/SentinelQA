# Change 0097-testes-api-partir-contrato — Criar testes de API a partir do contrato OpenAPI

- **Status:** applied
- **Applied:** 2026-12-25
- **Date:** 2026-12-25
- **Owner:**
- **Lane:** product (confident; signals: criar, opens with "criar")
- **Affects specs:** testes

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

Criar testes de API a partir do contrato OpenAPI

## What

- A pessoa escolhe um contrato OpenAPI ou Swagger e o SentinelQA cria de uma vez um teste por caso: sucesso, campo obrigatório ausente, limites e tipos inválidos, sem autorização e item inexistente. Um teste só de API roda sem abrir uma página.

## Scope boundaries

- Sem IA: os casos saem das regras do contrato. O status esperado é o declarado, e a tela conta em quantos casos ele é suposto. Corpos que não são JSON e autenticação por cookie ficam de fora, com o motivo na tela. Operações DELETE vêm desmarcadas.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=b38092dc,3a8743d5,4cfd6157,daf5ca3f,e639e51e,d90b5a5b -->
