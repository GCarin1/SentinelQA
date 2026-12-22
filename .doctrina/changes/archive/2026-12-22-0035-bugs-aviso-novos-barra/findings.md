# Findings — 0035-bugs-aviso-novos-barra

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

## Findings

- edge-case: em um quadro de outra origem, a posição do elemento saía sem a distância do quadro, e a imagem era de outro ponto da página — Repro: `xvfb-run -a npx vitest run test/e2e-element-menu.test.ts -t "em um quadro de outra origem"`
- contract: um texto salvo com espaço ou quebra de linha no fim continuava contando como mudança — Repro: `xvfb-run -a npx vitest run test/e2e-bugs.test.ts -t "só salva quando algo mudou"`
- edge-case: a resposta grande de uma API tirava as outras chamadas do pedido à IA — Repro: `npx vitest run test/bug-groups.test.ts -t "as APIs do elemento saem mascaradas"`
