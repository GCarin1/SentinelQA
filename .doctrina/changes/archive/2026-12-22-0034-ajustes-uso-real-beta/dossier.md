# Dossier — 0034-ajustes-uso-real-beta

**Ajustes do uso real do beta 13** · lane product

**Why.** O uso real do beta 13 mostrou falhas que os testes não pegavam: - Um login gravado falha na reexecução: a gravação deixa a pessoa dentro do sistema, e o teste procura o campo de login numa página que já entrou. - CPF e CNPJ digitados aparecem no Gherkin e no código, inclusive em seletores com o documento no id. - A edição de passos não tem saída clara, e um teste no navegador embutido roda sem a pessoa ver. - Chamadas que responderam 200 aparecem como falha quando a página não lê o resto da resposta. - O agente usa sempre a IA de Configurações, e a exploração não mostra quanto falta nem como termina. - Uma tarefa da IDE é pega por qualquer IDE conectada. - A atualização nunca aparece a partir do beta 9: o atualizador usa a primeira release da lista do GitHub, que põe beta.9 antes de beta.13.

## What changed

- distribuicao: Quando o usuário procura uma versão nova em Sobre, o sistema deve informar o resultado da busca.
- distribuicao: Quando o usuário escolhe receber versões de teste, o sistema deve oferecer também as pré-releases.
- distribuicao: O sistema não deve depender da ordem da lista de releases para achar a versão mais nova.
- modo-agente: Quando o usuário inicia um agente, o sistema deve permitir escolher a conexão e o modelo de IA dele e a duração do trabalho.
- modo-agente: Quando o usuário pede para concluir, o sistema deve encerrar o agente com o que já foi salvo, sem tratá-lo como erro.
- modo-agente: Quando um agente termina, o sistema deve exibir o motivo e quantos testes, bugs e dúvidas ele deixou.
- modo-agente: Enquanto um agente está em execução, o sistema deve exibir a rodada atual, o limite e os cenários previstos e salvos.
- navegador: Quando uma chamada respondeu com sucesso e a página não leu o resto da resposta, o sistema deve exibi-la como interrompida, sem contá-la como falha.
- ponte-ide: Quando há mais de uma IDE conectada, o sistema deve permitir escolher qual delas recebe a tarefa.
- ponte-ide: O sistema não deve entregar a uma IDE a tarefa destinada a outra.
- testes: Quando um teste faz login, o sistema deve executá-lo em sessão limpa, sem alterar o login do usuário no navegador embutido, e permitir trocar a sessão de cada teste.
- testes: Quando um seletor encontra mais de um elemento ou nenhum visível, o sistema deve usar o único alcançável ou informar quantos encontrou, se está escondido e em que página.
- testes: Quando o usuário sai da edição de passos com alterações não salvas, o sistema deve pedir confirmação.
- testes: Quando o usuário escolhe ver a execução, o sistema deve mostrar o navegador durante o teste, inclusive o embutido.
- testes: Quando o usuário move testes para uma pasta, o sistema deve agrupá-los nela e permitir executar a pasta inteira.
- testes: O sistema não deve mostrar no Gherkin, no código, no relatório ou no que envia à IA o CPF ou CNPJ de um teste com o mascaramento ligado.
- testes: O sistema não deve preferir um seletor com parte gerada, como um id com número longo ou um rótulo com contagem, quando há outro.

## How it is known to work

- distribuicao: A versão mais nova é escolhida pelo número em qualquer ordem da lista, com e sem versões de teste — `test/updates.test.ts`
- modo-agente: Dois agentes usam conexões diferentes, escolhidas ao iniciar — `test/e2e-agent-control.test.ts`
- modo-agente: Uma exploração mostra o andamento, conclui quando o usuário pede e resume o que deixou — `test/e2e-agent-control.test.ts`
- navegador: Uma chamada com resposta 200 abandonada pela página não aparece como falha, e uma recusada continua aparecendo — `test/e2e-replay.test.ts`
- ponte-ide: Com duas IDEs conectadas, só a escolhida recebe a tarefa — `test/e2e-agent-control.test.ts`
- testes: Um login gravado passa na reexecução com o usuário já dentro do sistema, e o login dele continua — `test/e2e-replay.test.ts`
- testes: Um campo repetido na página é preenchido no lugar visível, e a falha diz por que o elemento não serviu — `test/e2e-replay.test.ts`
- testes: CPF e CNPJ viram um nome no Gherkin e no código, e o teste executa com o valor real — `test/documents.test.ts`
- testes: Sair da edição sem salvar pede confirmação, e executar durante a edição salva antes — `test/e2e-organize.test.ts`
- testes: Um teste no navegador embutido aparece na tela quando o usuário escolhe ver — `test/e2e-organize.test.ts`
- testes: Testes selecionados mudam de pasta, e a pasta executa só os dela — `test/e2e-organize.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Seletores estáveis, sessão por teste, diagnóstico do elemento e documentos protegidos | `npx vitest run test/documents.test.ts test/recording.test.ts test/data.test.ts test/profile.test.ts` | 1 |
| 2. Reexecutar um login gravado, chamadas 200 interrompidas e campos repetidos, no aplicativo | `xvfb-run -a npx vitest run test/e2e-replay.test.ts` | 1 |
| 3. Página Testes: abas, exibição da execução, pastas e seleção múltipla | `xvfb-run -a npx vitest run test/e2e-organize.test.ts` | 1 |
| 4. IA, duração, andamento e fim do agente, e IDE de destino das tarefas | `xvfb-run -a npx vitest run test/e2e-agent-control.test.ts` | 1 |
| 5. Versão mais nova, canal, faixa no topo, busca em Sobre e README | `npx vitest run test/updates.test.ts` | 1 |

## Scope

- src/shared/**
- src/main/**
- src/preload/**
- test/**
- src/renderer/**
- scripts/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
