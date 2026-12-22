# Dossier — 0020-dados-por-ambiente

**Dados por ambiente** · lane product

**Why.** Usar dados diferentes em cada ambiente de teste

## What changed

- testes: Quando um passo usa um dado do ambiente, o sistema deve preenchê-lo com o valor do ambiente escolhido.
- testes: O sistema não deve executar um teste com dado sem valor, nem incluir senhas de ambientes ou de tabelas nas exportações, no relatório ou nas mensagens de falha.

## How it is known to work

- testes: A senha do ambiente chega ao sistema testado e não aparece na interface — `test/e2e-examples.test.ts`
- testes: O perfil exportado não contém as senhas, e importá-lo não apaga as deste computador — `test/profile.test.ts`
- testes: Um texto como <script> continua no teste como foi escrito — `test/data.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Troca dos dados e proteção das senhas | `npx vitest run test/data.test.ts` | 1 |
| 2. Interface e prova no aplicativo | `npm run build` | 1 |

## Scope

- src/shared/**
- src/main/**
- src/preload/index.ts
- src/renderer/src/**
- test/**
- README.md
- README.md — added: Beta 8, entregue em conjunto
- src/main/automation.ts — added: Beta 8, entregue em conjunto
- src/main/exporter.ts — added: Beta 8, entregue em conjunto
- src/main/ide/tools.ts — added: Beta 8, entregue em conjunto
- src/main/index.ts — added: Beta 8, entregue em conjunto
- src/main/profile.ts — added: Beta 8, entregue em conjunto
- src/main/store.ts — added: Beta 8, entregue em conjunto
- src/preload/index.ts — added: Beta 8, entregue em conjunto
- src/renderer/src/EnvironmentSettings.tsx — added: Beta 8, entregue em conjunto
- src/renderer/src/StepEditor.tsx — added: Beta 8, entregue em conjunto
- src/renderer/src/TestsPage.tsx — added: Beta 8, entregue em conjunto
- src/renderer/src/styles.css — added: Beta 8, entregue em conjunto
- src/shared/environments.ts — added: Beta 8, entregue em conjunto
- src/shared/report.ts — added: Beta 8, entregue em conjunto
- src/shared/steps.ts — added: Beta 8, entregue em conjunto
- src/shared/types.ts — added: Beta 8, entregue em conjunto
- test/profile.test.ts — added: Beta 8, entregue em conjunto
- test/steps.test.ts — added: Beta 8, entregue em conjunto
- src/renderer/src/ExamplesEditor.tsx — added: Beta 8, entregue em conjunto
- src/shared/data.ts — added: Beta 8, entregue em conjunto
- test/batch.test.ts — added: Beta 8, entregue em conjunto
- test/data.test.ts — added: Beta 8, entregue em conjunto
- test/e2e-examples.test.ts — added: Beta 8, entregue em conjunto

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
