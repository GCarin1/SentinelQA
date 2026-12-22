# Findings — 0038-telas-de-bugs-e-testes

- **Reviewer:** revisão em modo de leitura, por um modelo diferente do que implementou

## Findings

- edge-case: a miniatura de um bug relatado pelo botão direito recortava um pedaço sem sentido — Repro: `npx vitest run test/bug-list.test.ts -t "a miniatura só usa a posição do elemento"`
- contract: mudar a severidade com a edição aberta era desfeito ao salvar, e a ação no bug aberto limpava a seleção da lista — Repro: `xvfb-run -a npx vitest run test/e2e-bugs.test.ts -t "só salva quando algo mudou"`
- edge-case: um texto numérico da tela, como 500, era lido como número da lista de elementos — Repro: `npx vitest run test/agent.test.ts -t "o defeito de tela aponta o elemento"`
- edge-case: um teste que falhou e oscila sumia do filtro Instável — Repro: `npx vitest run test/bug-list.test.ts -t "os testes que pedem atenção vêm primeiro"`
