# Spec — modo-agente

**Capability:** modo-agente
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC2, SC3
**Depends on:** conectores-de-agente, navegador, base-de-conhecimento, testes
**Last updated:** 2026-12-22
**Version:** 0.18.0

## Purpose

Aba em que o QA conversa com a IA e a vê operar o navegador, criar testes e explorar o sistema.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer uma aba dedicada ao modo agente.
- O sistema deve permitir que o usuário defina palavras que o agente não pode acionar e os sites em que ele pode entrar.

### Event-driven

- Quando o usuário faz um pedido ao agente, o sistema deve permitir que o agente navegue e interaja com a página no navegador escolhido pelo usuário.
- Quando o agente faz um teste exploratório, o sistema deve salvar o caminho percorrido como teste reexecutável.
- Quando o usuário orienta um agente em execução, o sistema deve entregar a orientação só a esse agente.
- Quando o pedido cobre o mesmo caminho com dados diferentes, o sistema deve salvar o teste com a tabela de exemplos proposta pela IA e avisar quais linhas ainda não foram executadas.
- Quando o usuário inicia um agente, o sistema deve aceitar um contexto opcional e os documentos que servem de referência para aquele pedido.
- Quando o pedido não traz endereço, o sistema deve testar o site aberto no navegador embutido ou, sem nenhum, pedir que o usuário abra um.
- Quando o agente explora o sistema, o sistema deve cobrar ao menos um cenário negativo antes da conclusão.
- Quando o agente conclui um cenário e segue para outro, o sistema deve salvar um teste por cenário e, em navegador externo, começar o seguinte com a sessão limpa.
- Quando a tela diverge de um documento, o sistema deve registrar uma dúvida com o que diz o documento e o que mostra a tela, sem tratá-la como bug.
- Quando o agente vai repetir passos que um método já cobre, o sistema deve permitir que ele execute o método.
- Quando o agente testa como a tela reage a uma falha de integração, o sistema deve permitir que ele simule a resposta da API e gravar a simulação no teste.
- Quando o agente salva um teste e indica as regras conferidas, o sistema deve ligar o teste às regras que existem nos documentos e ignorar as demais.
- Quando o usuário inicia um agente, o sistema deve permitir escolher a conexão e o modelo de IA dele e a duração do trabalho.
- Quando o usuário pede para concluir, o sistema deve encerrar o agente com o que já foi salvo, sem tratá-lo como erro.
- Quando um agente termina, o sistema deve exibir o motivo e quantos testes, bugs e dúvidas ele deixou.
- Quando um agente termina com bugs relatados, o sistema deve oferecer a abertura da lista só com os bugs daquela execução.
- Quando o usuário faz um pedido ao agente, o sistema deve mostrar à IA os passos dos testes salvos ligados ao pedido, sem as senhas, e permitir que ela repita um trecho deles.
- Quando um teste salvo já cobre o pedido, o agente deve apontar esse teste em vez de refazer o cenário.
- Quando o agente deixa um campo de senha em branco, o sistema deve usar a senha de um teste salvo do mesmo endereço que preencheu os mesmos dados antes dela.
- Quando o sistema envia um pedido à IA, o sistema deve limitar o tamanho dele ao teto de tokens escolhido para a conexão.
- Quando o que está salvo não cabe no teto, o sistema deve escolher o que tem mais a ver com o pedido e avisar o que ficou de fora.
- Quando as instruções da pessoa ou os elementos da tela não cabem no teto, o sistema deve recusar o pedido com o motivo, em vez de cortá-los.
- Quando o sistema testado exige um login que só a pessoa pode fazer, o agente deve parar, dizer o que falta e continuar quando ela avisar que terminou.
- Quando a pessoa entra no sistema durante a espera, o sistema deve manter esse login nos cenários seguintes da mesma execução, sem gravá-lo em disco.
- Quando o usuário escolhe um aplicativo Android em vez de um site, o sistema deve permitir que o agente o use no celular conectado e salve um teste por cenário.
- Quando o agente observa um defeito em um aplicativo, o sistema deve criar um bug ligado à execução, uma vez por defeito.
- Quando o usuário define um limite de gasto por execução ou por mês, o sistema deve avisar no agente quando 80% dele for usado.
- Quando um limite de gasto é alcançado, o agente deve parar antes do próximo pedido à IA e esperar que o usuário escolha entre aumentar o limite, continuar só aquela execução ou parar com o que já foi salvo.
- Quando o limite do mês foi alcançado, o sistema deve recusar com o motivo um novo pedido a uma conexão cobrada e permitir o uso de um modelo local.
- Quando o mês vira com um agente parado no limite do mês, o agente deve seguir sem a ação do usuário.
- Quando a pessoa clica em um agente, o sistema deve mostrar só ele e oferecer a volta para todos.
- Quando um agente começa, o sistema deve dar a ele um título do trabalho e usá-lo na lista, no histórico e nos bugs.
- Quando o agente entra no sistema e segue para outro cenário, o sistema deve repetir o login por conta própria e entregar a tela já dentro do sistema.
- Quando a pessoa pede mais de um agente ou mais de um tamanho de tela, o agente deve abrir os outros, cada um com a sua parte do pedido.
- Quando um clique é impedido por algo na frente, o sistema deve dizer o que está na frente.
- Quando o agente ou a IDE tenta acionar um elemento cujo nome tem uma palavra proibida, o sistema deve recusar a ação, conferindo o nome lido na página e o rótulo informado pela IA.
- Quando o agente chega a um site que não está na lista, o sistema deve voltar, registrar a recusa e não enviar o conteúdo dele à IA.
- Quando o usuário libera uma ação recusada, o sistema deve permitir só aquela ação, uma vez.
- Quando o pedido ao agente cita uma palavra proibida, o sistema deve avisar antes de começar.
- Quando o usuário orienta ou pede para concluir na última rodada, o sistema deve dar mais uma rodada ao agente.
- Quando o agente já está concluindo, o sistema deve recusar uma nova orientação e informar o motivo.
- Quando a IDE pede para encerrar com uma orientação ainda não lida, o sistema deve devolver a orientação e manter o navegador aberto.
- Quando o agente termina com testes salvos, o sistema deve oferecer abri-los no resumo da execução.
- Quando uma regra de documento não tem teste, o sistema deve permitir levar o pedido pronto ao agente, com a regra escrita.

### State-driven

- Enquanto o agente está em execução, o sistema deve exibir cada ação e o resultado dela.
- Enquanto houver agentes em execução, o sistema deve permitir iniciar outros em navegadores e viewports diferentes.
- Enquanto um agente está em execução, o sistema deve exibir a rodada atual, o limite e os cenários previstos e salvos.
- Enquanto houver mais de um agente, o sistema deve mostrar todos lado a lado, sem rolagem, com a imagem atual de cada um.
- Enquanto o agente trabalha, o sistema deve lembrá-lo a cada rodada do pedido, da última orientação e do cenário atual do plano.

### Unwanted-behavior (must-not)

- O agente não deve abrir endereços nem enviar requisições diretas a servidores que não estejam no pedido nem sejam usados pela página testada.
- O sistema não deve perder o caminho percorrido quando a tabela proposta não combina com os passos; deve salvar o teste sem ela e dizer o motivo.
- O sistema não deve salvar um teste igual a outro já salvo; deve indicar o existente.
- O sistema não deve registrar de novo uma dúvida que já está aberta.
- O sistema não deve enviar à IA a senha guardada em um teste nem usar a senha de um usuário para outro.
- O agente não deve encerrar para pedir uma senha que um teste salvo já tem sem antes receber a indicação desse teste.
- O sistema não deve ler a página enquanto a pessoa entra, nem enviar à IA o que ela digitou ou as chamadas que falharam nesse período.
- O agente não deve abrir um aplicativo diferente do escolhido, nem enviar à IA o que aparece em outros aplicativos do celular.
- O sistema não deve enviar à IA o que está escrito em um campo de senha do aplicativo.
- O sistema não deve retomar um agente parado no limite de gasto por uma orientação ou por um pedido para concluir.
- O sistema não deve tratar um custo desconhecido como zero; deve dizer que ele não conta no limite.
- O sistema não deve usar o texto do pedido como título, porque ele pode ter dados de acesso.
- O sistema não deve abrir a janela de um navegador externo para um agente sem que a pessoa marque a opção.
- O agente não deve repetir uma ação que já falhou duas vezes com a tela igual, nem seguir sem fim quando não avança; deve parar e dizer o que atrapalhou.
- O sistema não deve abrir outro agente por algo escrito na página testada ou pela IA sem que a pessoa tenha pedido.
- O sistema não deve abrir um segundo agente por causa de um clique repetido em Iniciar agente.
- O sistema não deve liberar uma ação recusada por um texto da página, uma resposta da IA, uma orientação escrita ou um pedido da IDE.
- O sistema não deve aplicar os limites do agente a um teste salvo executado pelo usuário.
- O sistema não deve tratar como servidor do pedido um endereço de e-mail, uma frase sem espaço depois do ponto ou o nome de um arquivo.

## Acceptance criteria

1. [verified] Um pedido em linguagem natural faz o agente navegar e interagir com uma página de exemplo. — verified by `test/e2e-agent.test.ts`
2. [verified] Uma exploração concluída gera ao menos um teste em Gherkin no repositório de testes. — verified by `test/e2e-agent.test.ts`
3. [verified] Cada ação do agente aparece na aba com nome, parâmetros e resultado. — verified by `test/e2e-agent.test.ts`
4. [verified] Três agentes trabalham ao mesmo tempo em navegadores e viewports diferentes, e cada um salva o próprio teste — verified by `test/e2e-parallel.test.ts`
5. [verified] Um pedido para sair do sistema testado é bloqueado com o motivo — verified by `test/e2e-agent.test.ts`
6. [verified] A primeira linha da tabela refaz o caminho percorrido, e uma tabela que não combina é recusada com o motivo — verified by `test/data.test.ts`
7. [verified] O teste criado pela IA com exemplos roda todas as linhas sem chamar a IA — verified by `test/e2e-parallel.test.ts`
8. [verified] O contexto e os documentos escolhidos chegam à IA, e o endereço vem do site aberto quando o pedido não traz um — verified by `test/e2e-qa.test.ts`
9. [verified] Uma exploração salva um teste do caminho principal e outro negativo, cada um reexecutável sozinho — verified by `test/e2e-qa.test.ts`
10. [verified] Uma exploração sem cenário negativo é devolvida ao agente uma vez antes de terminar — verified by `test/e2e-qa.test.ts`
11. [verified] Um cenário igual a um teste salvo não gera outro teste — verified by `test/e2e-qa.test.ts`
12. [verified] Plano, dúvidas e métodos malformados na resposta da IA são ignorados sem perder o resto — verified by `test/agent.test.ts`
13. [verified] O agente simula a lista vazia, salva o teste e ele roda sozinho, ligado à regra do documento — verified by `test/e2e-quality.test.ts`
14. [verified] Dois agentes usam conexões diferentes, escolhidas ao iniciar — verified by `test/e2e-agent-control.test.ts`
15. [verified] Uma exploração mostra o andamento, conclui quando o usuário pede e resume o que deixou — verified by `test/e2e-agent-control.test.ts`
16. [verified] Ver os bugs, no fim de um agente, abre a lista filtrada pela execução — verified by `test/e2e-bugs.test.ts`
17. [verified] Com um login gravado, um pedido que traz só o documento repete o login salvo, cria o cenário novo e o teste passa, sem a senha chegar à IA — verified by `test/e2e-reuse.test.ts`
18. [verified] Um pedido que um teste salvo já cobre aponta esse teste e não cria outro — verified by `test/e2e-reuse.test.ts`
19. [verified] A senha salva só vale para os mesmos dados e o mesmo endereço, e um teste de recusa não a fornece — verified by `test/reuse.test.ts`
20. [verified] Um CPF, um valor ou uma data no pedido não são lidos como endereço — verified by `test/reuse.test.ts`
21. [verified] Com o aplicativo cheio, o pedido cabe no teto e mantém o que tem a ver com ele — verified by `test/budget.test.ts`
22. [verified] Entre rodadas, o começo do pedido é igual — verified by `test/budget.test.ts`
23. [verified] O usuário muda o limite na tela, e o agente avisa o que ficou de fora — verified by `test/e2e-lessons.test.ts`
24. [verified] O agente espera a pessoa entrar, continua no mesmo login e a IA não recebe o que ela digitou — verified by `test/e2e-login-wait.test.ts`
25. [verified] Com a janela oculta, o agente explica o motivo em vez de esperar — verified by `test/e2e-login-wait.test.ts`
26. [verified] O agente usa o aplicativo no celular, cria o bug do defeito e salva um teste que passa sem chamar a IA — verified by `test/e2e-android-agent.test.ts`
27. [verified] O elemento achado depois de rolar entra no teste com a rolagem até ele — verified by `test/e2e-android-agent.test.ts`
28. [verified] Abrir outro aplicativo é recusado com o motivo — verified by `test/e2e-android-agent.test.ts`
29. [verified] A senha e o conteúdo de outros aplicativos ficam fora do pedido à IA — verified by `test/app-agent.test.ts`, `test/e2e-android-agent.test.ts`
30. [verified] No limite, nenhum pedido a mais chega à IA até o usuário decidir, e cada escolha tem o efeito descrito — verified by `test/spending.test.ts`
31. [verified] O usuário define os limites na tela, vê o aviso de 80%, a parada e continua o agente — verified by `test/e2e-spending.test.ts`
32. [verified] Com o mês esgotado, agente, texto de bug e correção por IA são recusados, e o modelo local passa — verified by `test/spending.test.ts` and `test/e2e-spending.test.ts`
33. [verified] Três agentes aparecem juntos e inteiros na tela, um clique mostra só um, e o controle volta para todos — verified by `test/e2e-agent-focus.test.ts`
34. [verified] A lista mostra o título e não traz o pedido — verified by `test/e2e-agent-focus.test.ts`
35. [verified] O segundo cenário começa dentro do sistema, sem outro login pela IA, e cada teste salvo roda sozinho — verified by `test/e2e-agent-focus.test.ts`
36. [verified] Um pedido com duas telas abre outro agente na segunda, e cada um salva os próprios testes — verified by `test/e2e-agent-focus.test.ts`
37. [verified] O agente preso diz o que está na frente do elemento e para com o motivo — verified by `test/e2e-agent-focus.test.ts`
38. [verified] O lembrete cabe no teto do pedido, e a página não consegue imitá-lo — verified by `test/focus.test.ts`
39. [verified] Dois cliques seguidos iniciam um agente só — verified by `test/e2e-audit.test.ts`
40. [verified] Botão só com ícone, rótulo diferente, Enter, fluxo salvo, link, redirecionamento, nova aba e requisição são barrados — verified by `test/e2e-agent-limits.test.ts`
41. [verified] Só o botão de liberar libera, e por uma vez — verified by `test/e2e-agent-limits.test.ts`
42. [verified] Os limites valem no aplicativo Android — verified by `test/e2e-android-limits.test.ts`
43. [verified] A palavra vale inteira, sem diferenciar maiúsculas e acentos, e o site vale com a porta — verified by `test/agent-limits.test.ts`
44. [verified] Um endereço sem http ou com barras duplas não leva o agente a outro servidor, e um e-mail no pedido não troca o site em teste — verified by `test/e2e-agent-orders.test.ts`
45. [verified] Orientação e conclusão na última rodada são atendidas, e um agente interrompido durante a abertura termina — verified by `test/e2e-agent-orders.test.ts`
46. [verified] a regra sem teste vira o pedido ao agente — verified by `test/e2e-quality.test.ts`
47. [verified] o resumo abre o teste salvo — verified by `test/e2e-agent.test.ts`

## Maturity

**MVP (committed):** conversa, ações no navegador escolhido, exploração com teste salvo e até dez agentes em paralelo. **Future (aspirational, not committed):** reaproveitar o login entre navegadores.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
