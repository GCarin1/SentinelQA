# Dossier — 0030-marcar-e-cobrir-a-captura

**Marcar e cobrir a captura** · lane product

**Why.** Marcar e cobrir a captura: no relato de bug, desenhar caixas e setas e cobrir dados sensíveis na imagem antes de salvar, exportar ou enviar

## What changed

- captura-de-bugs: Quando o usuário marca uma captura, o sistema deve desenhar caixas e setas sobre ela e permitir desfazer antes de aplicar.
- captura-de-bugs: Quando o usuário cobre uma área da captura, o sistema deve substituir os pixels da área por uma cor opaca na imagem salva, exportada e enviada.
- captura-de-bugs: O sistema não deve guardar a versão descoberta de uma captura depois que a cobertura é aplicada.
- captura-de-bugs: O sistema não deve trocar a imagem de um bug salvo sem a confirmação do usuário.

## How it is known to work

- captura-de-bugs: Os pixels cobertos saem opacos no arquivo salvo e na exportação em Markdown — `test/e2e-marks.test.ts`
- captura-de-bugs: Depois de aplicar a cobertura, nenhum arquivo do aplicativo contém a imagem original — `test/e2e-marks.test.ts`
- captura-de-bugs: Caixas e setas aparecem na imagem no lugar e na proporção em que foram desenhadas — `test/marks.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Desenho das marcas e cobertura sobre a imagem, em tamanho original | `npx vitest run test/marks.test.ts` | 1 |
| 2. Troca da imagem no rascunho e no bug salvo, aceitando só PNG do mesmo tamanho | `npx vitest run test/bug-image.test.ts` | 1 |
| 3. Editor no relato e na página Bugs, prova no aplicativo e README | `xvfb-run -a npx vitest run test/e2e-marks.test.ts` | 1 |

## Scope

- src/shared/marks.ts
- src/renderer/src/**
- test/marks.test.ts
- src/main/index.ts
- src/main/store.ts
- src/preload/index.ts
- src/shared/types.ts
- test/bug-image.test.ts
- test/**
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — captura-de-bugs

## Cost

- not measured
