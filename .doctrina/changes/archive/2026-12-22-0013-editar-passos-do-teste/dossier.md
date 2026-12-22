# Dossier — 0013-editar-passos-do-teste

**Editar passos do teste** · lane product

**Why.** Editar os passos de um teste salvo sem IA

## What changed

- testes: Quando o usuário salva os passos editados de um teste, o sistema deve conferir cada passo e descartar o resultado da versão anterior.
- testes: O sistema não deve salvar um passo incompleto; deve dizer qual passo tem problema e manter a edição aberta.

## How it is known to work

- testes: Um passo vazio é recusado com o número dele — `test/editing.test.ts`
- testes: Um teste que falhava passa depois de ter passos editados, acrescentados e reordenados — `test/e2e-tests.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Regras de um teste editado | `npx vitest run test/editing.test.ts` | 1 |
| 2. Editor e prova no aplicativo | `npm run build` | 1 |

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
