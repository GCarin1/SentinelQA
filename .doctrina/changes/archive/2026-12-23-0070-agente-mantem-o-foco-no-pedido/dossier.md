# Dossier — 0070-agente-mantem-o-foco-no-pedido

**Agente mantém o foco no pedido** · lane product

**Why.** O agente se mantém no pedido: não repete o login entre cenários, não insiste no que falhou e abre outro agente quando o pedido cita mais de uma tela

## What changed

- modo-agente: Quando o agente entra no sistema e segue para outro cenário, o sistema deve repetir o login por conta própria e entregar a tela já dentro do sistema.
- modo-agente: Quando a pessoa pede mais de um agente ou mais de um tamanho de tela, o agente deve abrir os outros, cada um com a sua parte do pedido.
- modo-agente: Quando um clique é impedido por algo na frente, o sistema deve dizer o que está na frente.
- modo-agente: Enquanto o agente trabalha, o sistema deve lembrá-lo a cada rodada do pedido, da última orientação e do cenário atual do plano.
- modo-agente: O agente não deve repetir uma ação que já falhou duas vezes com a tela igual, nem seguir sem fim quando não avança; deve parar e dizer o que atrapalhou.
- modo-agente: O sistema não deve abrir outro agente por algo escrito na página testada ou pela IA sem que a pessoa tenha pedido.

## How it is known to work

- modo-agente: O segundo cenário começa dentro do sistema, sem outro login pela IA, e cada teste salvo roda sozinho — `test/e2e-agent-focus.test.ts`
- modo-agente: Um pedido com duas telas abre outro agente na segunda, e cada um salva os próprios testes — `test/e2e-agent-focus.test.ts`
- modo-agente: O agente preso diz o que está na frente do elemento e para com o motivo — `test/e2e-agent-focus.test.ts`
- modo-agente: O lembrete cabe no teto do pedido, e a página não consegue imitá-lo — `test/focus.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Login repetido entre cenários, lembrete do pedido, fim das repetições e divisão em vários agentes | `npm run build && xvfb-run -a npx vitest run test/focus.test.ts test/e2e-agent-focus.test.ts` | 1 |

## Scope

- src/main/agents/focus.ts
- src/main/agents/protocol.ts
- src/main/automation.ts
- src/main/driver.ts
- src/main/driver-scripts.ts
- src/main/browsers/embedded.ts
- test/focus.test.ts
- test/e2e-agent-focus.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
