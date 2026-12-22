# Findings — 0024-bug-a-partir-de-uma-falha-de-teste

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

Os defeitos abaixo foram reproduzidos na revisão e corrigidos. Cada Repro é o teste que ficou no projeto.

## Findings

- security: a senha codificada em endereço, formulário ou JSON aparecia no relato — Repro: `npx vitest run test/test-bug.test.ts -t forma`
- security: a senha escrita no nome do cenário ou da funcionalidade aparecia no relato — Repro: `npx vitest run test/test-bug.test.ts -t forma`
- edge-case: uma senha de um ou dois caracteres nunca era retirada — Repro: `npx vitest run test/test-bug.test.ts -t forma`
- security: a coluna de senha usada só em requisição e o segredo de um ambiente renomeado apareciam no relato — Repro: `npx vitest run test/test-bug.test.ts -t coluna`
