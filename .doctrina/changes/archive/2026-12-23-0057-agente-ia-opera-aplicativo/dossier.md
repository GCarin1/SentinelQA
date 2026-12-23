# Dossier — 0057-agente-ia-opera-aplicativo

**O agente de IA opera um aplicativo Android no celular conectado e salva testes** · lane product

**Why.** O agente de IA opera um aplicativo Android no celular conectado e salva testes

## What changed

- aplicativo-android: Enquanto um agente usa o celular, o sistema deve recusar testes, gravações, mapas e toques da pessoa, exceto os toques feitos quando o agente a espera.
- aplicativo-android: Quando o celular é desconectado durante o trabalho de um agente, o sistema deve encerrar o agente com o motivo.
- modo-agente: Quando o usuário escolhe um aplicativo Android em vez de um site, o sistema deve permitir que o agente o use no celular conectado e salve um teste por cenário.
- modo-agente: Quando o agente observa um defeito em um aplicativo, o sistema deve anotá-lo na conversa, com a severidade, sem criar um bug.
- modo-agente: O agente não deve abrir um aplicativo diferente do escolhido, nem enviar à IA o que aparece em outros aplicativos do celular.
- modo-agente: O sistema não deve enviar à IA o que está escrito em um campo de senha do aplicativo.

## How it is known to work

- aplicativo-android: A imagem não aceita toques enquanto o agente trabalha e volta a aceitar quando ele espera a pessoa — `test/e2e-android-agent.test.ts`
- aplicativo-android: A desconexão encerra o agente com o motivo — `test/e2e-android-agent.test.ts`
- modo-agente: O agente usa o aplicativo no celular, anota o defeito e salva um teste que passa sem chamar a IA — `test/e2e-android-agent.test.ts`
- modo-agente: O elemento achado depois de rolar entra no teste com a rolagem até ele — `test/e2e-android-agent.test.ts`
- modo-agente: Abrir outro aplicativo é recusado com o motivo — `test/e2e-android-agent.test.ts`
- modo-agente: A senha e o conteúdo de outros aplicativos ficam fora do pedido à IA — `test/app-agent.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Leitura da tela e vocabulário do agente no aplicativo | `npx vitest run test/app-agent.test.ts test/reuse.test.ts` | 1 |
| 2. Motor do agente, reserva do celular e telas | `npm run build && xvfb-run -a npx vitest run test/e2e-android-agent.test.ts` | 1 |

## Scope

- src/main/android/agent.ts
- src/main/agents/protocol.ts
- src/shared/reuse.ts
- src/main/automation.ts
- src/main/android/index.ts
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/AgentPhone.tsx

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
