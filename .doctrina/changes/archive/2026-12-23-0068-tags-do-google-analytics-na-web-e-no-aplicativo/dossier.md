# Dossier — 0068-tags-do-google-analytics-na-web-e-no-aplicativo

**Tags do Google Analytics na web e no aplicativo** · lane product

**Why.** Conferir o tagueamento do Google Analytics na web e no aplicativo Android: ver os eventos enviados, os parâmetros e o que falta em relação ao esperado

## What changed

- aplicativo-android: Quando o usuário pede para ver as tags, o sistema deve reabrir o aplicativo escolhido e mostrar os eventos que o Firebase Analytics anota no registro do Android, só desse aplicativo.
- aplicativo-android: Quando a leitura das tags termina, o sistema deve devolver o registro do Android ao que era.
- navegador: Quando a página envia um evento ao Google Analytics 4, o sistema deve mostrar o nome, os parâmetros, os itens, o consentimento e o ID de medição, sem alterar o envio.
- navegador: Quando o usuário busca um evento que não foi enviado, o sistema deve permitir relatar a falta dele como bug.
- testes: Quando um teste tem o passo de evento do Google Analytics, o sistema deve esperar o evento com os valores informados, na web e no aplicativo, e dizer o parâmetro que veio diferente.

## How it is known to work

- aplicativo-android: Os eventos do aplicativo aparecem com os valores, sem os de outro aplicativo nem os de antes — `test/e2e-tags.test.ts`
- aplicativo-android: Terminar desliga o registro detalhado do Firebase — `test/e2e-tags.test.ts`
- navegador: A aba Tags mostra os eventos enviados por sendBeacon e fetch, agrupados ou por um servidor próprio, com o consentimento — `test/e2e-tags.test.ts`
- navegador: Um evento que falta vira relato com os eventos que saíram — `test/e2e-tags.test.ts`
- testes: O passo espera um evento que sai depois da ação e aponta o valor errado, no navegador embutido, no Chrome e no aplicativo — `test/e2e-tags.test.ts`
- testes: O código Playwright exportado confere o mesmo evento — `test/e2e-tags.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Ler os eventos na web e no aplicativo, e mostrar com relato de bug | `npm run build && xvfb-run -a npx vitest run test/analytics.test.ts test/android-driver.test.ts` | 1 |
| 2. Conferir um evento em um teste, na gravação, no agente e no código exportado | `npm run build && xvfb-run -a npx vitest run test/e2e-tags.test.ts test/project-files.test.ts` | 1 |

## Scope

- src/shared/analytics.ts
- src/shared/analytics-rules.ts
- src/main/android/tags.ts
- src/main/browsers/embedded.ts
- src/main/browsers/external.ts
- src/renderer/src/TagList.tsx
- src/renderer/src/LogsPanel.tsx
- src/renderer/src/AppPage.tsx
- README.md
- src/shared/steps.ts
- src/main/driver.ts
- src/main/android/driver.ts
- src/main/recorder.ts
- src/main/agents/protocol.ts
- src/shared/project-code.ts
- test/e2e-tags.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
