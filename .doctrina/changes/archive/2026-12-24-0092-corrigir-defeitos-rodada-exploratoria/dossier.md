# Dossier — 0092-corrigir-defeitos-rodada-exploratoria

**Corrigir os defeitos da rodada exploratória do beta 14: texto perdido em formulários, pastas que só têm subpastas e medidas de tela recusadas** · lane product

**Why.** Corrigir os defeitos da rodada exploratória do beta 14: texto perdido em formulários, pastas que só têm subpastas e medidas de tela recusadas

## What changed

- testes: Quando o usuário sai da página com o relato de uma falha aberto, o sistema deve mantê-lo com o que foi escrito até ele ser salvo ou descartado.
- testes: Quando o usuário troca de suíte, fecha um elemento de tela ou deixa etiquetas editadas sem salvar, o sistema deve perguntar antes de perder as mudanças.
- testes: Quando uma pasta só tem subpastas, o sistema deve mostrá-la na lista e permitir executá-la inteira.

## How it is known to work

- testes: O relato de uma falha, os nomes, as suítes e os elementos editados não se perdem sem aviso — `test/e2e-unsaved.test.ts`
- testes: Uma pasta que só tem subpastas aparece e é executada inteira — `test/e2e-unsaved.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Edições que não se perdem e ações que não se repetem | `npx tsc --noEmit` | 1 |
| 2. Restaurar descarte, nomes de branch e projeto danificado | `npx vitest run test/git-write.test.ts test/project-files.test.ts` | 1 |
| 3. Regras com sinais diferentes e bloco de código aberto | `npx vitest run test/coverage.test.ts test/report.test.ts` | 1 |

## Scope

- src/renderer/src/unsaved.ts
- src/renderer/src/bridge.ts
- src/renderer/src/TestsPage.tsx
- src/renderer/src/ReportPanel.tsx
- src/renderer/src/ScreensPage.tsx
- src/renderer/src/SuitesPage.tsx
- src/renderer/src/FlowsPage.tsx
- test/e2e-unsaved.test.ts
- src/main/versions.ts
- src/main/git.ts
- src/main/project-files.ts
- test/git-write.test.ts
- test/project-files.test.ts
- src/shared/coverage.ts
- src/shared/markdown.ts
- test/coverage.test.ts
- test/report.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
