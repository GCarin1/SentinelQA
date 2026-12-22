# Dossier — 0014-agendar-execucao-dos-testes

**Agendar execução dos testes** · lane product

**Why.** Agendar a execução dos testes em dias e horário escolhidos

## What changed

- testes: Quando chega o dia e o horário agendados com o aplicativo aberto, o sistema deve executar os testes escolhidos e avisar o resultado.
- testes: Quando o computador volta de uma suspensão que cobriu horários agendados, o sistema deve executar uma única vez.

## How it is known to work

- testes: O próximo horário respeita os dias escolhidos, e horários perdidos na suspensão geram uma só execução — `test/schedule.test.ts`
- testes: No horário, o aplicativo executa a funcionalidade agendada e mostra o resultado — `test/e2e-tests.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Cálculo do horário, execução em grupo e aviso | `npx vitest run test/schedule.test.ts` | 1 |
| 2. Agendamento na interface e prova no aplicativo | `npm run build` | 1 |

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
