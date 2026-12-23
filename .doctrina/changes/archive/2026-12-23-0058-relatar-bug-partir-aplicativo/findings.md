# Findings — 0058-relatar-bug-partir-aplicativo

- **Reviewer:** subagente revisor, de outro modelo, somente leitura

## Findings

- security: em tela dividida ou com janela flutuante, a captura levava o outro aplicativo. Corrigido: qualquer outro aplicativo à vista tira a imagem. Repro: `npx vitest run test/app-bug.test.ts`
- security: o aviso de erro de outro aplicativo era aceito se o do teste tivesse fechado há pouco. Corrigido: o aviso precisa citar o aplicativo em teste. Repro: `npx vitest run test/app-bug.test.ts`
- security: a senha guardada em tabela de exemplos não era tirada do relato. Corrigido. Repro: `npx vitest run test/app-bug.test.ts`
- error-path: sem resposta do celular na falha, o relato dizia que a execução era de uma versão anterior. Corrigido: sai com o motivo real. Repro: `npx vitest run test/app-bug.test.ts`
- edge-case: ao trocar de aplicativo, a vigia podia perder o fechamento do novo. Corrigido: ela espera a abertura terminar. Achado por leitura do código, sem teste próprio.
- security: a imagem da falha era gravada mesmo com outro aplicativo na frente. Corrigido: sem tela do aplicativo, não há imagem. Achado por leitura do código, sem teste próprio.
- edge-case: uma tela antiga era oferecida como a última antes do erro. Corrigido: ela some ao sair da página e vale por 15 segundos. Repro: `npx vitest run test/app-bug.test.ts`
- error-path: uma leitura falha do registro escondia o fechamento para sempre. Corrigido. Repro: `npx vitest run test/app-bug.test.ts`
- error-path: uma captura que falhasse encerrava o agente. Corrigido: o bug sai sem imagem. Achado por leitura do código, sem teste próprio.
- edge-case: um aplicativo que fecha e reabre durante a captura entregava a tela nova como a de antes do erro. Corrigido. Repro: `npx vitest run test/app-bug.test.ts`
- security: o corte do título e do registro podia deixar metade de uma senha. Corrigido: a senha sai antes do corte. Repro: `npx vitest run test/app-bug.test.ts`
- unproven-criterion: nenhum teste fazia a senha aparecer na tela ou no registro. Corrigido: o celular simulado agora a escreve nos dois. Repro: `xvfb-run -a npx vitest run test/e2e-app-bug.test.ts`
- edge-case: depois de um travamento, o Android repete as janelas daquela hora, e todo relato sairia sem imagem. Corrigido: só valem as janelas de agora. Repro: `npx vitest run test/app-bug.test.ts`
- edge-case: a tela inicial só era reconhecida pelo nome. Corrigido: o Android diz qual é. Repro: `npx vitest run test/app-bug.test.ts`
- security: faltavam três tipos de janela sobreposta de aplicativos antigos. Corrigido. Repro: `npx vitest run test/app-bug.test.ts`
- unproven-criterion: nada provava que a senha sai do bug criado pelo agente. Corrigido com teste. Repro: `xvfb-run -a npx vitest run test/e2e-android-agent.test.ts`
- edge-case: o formato das janelas no Android 8 e 9 era incerto. Conferido no código-fonte público do Android 8, 9, 10, 13 e 15; nunca lido de um aparelho real.
- edge-case: um fechamento no primeiro segundo do agente ou do teste ficava fora do relato. Corrigido. Repro: `npx vitest run test/app-bug.test.ts`
