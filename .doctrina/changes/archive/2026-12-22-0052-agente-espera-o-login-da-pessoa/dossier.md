# Dossier — 0052-agente-espera-o-login-da-pessoa

**Agente espera o login da pessoa** · lane product

**Why.** Quando o sistema exige um login que só a pessoa pode fazer, o agente pausa, avisa e continua depois que ela entrar

## What changed

- modo-agente: Quando o sistema testado exige um login que só a pessoa pode fazer, o agente deve parar, dizer o que falta e continuar quando ela avisar que terminou.
- modo-agente: Quando a pessoa entra no sistema durante a espera, o sistema deve manter esse login nos cenários seguintes da mesma execução, sem gravá-lo em disco.
- modo-agente: O sistema não deve ler a página enquanto a pessoa entra, nem enviar à IA o que ela digitou ou as chamadas que falharam nesse período.

## How it is known to work

- modo-agente: O agente espera a pessoa entrar, continua no mesmo login e a IA não recebe o que ela digitou — `test/e2e-login-wait.test.ts`
- modo-agente: Com a janela oculta, o agente explica o motivo em vez de esperar — `test/e2e-login-wait.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Pausa, aviso, continuação e sessão mantida | `xvfb-run -a npx vitest run test/e2e-login-wait.test.ts test/agent.test.ts` | 1 |

## Scope

- src/main/automation.ts
- src/main/agents/protocol.ts
- src/main/browsers/external.ts
- src/renderer/src/AgentPanel.tsx
- test/e2e-login-wait.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
