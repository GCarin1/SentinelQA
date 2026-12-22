# Dossier — 0051-teto-por-pedido-de-ia

**Teto por pedido de IA** · lane product

**Why.** Cada pedido de IA cabe em um teto de tokens: o que não cabe sai por relevância, com aviso, e a observabilidade mostra o tamanho por bloco

## What changed

- modo-agente: Quando o sistema envia um pedido à IA, o sistema deve limitar o tamanho dele ao teto de tokens escolhido para a conexão.
- modo-agente: Quando o que está salvo não cabe no teto, o sistema deve escolher o que tem mais a ver com o pedido e avisar o que ficou de fora.
- modo-agente: Quando as instruções da pessoa ou os elementos da tela não cabem no teto, o sistema deve recusar o pedido com o motivo, em vez de cortá-los.
- observabilidade: Quando o usuário abre uma execução com IA, o sistema deve mostrar quantos pedidos foram feitos, o tamanho do maior e a média de cada parte.
- ponte-ide: O sistema deve informar à IDE que os resultados das ferramentas podem ser grandes, para ela não os trocar por um arquivo.

## How it is known to work

- modo-agente: Com o aplicativo cheio, o pedido cabe no teto e mantém o que tem a ver com ele — `test/budget.test.ts`
- modo-agente: Entre rodadas, o começo do pedido é igual — `test/budget.test.ts`
- modo-agente: O usuário muda o limite na tela, e o agente avisa o que ficou de fora — `test/e2e-lessons.test.ts`
- observabilidade: A execução mostra o tamanho dos pedidos por parte — `test/e2e-lessons.test.ts`
- ponte-ide: As ferramentas informam o tamanho máximo do resultado — `test/e2e-ide.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Orçamento, montador, telas, README | `xvfb-run -a npx vitest run test/budget.test.ts test/agent.test.ts test/e2e-lessons.test.ts test/e2e-ide.test.ts` | 1 |

## Scope

- src/**
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
