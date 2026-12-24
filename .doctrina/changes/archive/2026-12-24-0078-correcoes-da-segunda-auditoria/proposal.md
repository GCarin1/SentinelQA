# Change 0078-correcoes-da-segunda-auditoria — Correções da segunda auditoria

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
- **Affects specs:** testes, projeto-de-testes, perfil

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

Corrigir o que a segunda auditoria encontrou: interromper com página parada, senhas em JSON na pasta do projeto, junção que perde itens, perfil que apaga ambientes e pontos de design

## What

- Correções dos defeitos e dos pontos de design da segunda auditoria.
- A junção de versões não perde mais suítes, ambientes nem testes, como a especificação já pedia.

## Scope boundaries

- Fora: reaproveitar no cofre a chave de nomes com barra, e desfazer uma exclusão em lote que falhe no meio.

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

<!-- doctrina:applied-deltas specs/perfil/delta.md=b89aa5f9,e1734660,d90b5a5b specs/projeto-de-testes/delta.md=649f65ed,2fdcdbf5,ec3993dd,51fa7bbc,d90b5a5b specs/testes/delta.md=a459874f,f89e2987,ed720738,b4e1da47,944d9340,803a5270,d90b5a5b -->
