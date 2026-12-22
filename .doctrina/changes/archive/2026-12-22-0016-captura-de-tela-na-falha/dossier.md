# Dossier — 0016-captura-de-tela-na-falha

**Captura de tela na falha** · lane product

**Why.** Guardar a captura de tela do momento em que um teste falha

## What changed

- testes: Quando um teste falha, o sistema deve guardar a tela daquele momento, mostrá-la junto do resultado e incluí-la no relatório em HTML.
- testes: Quando o resultado de um teste muda ou é descartado, o sistema deve apagar a captura da falha anterior.

## How it is known to work

- testes: A captura existe só enquanto a falha é o último resultado — `test/failure-image.test.ts`
- testes: Uma falha no Chrome e outra no navegador embutido mostram a tela do momento — `test/e2e-environments.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Guardar e exportar a captura | `npx vitest run test/failure-image.test.ts` | 1 |
| 2. Interface e prova no aplicativo | `npm run build` | 1 |

## Scope

- src/shared/**
- src/main/**
- src/preload/index.ts
- src/renderer/src/**
- test/**
- README.md
- README.md — added: Beta 7, entregue em conjunto
- src/main/automation.ts — added: Beta 7, entregue em conjunto
- src/main/browsers/embedded.ts — added: Beta 7, entregue em conjunto
- src/main/browsers/external.ts — added: Beta 7, entregue em conjunto
- src/main/browsers/port.ts — added: Beta 7, entregue em conjunto
- src/main/ide/tools.ts — added: Beta 7, entregue em conjunto
- src/main/index.ts — added: Beta 7, entregue em conjunto
- src/main/profile.ts — added: Beta 7, entregue em conjunto
- src/main/store.ts — added: Beta 7, entregue em conjunto
- src/preload/index.ts — added: Beta 7, entregue em conjunto
- src/renderer/src/SettingsPage.tsx — added: Beta 7, entregue em conjunto
- src/renderer/src/TestsPage.tsx — added: Beta 7, entregue em conjunto
- src/renderer/src/styles.css — added: Beta 7, entregue em conjunto
- src/shared/report.ts — added: Beta 7, entregue em conjunto
- src/shared/steps.ts — added: Beta 7, entregue em conjunto
- src/shared/types.ts — added: Beta 7, entregue em conjunto
- test/e2e-record.test.ts — added: Beta 7, entregue em conjunto
- test/profile.test.ts — added: Beta 7, entregue em conjunto
- src/renderer/src/EnvironmentSettings.tsx — added: Beta 7, entregue em conjunto
- src/renderer/src/TestHistory.tsx — added: Beta 7, entregue em conjunto
- src/shared/environments.ts — added: Beta 7, entregue em conjunto
- src/shared/history.ts — added: Beta 7, entregue em conjunto
- test/e2e-environments.test.ts — added: Beta 7, entregue em conjunto
- test/environments.test.ts — added: Beta 7, entregue em conjunto
- test/failure-image.test.ts — added: Beta 7, entregue em conjunto
- test/test-history.test.ts — added: Beta 7, entregue em conjunto

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
