# Findings — 0003-relato-de-bug-com-ia

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

Os defeitos abaixo foram reproduzidos na revisão e corrigidos. Cada Repro é o teste que ficou no projeto.

## Findings

- security: senha em formulário com arquivos, campo escondido da página, XML, endereço ou com nomes como pwd e otp saía sem máscara — Repro: `npx vitest run test/report.test.ts -t mascaramento`
- security: seletor, funcionalidade e ambiente não passavam pelo mascaramento — Repro: `npx vitest run test/report.test.ts -t mascaramento`
- edge-case: um corpo de requisição grande tirava a resposta e os erros do pedido à IA — Repro: `npx vitest run test/report.test.ts -t pedido`
- security: o conteúdo capturado podia fechar o bloco de evidência e imitar a nota do QA — Repro: `npx vitest run test/report.test.ts -t pedido`
- error-path: uma captura ausente deixava a exportação pela metade — Repro: `npx vitest run test/report.test.ts -t markdown`
- edge-case: mensagem com várias linhas e seletor com crases quebravam o Markdown — Repro: `npx vitest run test/report.test.ts -t markdown`
- edge-case: texto com chaves depois do JSON fazia a resposta da IA ser recusada — Repro: `npx vitest run test/report.test.ts -t resposta`
