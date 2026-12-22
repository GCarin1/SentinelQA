# Change 0003-relato-de-bug-com-ia — Relato de bug com IA

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** captura-de-bugs, conectores-de-agente, exportacao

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

Relatar bugs de interface e API com apoio do Claude ou Cursor por assinatura, mascaramento opcional e exportação em Markdown

## What

- Relato de bug por elemento e por requisição, texto pela IA da assinatura Claude ou Cursor, mascaramento opcional, armazenamento local e exportação em Markdown

## Scope boundaries

- Sem ponte MCP, API, modelo local, Jira, Businessmap e Obsidian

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=52718ebb,50df16bb,9b1f9817,e8073173,2310546f,9fe5897b,12dfaab7,63cfbb3d,d90b5a5b,968b55a5,93e21d29 specs/conectores-de-agente/delta.md=39f3b786,9aa5c3e0,9ca90dc2,d90b5a5b specs/exportacao/delta.md=b813aaf4,d90b5a5b,e7f74a1e,4be01ae4 -->
