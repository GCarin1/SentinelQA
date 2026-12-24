# Change 0086-correcoes-da-terceira-auditoria — Correções da terceira auditoria

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
- **Affects specs:** modo-agente, testes, base-de-conhecimento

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

Corrigir os defeitos encontrados na terceira auditoria

## What

- Corrige os defeitos que a terceira auditoria provou no agente, na gravação, nos exemplos, na cobertura, na importação de documentos, na depuração, na observabilidade e na atualização.

## Scope boundaries

- O mascaramento de cartão sem espaços e de celular fica na mudança 0084, que depende de aprovação. Arrastar e passar o mouse continuam sem ser gravados: agora há aviso.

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

<!-- doctrina:applied-deltas specs/base-de-conhecimento/delta.md=316a3a77,f1e14800,e7c38c12 specs/modo-agente/delta.md=c173dbad,abaa5dd4,7631f3e6,2f01c61f,b132b184,7e4f158d,e7c38c12 specs/testes/delta.md=6fad03b5,64ccf408,49575a9b,71ba5a11,e7c38c12 -->
