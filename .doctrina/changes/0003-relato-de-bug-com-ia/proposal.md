# Change 0003-relato-de-bug-com-ia — Relato de bug com IA

- **Status:** proposed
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

- [ ] Automated checks pass (`doctrina verify`, or the project's typecheck/test/build).
- [ ] Each criterion this change writes cites the proof that exists — a test, a signed-off [manual] check — or stays [unverified] in a spec that declares `Implementation: planned — <why>` (`doctrina coverage`).

## Open questions

<!-- List unresolved decisions. Empty if none. -->
