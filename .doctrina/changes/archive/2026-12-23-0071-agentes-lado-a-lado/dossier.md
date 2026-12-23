# Dossier — 0071-agentes-lado-a-lado

**Agentes lado a lado** · lane product

**Why.** Ver todos os agentes lado a lado na mesma tela ou um só ao clicar, com título do que cada um faz e sem abrir janela à parte

## What changed

- modo-agente: Enquanto houver mais de um agente, o sistema deve mostrar todos lado a lado, sem rolagem, com a imagem atual de cada um.
- modo-agente: Quando a pessoa clica em um agente, o sistema deve mostrar só ele e oferecer a volta para todos.
- modo-agente: Quando um agente começa, o sistema deve dar a ele um título do trabalho e usá-lo na lista, no histórico e nos bugs.
- modo-agente: O sistema não deve usar o texto do pedido como título, porque ele pode ter dados de acesso.
- modo-agente: O sistema não deve abrir a janela de um navegador externo para um agente sem que a pessoa marque a opção.

## How it is known to work

- modo-agente: Três agentes aparecem juntos e inteiros na tela, um clique mostra só um, e o controle volta para todos — `test/e2e-agent-focus.test.ts`
- modo-agente: A lista mostra o título e não traz o pedido — `test/e2e-agent-focus.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Visão lado a lado, um só ao clicar, título e trabalho sem janela | `npm run build && xvfb-run -a npx vitest run test/e2e-agent-focus.test.ts test/e2e-parallel.test.ts` | 1 |

## Scope

- src/renderer/src/AgentGrid.tsx
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/App.tsx
- src/renderer/src/styles/telas.css
- src/main/automation.ts
- src/shared/types.ts
- README.md
- test/e2e-agent-focus.test.ts
- test/e2e-parallel.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
