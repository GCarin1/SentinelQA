# Dossier — 0033-status-do-bug-e-reteste

**Status do bug e reteste** · lane product

**Why.** Status do bug (aberto, corrigido, validado) e botão Retestar, que reexecuta o teste ligado ao bug ou reabre a página dele

## What changed

- captura-de-bugs: O sistema deve mostrar o status de cada bug: aberto, corrigido ou validado.
- captura-de-bugs: Quando o usuário pede para retestar um bug ligado a um teste, o sistema deve executar o teste e sugerir o status pelo resultado.
- captura-de-bugs: Quando o usuário pede para retestar um bug sem teste ligado, o sistema deve abrir no navegador a página em que ele foi relatado.
- captura-de-bugs: O sistema não deve mudar o status de um bug sem a confirmação do usuário.

## How it is known to work

- captura-de-bugs: Um bug salvo por uma versão anterior aparece como aberto, e o status acompanha o Markdown e o perfil — `test/bug-status.test.ts`
- captura-de-bugs: Um reteste que passa sugere validado e só grava depois da confirmação — `test/e2e-bug-status.test.ts`
- captura-de-bugs: A lista de bugs filtra por status — `test/e2e-bug-status.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Status no banco, no Markdown e no perfil, com bugs antigos como abertos | `npx vitest run test/bug-status.test.ts test/profile.test.ts test/report.test.ts` | 1 |
| 2. Filtro, troca de status e Retestar na página Bugs, prova no aplicativo e README | `xvfb-run -a npx vitest run test/e2e-bug-status.test.ts` | 1 |

## Scope

- src/shared/types.ts
- src/shared/markdown.ts
- src/main/store.ts
- src/main/profile.ts
- test/**
- src/renderer/src/**
- src/main/index.ts
- src/preload/index.ts
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — captura-de-bugs

## Cost

- not measured
