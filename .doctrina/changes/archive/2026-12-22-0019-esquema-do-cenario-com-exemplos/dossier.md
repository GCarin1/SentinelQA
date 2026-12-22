# Dossier — 0019-esquema-do-cenario-com-exemplos

**Esquema do cenário com exemplos** · lane product

**Why.** Executar um teste com uma tabela de exemplos

## What changed

- testes: Quando um teste tem tabela de exemplos, o sistema deve executá-lo uma vez por linha, em um navegador novo, e indicar as linhas que falharam.
- testes: Quando o usuário exporta um teste com exemplos, o sistema deve gerar um Esquema do Cenário e um código que roda um teste por linha.
- testes: O sistema não deve salvar uma tabela com coluna que nenhum passo usa.

## How it is known to work

- testes: O código exportado roda uma vez por linha com os valores dela — `test/data.test.ts`
- testes: Cada linha envia os próprios dados ao sistema, e só a linha errada falha — `test/e2e-examples.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Tabela, execução por linha e exportação | `npx vitest run test/data.test.ts` | 1 |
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
