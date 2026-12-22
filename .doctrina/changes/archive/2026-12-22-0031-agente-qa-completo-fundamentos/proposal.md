# Change 0031-agente-qa-completo-fundamentos — Agente de QA completo: fundamentos de ISTQB, contexto por pedido, dúvidas entre documento e tela, vários cenários com testes negativos por execução e métodos reutilizáveis entre os testes

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** modo-agente, base-de-conhecimento, testes, perfil, ponte-ide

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

Agente de QA completo: fundamentos de ISTQB, contexto por pedido, dúvidas entre documento e tela, vários cenários com testes negativos por execução e métodos reutilizáveis entre os testes

## What

- O agente recebe fundamentos de teste alinhados ao ISTQB, planeja os cenários e, ao explorar, inclui testes negativos e salva um teste por cenário
- O pedido aceita um contexto opcional e documentos de referência; sem endereço no pedido, vale o site aberto no navegador
- Divergência entre documento e tela vira uma dúvida com os dois lados, que o usuário responde, copia ou descarta
- Sequências de passos viram métodos com parâmetros, guardados uma vez, reutilizados pelos testes e exportados em um arquivo comum

## Scope boundaries

<!-- Anything adjacent that this change deliberately does NOT touch. -->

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

<!-- doctrina:applied-deltas specs/base-de-conhecimento/delta.md=3b9a7094,c44f9093,1e205672,61642770,d90b5a5b specs/modo-agente/delta.md=923778db,bc1434bd,d1d8d810,9aa41edf,e19debda,86530d75,a72da1f5,8d26a864,2ef2527a,e46701be,6d645109,55157711,038a6362,d90b5a5b specs/perfil/delta.md=db4bc2db,c6b744a4,d90b5a5b specs/ponte-ide/delta.md=cfdeefe3,1530a65f,d90b5a5b specs/testes/delta.md=195c392f,32852ba7,93f6aaca,ae9e3fb0,25e0dc1e,ef3e0f5a,fcdce68f,015dcd7b,973ddd4b,5ad16891,2e0da708,fd76d9f3,d90b5a5b -->
