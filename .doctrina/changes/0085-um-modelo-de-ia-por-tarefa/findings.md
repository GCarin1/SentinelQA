# Findings — 0085-um-modelo-de-ia-por-tarefa

- **Reviewer:** subagente revisor, de outro modelo, somente leitura

## Findings

- error-path: na correção de um teste, a IA conferida podia não ser a usada se a escolha mudasse no meio. Achado por leitura, sem prova, e corrigido. — Repro: `npx vitest run test/task-models.test.ts`
