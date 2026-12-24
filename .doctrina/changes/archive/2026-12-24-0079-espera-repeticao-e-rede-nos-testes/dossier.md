# Dossier — 0079-espera-repeticao-e-rede-nos-testes

**Espera, repetição e rede nos testes** · lane product

**Why.** Configurar o tempo de espera dos testes no geral e por ambiente, repetir um teste antes de dá-lo como falho e simular condições de rede

## What changed

- testes: O sistema deve permitir que o usuário defina o tempo de espera dos passos, com um valor próprio por ambiente que vale mais que o geral.
- testes: O sistema deve permitir que o usuário escolha a rede do navegador entre normal, lenta e sem conexão, no teste e no navegador embutido.
- testes: Quando um teste falha e a repetição está ligada, o sistema deve executá-lo de novo até o limite escolhido, guardar uma execução só e manter a primeira falha.
- testes: Quando um teste passa só na repetição, o sistema deve contá-lo como aprovado e indicar que ele é instável.
- testes: O sistema não deve repetir um teste quando falta algo que só a pessoa resolve, nem depois que a pessoa interrompe.
- testes: O sistema não deve deixar a rede escolhida para um teste valendo no navegador depois que ele termina ou é interrompido.

## How it is known to work

- testes: A espera do ambiente vale mais que a geral, e a página que não abre diz o prazo — `test/e2e-execution.test.ts`
- testes: A repetição guarda uma execução e a primeira falha, e não repete o que só a pessoa resolve — `test/execution.test.ts`
- testes: A rede muda de verdade, aparece na tela e volta ao normal no fim — `test/e2e-execution.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Espera, repetição e rede na execução, na tela e nos relatórios | `npm run build && xvfb-run -a npx vitest run test/execution.test.ts test/e2e-execution.test.ts` | 1 |

## Scope

- README.md
- src/main/android/driver.ts
- src/main/automation.ts
- src/main/browsers/embedded.ts
- src/main/browsers/external.ts
- src/main/browsers/port.ts
- src/main/driver.ts
- src/main/ide/tools.ts
- src/main/index.ts
- src/main/profile.ts
- src/main/store.ts
- src/preload/index.ts
- src/renderer/src/BrowserPage.tsx
- src/renderer/src/BugDetail.tsx
- src/renderer/src/BugForm.tsx
- src/renderer/src/DataPage.tsx
- src/renderer/src/LogsPanel.tsx
- src/renderer/src/ObservabilityPage.tsx
- src/renderer/src/RunOptions.tsx
- src/renderer/src/SuitesPage.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/TestHistory.tsx
- src/renderer/src/TestsPage.tsx
- src/renderer/src/WatchBar.tsx
- src/renderer/src/settings/RunBlock.tsx
- src/renderer/src/styles/telas.css
- src/renderer/src/ui/Zoom.tsx
- src/shared/condition.ts
- src/shared/environments.ts
- src/shared/history.ts
- src/shared/markdown.ts
- src/shared/methods.ts
- src/shared/report.ts
- src/shared/schedule.ts
- src/shared/steps.ts
- src/shared/test-bug.ts
- src/shared/test-list.ts
- src/shared/types.ts
- test/e2e-execution.test.ts
- test/execution.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
