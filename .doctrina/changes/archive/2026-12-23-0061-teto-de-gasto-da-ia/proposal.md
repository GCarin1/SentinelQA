# Change 0061-teto-de-gasto-da-ia — Teto de gasto da IA

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** modo-agente, observabilidade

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

Teto de gasto da IA por execução e por mês, em dólares: avisa em 80% e pausa perguntando em 100%

## What

**Dois limites, em dólar.** Por execução de agente e por mês, em Configurações. Vazios por padrão: nada muda para quem não os define.

**Aos 80%,** o agente mostra um aviso por limite e continua. **Aos 100%,** ele termina a rodada e para antes do próximo pedido à IA. A pessoa escolhe entre aumentar o limite, continuar só aquela execução ou parar. O que já foi salvo fica.

**O mês** é contado resposta a resposta, na hora em que cada uma chega: fechar o aplicativo ou virar o mês não perde nem desloca o gasto. Ele soma tudo o que este computador gastou com IA desde o dia 1º: agentes, textos de bug e correções de teste. Esgotado, um pedido novo é recusado com o motivo. Um modelo local continua, porque não é cobrado.

**O custo** vem da conexão, quando ela informa. Na chave de API, vem do consumo pelo preço que a pessoa informa para aquele modelo. Sem um nem outro, é desconhecido: não conta no limite, e a tela diz isso.

A correção de teste por IA passa a entrar no histórico com o consumo dela.

## Scope boundaries

- O valor é uma estimativa. Na assinatura, é o preço equivalente da API, não o que a pessoa paga.
- O gasto pode passar do limite pelo custo de uma rodada de cada agente em andamento: o custo só é conhecido depois da resposta.
- O trabalho que a IDE conduz sozinha não é medido nem parado.
- Os preços não vêm preenchidos nem são consultados na internet.
- Limites e preços são deste computador e não vão no perfil exportado.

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

<!-- doctrina:applied-deltas specs/modo-agente/delta.md=fde64b3b,5cc8e531,943a07b5,be0c62f2,ddf7b69c,01610de3,051684ba,f35138b2,e919ba1f,d90b5a5b specs/observabilidade/delta.md=86f184ef,3bf76996,65418fa4,46c3d075,d90b5a5b -->
