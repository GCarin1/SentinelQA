# Change 0072-depurar-e-editar-um-teste-ao-vivo — Depurar e editar um teste ao vivo

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** runtime (signals: depurar) — opened anyway (--force)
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

Depurar um teste durante a edição: avançar um passo de cada vez quando a pessoa clicar, e incluir, editar ou remover passos com o navegador parado naquele ponto

## What

- **Depurar**, no detalhe do teste e no construtor, abre a página ao lado dos passos e espera. Cada passo roda quando a pessoa clica em **Avançar** ou aperta F10.
- Também dá para ir até o fim ou até um passo, pausar, pular, rodar só um passo, continuar de outro ponto e recomeçar.
- Os passos continuam editáveis com a página parada: o que muda vale no próximo avanço, e um passo novo entra no ponto em que a execução parou.
- **Pegar elemento** escolhe na própria página ao lado. Salvar não encerra a depuração.
- Um teste de aplicativo Android usa o celular conectado, espelhado ao lado.

## Scope boundaries

- A depuração usa o navegador embutido, qualquer que seja o navegador escolhido para as execuções.
- Ela não grava resultado: só a execução normal muda o último resultado, o histórico e as imagens aprovadas.
- Gravar a partir de um passo fica para fora da depuração.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=70d1d460,ef069a8f,ee00faa5,92bab02f,d151f95e,b513b6ca,5bab0e3f,2fb6066e,d90b5a5b -->
