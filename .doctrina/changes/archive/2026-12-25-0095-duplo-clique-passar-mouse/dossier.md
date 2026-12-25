# Dossier — 0095-duplo-clique-passar-mouse

**Duplo clique, passar o mouse e arrastar um elemento até outro como passos de teste, gravados ao navegar e executados pelo aplicativo, pelo agente e pelo código exportado** · lane product

**Why.** Duplo clique, passar o mouse e arrastar um elemento até outro como passos de teste, gravados ao navegar e executados pelo aplicativo, pelo agente e pelo código exportado

## What changed

- testes: Quando um arrasto não termina em outro elemento durante a gravação, o sistema deve avisar que ele não foi gravado.
- testes: O sistema não deve salvar um passo que arrasta sem o passo seguinte dizer onde soltar.

## How it is known to work

- testes: Duplo clique, item que só aparece com o mouse, arrasto por código e arrasto nativo são gravados e se repetem no embutido e no Chrome — `test/e2e-record-gaps.test.ts`
- testes: O projeto exportado repete os passos do mouse — `test/e2e-project-run.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Executar e gravar os passos do mouse no embutido e no Chrome | `npx vitest run test/recording.test.ts test/editing.test.ts` | 1 |
| 2. Oferecer os passos no editor, no agente e na IDE | `npx vitest run test/budget.test.ts test/app-agent.test.ts` | 1 |
| 3. Levar os passos ao código exportado | `npx vitest run test/automation-code.test.ts test/exported-code.test.ts` | 1 |

## Scope

- src/main/driver.ts
- src/main/browsers
- src/main/recorder-script.ts
- src/shared/recording.ts
- src/shared/editing.ts
- src/renderer/src/StepFields.tsx
- src/main/agents/protocol.ts
- src/shared/ide.ts
- src/shared/steps.ts
- src/shared/project-code.ts
- src/shared/automation-code.ts
- src/main/support

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
