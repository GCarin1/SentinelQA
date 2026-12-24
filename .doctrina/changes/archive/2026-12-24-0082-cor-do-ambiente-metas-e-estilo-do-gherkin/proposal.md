# Change 0082-cor-do-ambiente-metas-e-estilo-do-gherkin — Cor do ambiente, metas e estilo do Gherkin

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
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

Escolher uma cor por ambiente, as metas de qualidade e o estilo do Gherkin

## What

- Mostra o ambiente por cor, compara a qualidade com metas e padroniza o idioma, as etiquetas e o nome dos testes.

## Scope boundaries

- As opções ficam no projeto e acompanham a pasta. O idioma só muda as palavras-chave do Gherkin. A cor vem sempre com o nome do ambiente.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=a86708f6,d5fb3b97,97efeb9f,1247f46d,66f45345,324b8b2c,d91e9026,009bcec5,5db83d80,30c1ca2c,94bd7803,d90b5a5b -->
