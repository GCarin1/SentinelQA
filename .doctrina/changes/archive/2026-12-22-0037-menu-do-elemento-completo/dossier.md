# Dossier — 0037-menu-do-elemento-completo

**Menu do elemento completo** · lane product

**Why.** Menu do elemento: verificar a acessibilidade só dele, simular falha na API que ele aciona, criar um teste a partir dele e ver medidas e estilos

## What changed

- captura-de-bugs: Quando o usuário verifica a acessibilidade de um elemento pelo menu, o sistema deve listar só os problemas dele e do que está dentro dele.
- captura-de-bugs: Quando o usuário pede para simular falha na API de um elemento, o sistema deve oferecer as chamadas capturadas dele e, sem captura, pedir antes o clique do usuário.
- captura-de-bugs: Quando o usuário cria um teste a partir de um elemento, o sistema deve abrir a edição com os passos de abrir a página, ver o elemento e a ação dele, sem salvar nem executar.
- captura-de-bugs: Quando o usuário pede as medidas de um elemento, o sistema deve exibir tamanho, posição, espaçamentos, fonte, cores e contraste do texto.

## How it is known to work

- captura-de-bugs: A verificação de acessibilidade de um elemento não traz problemas do resto da página — `test/e2e-element-tools.test.ts`
- captura-de-bugs: A falha escolhida chega à página no clique seguinte do usuário, e as respostas reais voltam quando ele desliga — `test/e2e-element-tools.test.ts`
- captura-de-bugs: O teste criado a partir de um elemento só é salvo depois da confirmação e passa na reexecução — `test/e2e-element-tools.test.ts`
- captura-de-bugs: O contraste calculado confere com os valores de referência da WCAG — `test/element-style.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Acessibilidade do elemento, medidas, estilos e contraste | `xvfb-run -a npx vitest run test/e2e-element-tools.test.ts test/element-style.test.ts` | 1 |
| 2. Simular falha na API do elemento e criar teste a partir dele, com README | `xvfb-run -a npx vitest run test/e2e-element-tools.test.ts test/e2e-element-menu.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/renderer/src/**
- src/preload/index.ts
- test/**
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — captura-de-bugs

## Cost

- not measured
