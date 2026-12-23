# Change 0066-reinstalar-terminal-logo-depois — Reinstalar pelo terminal logo depois de desinstalar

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

Reinstalar pelo terminal logo depois de desinstalar deixa o SentinelQA sem arquivos e ele não abre: o instalador precisa esperar a desinstalação e conferir os arquivos, e a falta do componente do Android não pode impedir a abertura

## What

- `scripts/install.ps1` espera uma desinstalação em andamento, confere os arquivos depois de instalar, tenta mais uma vez e informa o que falta.
- `scripts/check-terminal.ps1` desinstala e reinstala em seguida, no Windows da release.
- O auxiliar do Android só é lido ao conectar um celular. Sem ele, o resto do aplicativo abre.
- Uma instalação incompleta pede para instalar de novo, em vez de mostrar só o erro do arquivo.

## Scope boundaries

- O instalador baixado à mão não muda: ele não espera uma desinstalação aberta.
- A espera depende de o Windows deixar ver os processos do usuário. Sem isso, vale só a conferência dos arquivos.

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

<!-- doctrina:applied-deltas specs/distribuicao/delta.md=ae9f0647,451a2531,ce5bfdb9,2b050cbb,d14ab40e,d90b5a5b -->
