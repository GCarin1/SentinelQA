# Findings — 0060-chamadas-de-api-do-aplicativo

- **Reviewer:** subagente revisor, de outro modelo, somente leitura

## Findings

- edge-case: terminar enquanto a captura ligava deixava o celular apontado para uma porta fechada, sem internet. Corrigido: terminar cancela o começo e espera ele desfazer o que fez. Repro: `npx vitest run test/app-proxy.test.ts`
- edge-case: o trecho guardado de uma resposta segurava a resposta inteira na memória. Corrigido: guarda uma cópia. Repro: `npx vitest run test/app-proxy.test.ts`
- security: o celular alcançava serviços deste computador pelo endereço de rede e o endereço de metadados de uma máquina virtual. Corrigido: só com o endereço escolhido pela pessoa. A rede local continua ao alcance, porque o sistema testado costuma estar nela, e o README avisa. Repro: `npx vitest run test/app-proxy.test.ts`
- error-path: uma resposta com status inválido derrubava o processo principal. Corrigido: vira erro na lista. Repro: `npx vitest run test/app-proxy.test.ts`
- error-path: um aplicativo que confere o certificado depois de abrir a conexão não aparecia na lista. Corrigido: aparece como não lido. Repro: `npx vitest run test/app-proxy.test.ts`
- security: um JSON cortado deixava passar PIN, CVV, número de cartão e listas de senhas ao sair do aplicativo. Corrigido no mascaramento, para todos os relatos. Repro: `npx vitest run test/mask.test.ts`
- security: uma falha ou queda no meio deixava o certificado no emulador. Corrigido: sai na hora ou na próxima conexão. Repro: `xvfb-run -a npx vitest run test/e2e-app-api.test.ts`
- error-path: o teste da chave não exportava o perfil, e faltava o de uma queda do SentinelQA. Corrigido: os dois existem. Repro: `xvfb-run -a npx vitest run test/e2e-app-api.test.ts`
- error-path: fechar a conexão pelo próprio proxy era anotado como recusa do aplicativo. Corrigido. Repro: `npx vitest run test/app-proxy.test.ts`
- error-path: quando o Android encerrava o auxiliar, a leitura parava sem aviso. Corrigido: o painel diz o motivo. Achado por leitura do código, sem teste próprio.
- edge-case: um aviso atrasado podia consultar o banco já fechado ao sair. Corrigido. Achado por leitura do código, sem teste próprio.
- edge-case: não havia teto de conexões. Corrigido: teto de 1000 e prazo para a primeira chamada. Achado por leitura do código, sem teste próprio.
- security: o adb do emulador do SentinelQA continua como administrador até ele desligar. Aceito: é o emulador do próprio aplicativo, e reiniciar o adb derrubaria a ligação. Achado por leitura do código, sem teste próprio.
- security: não há botão para apagar a autoridade antes de ela vencer. Aceito nesta versão: vale um ano, fica no cofre do sistema e nunca é instalada no computador. Achado por leitura do código, sem teste próprio.
- error-path: no Electron, de 0,5% a 3% das chamadas caíam ao abrir o HTTPS até o servidor. Corrigido: a negociação usa um fluxo comum entre as camadas, sem falha em 3.500 chamadas. Achado no fechamento, fora da revisão. Repro: `xvfb-run -a npx vitest run test/e2e-app-api.test.ts`
