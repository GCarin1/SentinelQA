# Dossier — 0017-ambientes-de-teste

**Ambientes de teste** · lane product

**Why.** Executar o mesmo teste em ambientes com endereços diferentes

## What changed

- testes: Quando o usuário escolhe um ambiente, o sistema deve executar os testes nos endereços dele, sem alterar os testes salvos.
- testes: O sistema não deve executar um teste em outro endereço quando o ambiente escolhido não existe mais; deve avisar.

## How it is known to work

- testes: Site e API são trocados pelos do ambiente, e endereços de terceiros ficam como estão — `test/environments.test.ts`
- testes: O mesmo teste passa em homologação e falha em produção, onde a tela é outra — `test/e2e-environments.test.ts`
- testes: Os ambientes acompanham o perfil exportado — `test/profile.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Trocar endereços na execução e registrar o ambiente | `npx vitest run test/environments.test.ts` | 1 |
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
