# Dossier — 0015-relatorio-de-testes-em-html

**Relatório de testes em HTML** · lane product

**Why.** Exportar um relatório das últimas execuções dos testes em HTML

## What changed

- exportacao: Quando o usuário exporta o relatório, o sistema deve gravar um HTML único com o resultado mais recente de cada teste e o motivo no passo que falhou.
- exportacao: O relatório não deve conter senhas, scripts nem recursos externos.

## How it is known to work

- exportacao: O relatório traz totais e o motivo da falha, sem senha nem código do site testado — `test/report-tests.test.ts`
- exportacao: O botão grava o arquivo com o resultado da última execução — `test/e2e-tests.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Relatório | `npx vitest run test/report-tests.test.ts` | 1 |
| 2. Botão e prova no aplicativo | `npm run build` | 1 |

## Scope

- src/shared/**
- src/main/**
- src/preload/index.ts
- src/renderer/src/**
- test/**
- README.md
- README.md — added: Beta 6, entregue em conjunto
- src/main/automation.ts — added: Beta 6, entregue em conjunto
- src/main/index.ts — added: Beta 6, entregue em conjunto
- src/main/profile.ts — added: Beta 6, entregue em conjunto
- src/preload/index.ts — added: Beta 6, entregue em conjunto
- src/renderer/src/App.tsx — added: Beta 6, entregue em conjunto
- src/renderer/src/TestsPage.tsx — added: Beta 6, entregue em conjunto
- src/renderer/src/styles.css — added: Beta 6, entregue em conjunto
- src/shared/types.ts — added: Beta 6, entregue em conjunto
- test/profile.test.ts — added: Beta 6, entregue em conjunto
- src/main/scheduler.ts — added: Beta 6, entregue em conjunto
- src/renderer/src/ScheduleForm.tsx — added: Beta 6, entregue em conjunto
- src/renderer/src/StepEditor.tsx — added: Beta 6, entregue em conjunto
- src/shared/editing.ts — added: Beta 6, entregue em conjunto
- src/shared/report.ts — added: Beta 6, entregue em conjunto
- src/shared/schedule.ts — added: Beta 6, entregue em conjunto
- test/e2e-tests.test.ts — added: Beta 6, entregue em conjunto
- test/editing.test.ts — added: Beta 6, entregue em conjunto
- test/report-tests.test.ts — added: Beta 6, entregue em conjunto
- test/schedule.test.ts — added: Beta 6, entregue em conjunto

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
