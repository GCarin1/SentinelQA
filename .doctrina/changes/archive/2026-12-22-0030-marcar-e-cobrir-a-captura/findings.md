# Findings — 0030-marcar-e-cobrir-a-captura

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

Os defeitos abaixo foram confirmados na revisão e corrigidos. Cada Repro é o teste que ficou no projeto.

## Findings

- error-path: Esc repetido fechava o editor sem perguntar, deixava o site escondido e impedia abrir o editor de novo — Repro: `xvfb-run -a npx vitest run test/e2e-marks.test.ts -t "cobre e marca|arquivo salvo|bug salvo|Esc"`
- security: a página Testes continuava mostrando a tela da falha descoberta depois da cobertura — Repro: `xvfb-run -a npx vitest run test/e2e-marks.test.ts -t "cobre e marca|tela da falha"`
- edge-case: uma caixa ou seta em um relato não salvo mudava a tela da falha guardada no teste — Repro: `xvfb-run -a npx vitest run test/e2e-marks.test.ts -t "cobre e marca|tela da falha"`
- error-path: uma falha ao cobrir a tela do teste aparecia como erro com a captura do relato já trocada — Repro: `xvfb-run -a npx vitest run test/e2e-marks.test.ts`
