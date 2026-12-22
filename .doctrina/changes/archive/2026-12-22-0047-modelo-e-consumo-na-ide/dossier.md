# Dossier — 0047-modelo-e-consumo-na-ide

**Modelo e consumo na IDE** · lane product

**Why.** Escolher modelo, esforço e contexto da IDE no aplicativo e mostrar o consumo estimado dos pedidos feitos a ela

## What changed

- ponte-ide: Quando o usuário escolhe modelo, esforço ou contexto para uma IDE, o sistema deve criar nela um agente com essa escolha e pedir que ele atenda os próximos pedidos.
- ponte-ide: Quando a IDE responde a um pedido, o sistema deve registrar o consumo como estimativa pelo texto trocado, e o custo só quando o usuário informou os preços.
- ponte-ide: O sistema não deve alterar um agente da IDE que não criou.

## How it is known to work

- ponte-ide: O modelo escolhido vira o agente da IDE no formato dela, e a escuta com o modelo antigo termina — `test/ide-model.test.ts`
- ponte-ide: A observabilidade mostra tokens ou custo da IDE como estimativa — `test/e2e-ide.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Escolha do modelo, arquivo do agente e estimativa | `xvfb-run -a npx vitest run test/ide-model.test.ts test/metrics.test.ts test/e2e-ide.test.ts` | 1 |

## Scope

- src/**
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
