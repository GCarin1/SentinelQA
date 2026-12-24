# Dossier — 0083-limites-do-que-o-agente-pode-fazer

**Limites do que o agente pode fazer** · lane product

**Why.** Definir o que o agente não pode fazer e em que sites ele pode entrar

## What changed

- modo-agente: O sistema deve permitir que o usuário defina palavras que o agente não pode acionar e os sites em que ele pode entrar.
- modo-agente: Quando o agente ou a IDE tenta acionar um elemento cujo nome tem uma palavra proibida, o sistema deve recusar a ação, conferindo o nome lido na página e o rótulo informado pela IA.
- modo-agente: Quando o agente chega a um site que não está na lista, o sistema deve voltar, registrar a recusa e não enviar o conteúdo dele à IA.
- modo-agente: Quando o usuário libera uma ação recusada, o sistema deve permitir só aquela ação, uma vez.
- modo-agente: Quando o pedido ao agente cita uma palavra proibida, o sistema deve avisar antes de começar.
- modo-agente: O sistema não deve liberar uma ação recusada por um texto da página, uma resposta da IA, uma orientação escrita ou um pedido da IDE.
- modo-agente: O sistema não deve aplicar os limites do agente a um teste salvo executado pelo usuário.

## How it is known to work

- modo-agente: Botão só com ícone, rótulo diferente, Enter, fluxo salvo, link, redirecionamento, nova aba e requisição são barrados — `test/e2e-agent-limits.test.ts`
- modo-agente: Só o botão de liberar libera, e por uma vez — `test/e2e-agent-limits.test.ts`
- modo-agente: Os limites valem no aplicativo Android — `test/e2e-android-limits.test.ts`
- modo-agente: A palavra vale inteira, sem diferenciar maiúsculas e acentos, e o site vale com a porta — `test/agent-limits.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Limites do agente | `npm run build && xvfb-run -a npx vitest run test/agent-limits.test.ts test/e2e-agent-limits.test.ts test/e2e-android-limits.test.ts` | 1 |

## Scope

- README.md
- src/main/agent-limiter.ts
- src/main/agents/focus.ts
- src/main/android/agent.ts
- src/main/android/driver.ts
- src/main/automation.ts
- src/main/browsers/embedded.ts
- src/main/browsers/external.ts
- src/main/browsers/port.ts
- src/main/driver-scripts.ts
- src/main/driver.ts
- src/main/ide/tools.ts
- src/main/index.ts
- src/preload/index.ts
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/App.tsx
- src/renderer/src/settings/AgentLimitsBlock.tsx
- src/renderer/src/styles/telas.css
- src/renderer/src/unsaved.ts
- src/shared/agent-limits.ts
- src/shared/android.ts
- src/shared/preferences.ts
- src/shared/types.ts
- test/agent-limits.test.ts
- test/e2e-agent-limits.test.ts
- test/e2e-android-limits.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
