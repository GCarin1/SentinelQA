# Change 0064-navegador-ja-aberto — Navegador já aberto

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** navegador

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

Usar o Edge ou o Chrome que a pessoa já tem aberto, com o login dela, no agente, na execução e na gravação de testes

## What

- Opções **Edge aberto** e **Chrome aberto** no agente, em Testes > Como executar e na gravação.
- Na primeira vez, a pessoa liga o acesso em edge://inspect/#remote-debugging ou chrome://inspect/#remote-debugging. O aplicativo mostra o passo e copia o endereço.
- A cada ligação, o próprio navegador pergunta e a pessoa autoriza. A ligação vale até ela desligar ou fechar o aplicativo.
- Tudo acontece em abas novas. As outras não são lidas, mudadas nem fechadas.

## Scope boundaries

- A autorização do navegador é total, inclusive sobre os cookies: ficar só nas próprias abas é regra do SentinelQA.
- O agente age com o login real da pessoa. Um aviso diz isso antes da primeira ligação.
- Se a empresa desliga o recurso por política, ele não funciona e não será contornado.
- Já provado com Chromium no Linux: autorização, aba própria, simulação de API e desligar sem fechar o navegador. Falta conferir Edge, Windows, Mac e máquina gerenciada.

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

<!-- doctrina:applied-deltas specs/navegador/delta.md=2e8eecaa,21593730,5bc26f5d,28a33be6,d2fae52d,661770a8,f3acbaa4,4c6ae434,e2883cf9,9d294d32,d90b5a5b -->
