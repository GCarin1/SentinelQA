# Change 0050-orcamento-de-contexto — Orçamento de contexto

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** conectores-de-agente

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

O agente reenvia as mesmas instruções e referências a cada rodada e paga o preço cheio por elas. O consumo que as APIs informam é descartado, então a economia não pode ser medida. O teto por pedido saiu na 0051; aqui ficam as duas partes que mudam os conectores.

## What

- Leitura do consumo na resposta da Anthropic, da OpenAI ou compatível, do Ollama, do LM Studio e dos CLIs que o informam.
- Pedido à Anthropic em dois blocos, com cache de 5 minutos no fim do primeiro.

## Scope boundaries

- Nada muda no guarda e no envio de chaves, nos endereços, no login das assinaturas nem no texto enviado. Os CLIs e a IDE continuam cuidando do próprio cache.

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

<!-- doctrina:applied-deltas specs/conectores-de-agente/delta.md=11ccf3d7,27edef8b,b151dfb4,d2b8f427,aa60fe2c,d90b5a5b -->
