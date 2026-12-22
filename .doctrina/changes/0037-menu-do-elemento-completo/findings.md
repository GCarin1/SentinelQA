# Findings — 0037-menu-do-elemento-completo

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

## Findings

- edge-case: com uma captura aberta, cada chamada nova da página fechava as medidas e tirava a pessoa da tela em que estava — Repro: `xvfb-run -a npx vitest run test/e2e-element-tools.test.ts -t "simula a falha escolhida"`
- edge-case: em um quadro, o destaque e o relato da acessibilidade iam para um elemento da página principal — Repro: `xvfb-run -a npx vitest run test/e2e-element-tools.test.ts -t "em um quadro da página, verifica e relata"`
- contract: o contraste dava um número errado com filtros, em quadros e com o texto coberto — Repro: `xvfb-run -a npx vitest run test/e2e-element-tools.test.ts -t "mostra medidas, estilos e contraste"`
