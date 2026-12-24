# Findings — 0084-modelo-do-relato-e-regras-de-mascaramento

- **Reviewer:** subagente revisor, de outro modelo, somente leitura

## Findings

- security: a coluna de uma tabela com o nome só no cabeçalho saía sem máscara, também no relatório. Corrigido. — Repro: `npx vitest run test/mask-fields.test.ts -t "a coluna de uma tabela"`
- security: o valor em uma frase, depois de ponto e vírgula ou com o nome em outro par ficava à vista. Corrigido. — Repro: `npx vitest run test/mask-fields.test.ts -t "cobre o valor em uma frase"`
- edge-case: o nome do campo valia montado com o fim de uma palavra e o começo de outra, e apagava textos sem relação. Corrigido. — Repro: `npx vitest run test/mask-fields.test.ts -t "montado com duas palavras"`
- edge-case: o número de um pedido com onze dígitos virava celular. Corrigido. — Repro: `npx vitest run test/mask-fields.test.ts -t "onze dígitos depois de"`
- edge-case: três dígitos depois de um cartão sumiam, e um texto repetitivo demorava. Corrigido. — Repro: `npx vitest run test/mask-fields.test.ts -t "três dígitos depois de um cartão"`
- edge-case: o começo do título não era posto quando a palavra seguinte começava com as mesmas letras. Corrigido. — Repro: `npx vitest run test/bug-template.test.ts -t "mesmas letras"`
- edge-case: um bloco de código sem fechar escondia as seções de baixo, que eram acrescentadas de novo. Corrigido. — Repro: `npx vitest run test/bug-template.test.ts -t "bloco de código que não fecha"`
