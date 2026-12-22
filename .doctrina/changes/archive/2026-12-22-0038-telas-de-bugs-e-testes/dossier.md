# Dossier — 0038-telas-de-bugs-e-testes

**Telas de bugs e testes** · lane product

**Why.** Telas de Bugs e Testes reorganizadas conforme a pesquisa de mercado e a análise de UX, com os bugs do agente no front trazendo a imagem do elemento com defeito

## What changed

- captura-de-bugs: Quando o usuário abre um bug da lista, o sistema deve exibir o detalhe para leitura ao lado dela e devolver a largura à lista quando ele é fechado.
- captura-de-bugs: Quando o usuário seleciona bugs, o sistema deve permitir mudar o status e a severidade, exportar e excluir todos juntos.
- captura-de-bugs: Quando o agente relata um defeito em um elemento da tela, o sistema deve guardar a página com o elemento contornado e a imagem só dele.
- captura-de-bugs: O sistema não deve mostrar na lista de bugs os parâmetros do endereço da página ou da API.
- modo-agente: Quando um agente termina com bugs relatados, o sistema deve oferecer a abertura da lista só com os bugs daquela execução.
- testes: Quando o usuário abre um teste da lista, o sistema deve exibir o detalhe ao lado dela e devolver a largura à lista quando ele é fechado.
- testes: Quando o usuário seleciona testes, o sistema deve permitir executar, mover, etiquetar, exportar e excluir todos juntos.
- testes: O sistema deve ordenar os testes de cada pasta com os que falharam primeiro e mostrar em cada linha as últimas execuções e os bugs ligados.

## How it is known to work

- captura-de-bugs: O número de bugs novos aparece na barra lateral e diminui quando cada um é aberto — `test/e2e-bugs.test.ts`
- captura-de-bugs: Um bug de tela relatado pelo agente traz a página e a imagem do elemento, e um de API traz a chamada — `test/e2e-bugs.test.ts`
- captura-de-bugs: A lista mostra a miniatura do bug de tela e o método e status do bug de API, sem os parâmetros do endereço — `test/e2e-bugs.test.ts`
- captura-de-bugs: Mudar o status de vários bugs de uma vez muda só os selecionados — `test/bug-list.test.ts`
- captura-de-bugs: Fechar o detalhe devolve a largura à lista e o foco à linha — `test/e2e-bugs.test.ts`
- modo-agente: Ver os bugs, no fim de um agente, abre a lista filtrada pela execução — `test/e2e-bugs.test.ts`
- testes: Em cada pasta, os testes que falharam vêm primeiro, com as últimas execuções e os bugs ligados na linha — `test/e2e-tests-list.test.ts`
- testes: Uma etiqueta aplicada em lote chega só aos testes selecionados — `test/e2e-tests-list.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Imagem do elemento nos bugs do agente, miniaturas, vistos ao abrir e ações em lote no banco | `npx vitest run test/bug-list.test.ts test/bug-groups.test.ts test/agent.test.ts` | 1 |
| 2. Página Bugs com lista larga, detalhe sob demanda, filtros e ações em lote | `xvfb-run -a npx vitest run test/e2e-bugs.test.ts test/e2e-bug-status.test.ts` | 1 |
| 3. Página Testes na mesma estrutura, fim do agente com Ver os bugs e README | `xvfb-run -a npx vitest run test/e2e-tests-list.test.ts test/e2e-organize.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
- test/**
- src/renderer/src/**
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — captura-de-bugs

## Cost

- not measured
