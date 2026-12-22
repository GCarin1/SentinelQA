# Change 0033-status-do-bug-e-reteste — Status do bug e reteste

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** captura-de-bugs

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

Status do bug (aberto, corrigido, validado) e botão Retestar, que reexecuta o teste ligado ao bug ou reabre a página dele

## What

- Cada bug tem um status: aberto, corrigido ou validado. A lista filtra por status e abre nos que não estão validados. Retestar executa o teste ligado ao bug e sugere o status pelo resultado, sem mudar nada sozinho; sem teste ligado, abre a página do bug no Navegador para a pessoa conferir. O status vai no Markdown e no perfil. Bugs já salvos começam como abertos.

## Scope boundaries

- Não sincroniza o status com Jira ou Businessmap: esses itens continuam como foram criados.
- Não muda a evidência nem o texto do bug.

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=28f43424,f9ff96c0,6e714e80,90a7e793,d1b12106,2c907814,de04abbe,d90b5a5b -->
