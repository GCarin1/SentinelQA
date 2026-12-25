# Dossier — 0098-conferir-tempo-pagina-passo

**Conferir o tempo da página em um passo, com histórico** · lane product

**Why.** Conferir o tempo da página em um passo, com histórico

## What changed

- testes: Quando um passo confere o tempo da página, o sistema deve medir a última página aberta e falhar acima do limite, dizendo o tempo e o limite.
- testes: Quando a pessoa abre um teste que mede o tempo, o sistema deve mostrar as medidas das últimas execuções de cada página, com o limite marcado.
- testes: Se o navegador não informa a medida escolhida, então o sistema deve falhar o passo e dizer isso, sem supor um tempo.

## How it is known to work

- testes: As medidas da mesma página ficam em ordem, com a mais lenta de cada execução — `test/page-time.test.ts`
- testes: O teste passa com a página rápida, falha com a lenta e mostra o histórico, no embutido e no Chrome — `test/e2e-page-time.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Medir a página e guardar as medidas da execução | `npx vitest run test/page-time.test.ts` | 1 |
| 2. Oferecer o passo no editor, no agente, na IDE e no código exportado, e mostrar o histórico | `npx vitest run test/automation-code.test.ts test/budget.test.ts` | 1 |

## Scope

- src/shared/page-time.ts
- src/main/driver.ts
- src/main/automation.ts
- src/main/store.ts
- src/renderer/src/PageTimes.tsx
- src/renderer/src/StepFields.tsx
- src/main/support
- src/main/agents/protocol.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
