# Change 0005-ponte-com-a-ide — Ponte com a IDE

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** ponte-ide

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

Ponte com a IDE: servidor MCP local com navegador, bugs e testes, fila de tarefas e conexão com um clique em Cursor, VS Code e Claude Code

## What

- Servidor MCP local com ferramentas de navegador, bugs, testes, especificações e tarefas, sobre o mesmo motor dos agentes
- Fila de tarefas para a IDE e envio de bug para o agente da IDE escrever
- Conexão com um clique em Cursor, VS Code e Claude Code, sem perder os outros servidores

## Scope boundaries

- Sem extensão de IDE: quem inicia a conversa é a pessoa, na própria IDE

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

<!-- doctrina:applied-deltas specs/ponte-ide/delta.md=53e6c28d,d90b5a5b,f7a50a7f,39f3b786,741d37e9,65aea6f0,26878994,693da8ce,46eaf45b,2c758917,4e55dd92,ad41118b,b2a494b7,bdfe18f2 -->
