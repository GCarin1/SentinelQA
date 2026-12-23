# Change 0043-acessibilidade-nos-testes — Acessibilidade nos testes

- **Status:** applied
- **Applied:** 2026-12-23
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

Acessibilidade WCAG como passo de teste, com limite de gravidade e problemas conhecidos, dentro do aplicativo e no projeto Playwright

## What

Base: documentação do Playwright sobre acessibilidade com axe e a ADR 0011, que já embarca o axe-core.

**Passo de teste.** **A página atende à WCAG** confere a página inteira ou um elemento de uma tela, no estado em que o teste a deixou, como um menu aberto. A pessoa escolhe o nível (A ou AA) e a gravidade mínima.

**Problemas conhecidos.** Um problema pode ser aceito com motivo. Ele continua no resultado, mas não derruba o teste. Um problema novo derruba.

**Resultado.** A falha lista regra, elementos e como corrigir, em português, e cada problema vira bug. A Observabilidade passa a mostrar quantos problemas há por gravidade nas últimas execuções.

**Projeto Playwright.** O passo usa `@axe-core/playwright` por uma função em `core/`, com o mesmo nível, a mesma gravidade e os mesmos problemas aceitos.

## Scope boundaries

- A verificação avulsa da página e do elemento continua como está.
- A verificação automática encontra só parte dos problemas. A tela e o README continuam dizendo que teclado e leitor de tela pedem teste manual.
- Problemas dentro de quadros de outra origem ficam de fora, como hoje.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=d90b5a5b,b1fed6c0,db7b988b,834f7c00,5146c038,cbce5e7d,96235da4,2aa2f874,4704e422,b0335405 -->
