# Findings — 0036-ide-como-conexao-de-ia

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

## Findings

- edge-case: um segundo pedido com a IDE ocupada abria outro chat — Repro: `npx vitest run test/ide-connector.test.ts -t "com a IDE ocupada, o segundo pedido espera a vez"`
- edge-case: um pedido cancelado, sem o agente voltar, prendia os seguintes — Repro: `npx vitest run test/ide-connector.test.ts -t "se o pedido da frente é cancelado"`
- edge-case: a escuta retomada depois de uma pausa terminava na hora — Repro: `npx vitest run test/ide-connector.test.ts -t "depois de uma pausa, a escuta recomeça a contar"`
- contract: uma resposta a um pedido ainda não entregue era aceita — Repro: `npx vitest run test/ide-connector.test.ts -t "uma resposta a um pedido que ainda não foi entregue"`
