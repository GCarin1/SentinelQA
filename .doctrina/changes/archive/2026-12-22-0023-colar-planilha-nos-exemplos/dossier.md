# Dossier — 0023-colar-planilha-nos-exemplos

**Colar planilha nos exemplos** · lane product

**Why.** Colar células do Excel na tabela de exemplos

## What changed

- testes: Quando o usuário cola células de uma planilha na tabela de exemplos, o sistema deve distribuí-las a partir da célula escolhida e criar as colunas e linhas que faltam.

## How it is known to work

- testes: Células do Excel, com vazios, aspas e quebras de linha, ocupam as posições certas — `test/data.test.ts`
- testes: Uma tabela colada com o cabeçalho roda como exemplos do teste — `test/e2e-examples.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Colagem de células | `npx vitest run test/data.test.ts` | 1 |

## Scope

- src/shared/data.ts
- src/renderer/src/ExamplesEditor.tsx
- src/renderer/src/StepEditor.tsx
- test/data.test.ts
- test/e2e-examples.test.ts
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
