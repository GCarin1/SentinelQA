# Findings — 0064-navegador-ja-aberto

- **Reviewer:** subagente revisor, somente leitura

## Findings

- security: IDE, agendamento e lote pediam a autorização sozinhos. Corrigido: só a tela liga; o resto usa uma ligação já feita. Repro: `npx vitest run test/open-browser.test.ts`
- edge-case: "Gravar nele" podia descartar outra gravação. Corrigido: exige a ligação pronta e uma gravação sem passos, e a troca acontece no processo principal. Achado por leitura do código, sem teste próprio.
- edge-case: um popup lento, ou uma aba pedida ao desligar, ficava no navegador da pessoa. Corrigido e coberto por teste. Repro: `npx vitest run test/open-browser.test.ts`
- error-path: uma falha ao preparar a aba deixava a janela aberta, e só a aba mais nova aceitava verificação. Corrigido. Achado por leitura do código, sem teste próprio.
- error-path: o aplicativo saía sem esperar as abas fecharem, e uma gravação aberta impedia a saída. Corrigido e coberto por teste. Repro: `xvfb-run -a npx vitest run test/e2e-open-browser.test.ts`
- edge-case: reiniciar para atualizar perdia a gravação em andamento. Corrigido. Achado por leitura do código, sem teste próprio.
- edge-case: as primeiras chamadas de uma aba aberta pelo site podem escapar da simulação de API. Aceito e declarado no README. Achado por leitura do código, sem teste próprio.
- security: o navegador entrega a lista de abas abertas ao SentinelQA, que a descarta. Aceito e declarado no README. Achado por leitura do código, sem teste próprio.
- edge-case: com a máquina lenta, a interface podia perder o estado inicial do celular, do projeto e das versões. Falha antiga, achada pela bateria do fechamento. Corrigido na ponte. Repro: `xvfb-run -a npx vitest run test/e2e-android-agent.test.ts`
