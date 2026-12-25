# Dossier — 0100-testes-manuais-roteiro-sessao

**Testes manuais com roteiro e sessão exploratória** · lane product

**Why.** Testes manuais com roteiro e sessão exploratória

## What changed

- no spec requirement changed

## How it is known to work

- testes-manuais: O pior resultado dos passos é o resultado do roteiro, e editar o roteiro não muda a execução iniciada — `test/manual.test.ts`
- testes-manuais: Um roteiro escrito na página é executado ao lado do site e o bug salvo aparece ligado ao passo — `test/e2e-manual.test.ts`
- testes-manuais: A sessão mostra notas, telas, páginas e chamadas com falha, e a exportação grava o resumo e as imagens — `test/e2e-manual.test.ts`
- testes-manuais: As páginas e as chamadas são guardadas uma vez e sem os parâmetros do endereço — `test/manual.test.ts`
- testes-manuais: O perfil leva roteiros e trabalhos para outro computador, sem repetir, sem telas e com os dados pessoais mascarados — `test/manual.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Guardar roteiros, execuções e sessões, com exportação e perfil | `npx vitest run test/manual.test.ts` | 1 |
| 2. Mostrar a página e o painel ao lado do site | `npm run typecheck` | 1 |

## Scope

- src/shared/manual.ts
- src/main/manual.ts
- src/main/exporter.ts
- src/main/profile.ts
- src/renderer/src/ManualPage.tsx
- src/renderer/src/WorkPanel.tsx
- src/renderer/src/BrowserPage.tsx
- src/renderer/src/App.tsx

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
