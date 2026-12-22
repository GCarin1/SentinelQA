# Dossier — 0004-modo-agente-base-conhecimento

**Modo agente com base de conhecimento e testes reexecutáveis, com escolha do navegador e vários agentes em paralelo** · lane product

**Why.** Modo agente com base de conhecimento e testes reexecutáveis, com escolha do navegador e vários agentes em paralelo

## What changed

- modo-agente: Quando o usuário orienta um agente em execução, o sistema deve entregar a orientação só a esse agente.
- modo-agente: Enquanto houver agentes em execução, o sistema deve permitir iniciar outros em navegadores e viewports diferentes.
- modo-agente: O agente não deve abrir endereços nem enviar requisições diretas a servidores que não estejam no pedido nem sejam usados pela página testada.

## How it is known to work

- modo-agente: Três agentes trabalham ao mesmo tempo em navegadores e viewports diferentes, e cada um salva o próprio teste — `test/e2e-parallel.test.ts`
- modo-agente: Um pedido para sair do sistema testado é bloqueado com o motivo — `test/e2e-agent.test.ts`
- testes: Os testes salvos rodam no Chrome, em paralelo e sem IA — `test/e2e-parallel.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Motor de automação sobre navegador embutido e externos | `npm run typecheck` | 1 |
| 2. Agentes em paralelo, base de conhecimento e testes salvos | `npm test` | 1 |
| 3. Telas Agente, Testes e Conhecimento | `npm run build && xvfb-run -a npm run test:e2e` | 1 |

## Scope

- src/main/browsers
- src/main/driver.ts
- src/main/driver-scripts.ts
- src/shared/browsers.ts
- src/shared/steps.ts
- src/main/automation.ts
- src/main/agents
- src/main/store.ts
- src/main/index.ts
- src/main/exporter.ts
- src/shared
- src/preload
- src/renderer
- test

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
