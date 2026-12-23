# Findings — 0043-acessibilidade-nos-testes

- **Reviewer:** subagente revisor, somente leitura

## Findings

- security: um elemento novo no endereço de um já aceito passava em silêncio. Corrigido: cada aceite vale para um elemento só, reconhecido pelo endereço e pela marca do conteúdo — Repro: `npx vitest run test/a11y-step.test.ts -t "toma o endereço"`
- edge-case: um problema novo igual a um aceito não podia ser aceito, porque a tela dizia que já estava. Corrigido — Repro: `npx vitest run test/a11y-step.test.ts -t "mesmo igual a um já aceito"`
- security: uma senha digitada podia aparecer no endereço do elemento, e dali ir para o resultado, o bug e a pasta do projeto. Corrigido: o endereço não leva o valor do campo — Repro: `npx vitest run test/a11y-step.test.ts -t "o que está digitado"`
- spec: o projeto exportado não reconhecia o aceite quando a conferência era de um elemento só. Corrigido: o aplicativo e o projeto usam o mesmo código — Repro: `npx vitest run test/a11y-step.test.ts -t "os mesmos elementos que o motor"`
- edge-case: em um teste com exemplos, o aceite alternava entre as linhas. Corrigido — Repro: `npx vitest run test/a11y-step.test.ts -t "vale para todas as linhas"`
- edge-case: desfazer um fluxo deixava os problemas do resultado apontando para outro passo. Corrigido: eles saem até a próxima execução — Repro: `npx vitest run test/methods.test.ts -t "tira do resultado"`
- spec: uma falha em outro passo escondia Relatar bug quando havia um problema abaixo do limite. Corrigido
- edge-case: um problema aceito na página inteira voltava a falhar quando ela mudava de tema. Corrigido — Repro: `npx vitest run test/a11y-step.test.ts -t "muda de tema"`
- edge-case: o bug de um problema levava a imagem de outro passo do mesmo fluxo, e o perfil importado perdia a regra. Corrigido
