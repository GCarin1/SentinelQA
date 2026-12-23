# Change 0062-sentinelqa-para-mac — SentinelQA para Mac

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

Gerar e publicar o SentinelQA também para Mac (Apple Silicon e Intel), com instalação pelo Terminal ou pelo dmg e atualização pelo aplicativo

## What

- Instaladores `.dmg` e `.zip` para Apple Silicon e Intel, ao lado do instalador do Windows, na mesma release.
- Comando de instalação pelo Terminal, com conferência do SHA256 e sem o bloqueio da primeira abertura.
- Atualização pelo próprio aplicativo no Mac, com troca depois de fechar e volta à versão anterior se falhar.
- Diferenças do sistema: menu com copiar e colar, PATH do Terminal para achar Claude Code, Cursor e Node, Chrome e Edge em Aplicativos, Git da Apple, VS Code e ferramenta do Android.

## Scope boundaries

- Sem a conta paga da Apple: o `.dmg` exige liberar a primeira abertura em Ajustes (ADR 0017).
- Os testes de ponta a ponta não rodam em um Mac. A release gera, instala e abre o aplicativo nos dois processadores.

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

<!-- doctrina:applied-deltas specs/distribuicao/delta.md=3b17ffd2,dba53b01,c9062ba5,6ceba842,ef5fcf9a,a70098a1,cb2a5791,b0968650,f40c8487,80f885fb,d90b5a5b -->
