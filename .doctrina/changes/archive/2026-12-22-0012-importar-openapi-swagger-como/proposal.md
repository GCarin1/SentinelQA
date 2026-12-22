# Change 0012-importar-openapi-swagger-como — Importar OpenAPI e Swagger como especificação resumida

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** base-de-conhecimento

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

Importar OpenAPI e Swagger como especificação resumida

## What

- Um arquivo OpenAPI 3 ou Swagger 2, em JSON ou YAML, entra na base de conhecimento como resumo em português por operação, com parâmetros, corpo, limites, respostas e autenticação.

## Scope boundaries

- Não busca o arquivo por endereço nem segue referências para outros arquivos.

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

<!-- doctrina:applied-deltas specs/base-de-conhecimento/delta.md=d90b5a5b,7cb1c80b,a5896e59,6cc17bfe -->
