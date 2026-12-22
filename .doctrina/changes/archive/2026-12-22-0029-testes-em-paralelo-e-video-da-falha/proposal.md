# Change 0029-testes-em-paralelo-e-video-da-falha — Testes em paralelo e vídeo da falha

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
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

Executar todos escolhe quantos testes rodam juntos, mostra o andamento do grupo, interrompe tudo de uma vez e distribui as janelas; e um teste que falha em navegador externo guarda o vídeo da execução

## What

- O número de testes simultâneos em navegadores externos passa a ser escolhido (1 a 6); antes era fixo em 3
- Uma execução em grupo mostra o andamento e pode ser interrompida inteira; janelas visíveis não se empilham
- Com a opção ligada, o teste que falha em navegador externo guarda o vídeo da execução, que pode ser visto e salvo em arquivo

## Scope boundaries

- O navegador embutido continua com um teste por vez e sem vídeo
- O vídeo não entra no relato de bug, no relatório nem no perfil: fica no computador até a pessoa salvar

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

<!-- doctrina:applied-deltas specs/testes/delta.md=1f2b382d,dd2efd55,3d7c74be,1315b04e,0674b98e,50616460,b89bdcf5,6bde1288,d90b5a5b -->
