# Findings — 0033-status-do-bug-e-reteste

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

## Findings

- error-path: Retestar um bug sem teste ligado avisava "Página do bug aberta" mesmo quando a página não carregava — Repro: `xvfb-run -a npx vitest run test/e2e-bug-status.test.ts -t "avisa quando a página do bug não abre"`
- edge-case: a sugestão de status continuava na tela depois de uma execução mais nova do mesmo teste — Repro: `xvfb-run -a npx vitest run test/e2e-bug-status.test.ts -t "um resultado mais novo do teste tira a sugestão antiga"`
