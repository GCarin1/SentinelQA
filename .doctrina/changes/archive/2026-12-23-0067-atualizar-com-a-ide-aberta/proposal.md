# Change 0067-atualizar-com-a-ide-aberta — Atualizar com a IDE aberta

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** distribuicao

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

A atualização no Windows falha com o código 2 quando uma IDE ligada ao SentinelQA reabre o processo dele no meio da troca

## What

- `build/installer.nsh`: antes de encerrar os processos, o executável sai do lugar e um arquivo vazio com o mesmo nome guarda os atalhos. A IDE não consegue abrir outro processo no meio da troca.
- Se um arquivo continua preso, a versão anterior volta como estava, e a mensagem diz quais programas fechar.
- `scripts/check-install.mjs`: a release atualiza com uma IDE de mentira que reabre o processo, no Windows, antes de publicar.

## O que já foi conferido

No Wine, com o instalador publicado do beta 6 e um processo do SentinelQA que volta sozinho, a troca terminou com o código 2, o mesmo do relato. Com o instalador corrigido, ela terminou sem erro nas duas repetições, e também sem processo aberto e com um que não volta. Com um arquivo preso por outro programa, os arquivos da versão anterior ficaram idênticos.

## Scope boundaries

- A IDE perde o servidor do SentinelQA durante a troca. Algumas o ligam de novo sozinhas, e outras pedem para reiniciar o servidor.
- Vale a partir da próxima atualização: o instalador que troca é o da versão nova.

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

<!-- doctrina:applied-deltas specs/distribuicao/delta.md=8038f4e3,22d467f5,87c49634,d90b5a5b -->
