# Dossier — 0021-buscar-duplicar-e-repetir-falhas

**Buscar duplicar e repetir falhas** · lane product

**Why.** Buscar e duplicar testes e repetir só os que falharam

## What changed

- testes: Quando o usuário busca, executa em grupo ou exporta o relatório, o sistema deve considerar só os testes listados.
- testes: Quando o usuário pede para repetir as falhas, o sistema deve executar só os testes listados cujo último resultado é falha.

## How it is known to work

- testes: A execução em grupo roda só os testes pedidos — `test/batch.test.ts`
- testes: A busca ignora acentos, a cópia abre pronta para editar e só a falha se repete — `test/e2e-examples.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Execução em grupo pelos testes escolhidos | `npx vitest run test/batch.test.ts` | 1 |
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
