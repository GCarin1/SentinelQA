# Change 0101-busca-geral-atalho-teste — Busca geral com atalho: teste, bug, tela, roteiro, página e configuração

- **Status:** applied
- **Applied:** 2026-12-25
- **Date:** 2026-12-25
- **Owner:**
- **Lane:** runtime (signals: configuracao) — opened anyway (--force)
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

Busca geral com atalho: teste, bug, tela, roteiro, página e configuração

## What

- Ctrl+K, ou Buscar na barra lateral, abre uma busca única: testes, testes manuais, bugs, telas, páginas e configurações, por nome ou número. As setas escolhem e Enter abre o item no lugar dele.

## Scope boundaries

- Não procura dentro dos passos dos testes nem no texto do relato, e não usa IA. Com o teclado dentro do site, Ctrl+K continua sendo do site: a barra lateral abre a busca.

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

<!-- doctrina:applied-deltas specs/perfil/delta.md=ceb82b1d,73600303,d90b5a5b -->
