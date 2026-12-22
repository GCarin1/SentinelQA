# Dossier — 0018-historico-e-testes-instaveis

**Histórico e testes instáveis** · lane product

**Why.** Mostrar as últimas execuções de cada teste e apontar os instáveis

## What changed

- testes: O sistema deve mostrar as últimas 10 execuções de cada teste, com navegador e ambiente.
- testes: Quando o resultado de um teste muda duas ou mais vezes nas mesmas condições, o sistema deve apontá-lo como instável.

## How it is known to work

- testes: Um defeito corrigido ou uma diferença entre navegadores ou ambientes não conta como instabilidade — `test/test-history.test.ts`
- testes: Um teste que alterna no mesmo ambiente aparece como instável — `test/e2e-environments.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Histórico por teste e regra de instabilidade | `npx vitest run test/test-history.test.ts` | 1 |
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
