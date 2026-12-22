# Findings — 0006-conexao-por-api-e-modelo-local

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

Os defeitos abaixo foram reproduzidos na revisão e corrigidos. Cada Repro é o teste que ficou no projeto.

## Findings

- security: um perfil importado podia trocar o servidor que recebe as evidências, e o exportado levava uma senha escrita no endereço — Repro: `npx vitest run test/profile.test.ts -t preferência`
- security: a chave voltava à tela quando o servidor a repetia no erro — Repro: `npx vitest run test/api-connectors.test.ts -t mensagem`
- security: um endereço com erro de digitação mantinha a chave ao trocar de servidor — Repro: `npx vitest run test/api-connectors.test.ts -t digitação`
- security: a conexão com a Anthropic seguia redirecionamento para outro servidor — Repro: `npx vitest run test/api-connectors.test.ts -t redirecionamento`
- error-path: uma chave com caractere invisível aparecia como falha de conexão, e um cofre danificado não aceitava chave nova — Repro: `npx vitest run test/api-connectors.test.ts -t danificado`
- error-path: um endereço errado do LM Studio aparecia como falta de modelo — Repro: `npx vitest run test/api-connectors.test.ts -t errado`
