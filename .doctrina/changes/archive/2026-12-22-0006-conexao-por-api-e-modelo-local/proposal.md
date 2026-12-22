# Change 0006-conexao-por-api-e-modelo-local — Conexão por API e modelo local

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** conectores-de-agente, perfil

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

Conexão por chave de API (Anthropic e compatível com OpenAI) e por modelo local (Ollama e LM Studio), com a chave no cofre do sistema

## What

- Conexão por chave de API com a Anthropic e com serviços compatíveis com a OpenAI
- Conexão com modelos locais no Ollama e no LM Studio
- Chave guardada com a criptografia do sistema operacional, que a interface grava e apaga, mas não lê

## Scope boundaries

- Os conectores por assinatura não mudam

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

<!-- doctrina:applied-deltas specs/conectores-de-agente/delta.md=0c86d0b9,d90b5a5b,741d37e9,35a4d174,aabc3b10,00f11df9,cf435340,9e615e14,9ff9d5d2,3ed99053,73bf9cd2,d7a63871 specs/perfil/delta.md=c794d0e9,e949dbf8,d90b5a5b -->
