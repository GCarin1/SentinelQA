# Change 0070-agente-mantem-o-foco-no-pedido — Agente mantém o foco no pedido

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** modo-agente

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

O agente se mantém no pedido: não repete o login entre cenários, não insiste no que falhou e abre outro agente quando o pedido cita mais de uma tela

## What

- O aplicativo guarda o login que o agente fez e o repete no começo dos próximos cenários. A IA recebe a tela já dentro do sistema, e uma nova tentativa de entrar é recusada com a explicação.
- Cada pedido à IA termina com um lembrete: o que a pessoa pediu, a última orientação, a tela do agente, o cenário atual do plano e o que não repetir.
- Uma ação que falhou duas vezes com a tela igual não é executada de novo. Depois de nove rodadas sem nada novo, o agente para e diz o que atrapalhou.
- Quando a pessoa cita mais de um agente ou tamanho de tela, o agente abre os outros, cada um com a sua parte. Só o texto dela decide isso.
- O motivo de um clique impedido passa a dizer o que está na frente.
- Uma captura de tela não acontece mais no meio de um clique do navegador embutido, que perdia o clique com a página fora da vista.

## Scope boundaries

- Aplicativos Android continuam sem repetir o login entre cenários.
- Um agente não troca o tamanho da própria tela no meio do trabalho.
- Um cenário sobre o próprio login começa do lado de fora, como antes.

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

<!-- doctrina:applied-deltas specs/modo-agente/delta.md=3d92e592,9b4ddcb4,d108c787,31b1e388,af09422a,34e6fe9c,b624fe75,b89e5686,e69d8460,99483dd8,d90b5a5b -->
