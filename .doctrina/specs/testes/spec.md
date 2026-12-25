# Spec — testes

**Capability:** testes
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC3
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.39.0

## Purpose

Repositório de testes escritos em Gherkin. Cada passo guarda a ação estruturada que o originou, da qual sai o código Playwright.

## Requirements (EARS)

### Ubiquitous

- O sistema deve armazenar em Gherkin todos os testes criados pela IA.
- O sistema deve manter o código da automação oculto até que o usuário peça para vê-lo.
- O sistema deve mostrar as últimas 10 execuções de cada teste, com navegador e ambiente.
- O sistema deve ordenar os testes de cada pasta com os que falharam primeiro e mostrar em cada linha as últimas execuções e os bugs ligados.
- O sistema deve gravar, localizar, conferir e executar os elementos de componentes com shadow DOM aberto do mesmo jeito que os do resto da página, com localizadores que o Playwright também entende.
- O sistema deve guardar as telas do sistema testado com elementos nomeados, e os passos dos testes devem apontar para eles.
- O sistema deve localizar um elemento por papel e nome, rótulo, texto ou identificador de teste, nessa ordem, e usar CSS só quando nenhum deles o identifica sozinho.
- O sistema deve permitir que o usuário defina o tempo de espera dos passos, com um valor próprio por ambiente que vale mais que o geral.
- O sistema deve permitir que o usuário escolha a rede do navegador entre normal, lenta e sem conexão, no teste e no navegador embutido.
- O sistema deve permitir que o usuário dê uma cor a cada ambiente e mostrá-la, com o nome dele, no Navegador, em Testes e no agente.
- O sistema deve permitir que o usuário defina metas de aprovação e de testes instáveis e compará-las com o resultado na Observabilidade.
- O sistema deve permitir que o usuário escolha o idioma das palavras-chave do Gherkin, as etiquetas de um teste novo e a regra do nome.

### Event-driven

- Quando o usuário pede um teste, o sistema deve gerar o cenário em Gherkin e a automação correspondente.
- Quando o usuário reexecuta um teste salvo, o sistema deve executar a automação sem chamar um modelo.
- Quando um seletor deixa de funcionar e o usuário aciona a IA, o sistema deve propor a correção para aprovação do usuário.
- Quando o usuário escolhe um navegador, o sistema deve reexecutar os testes nele.
- Quando o usuário grava um teste, o sistema deve transformar as ações dele no navegador embutido em passos, sem chamar um modelo.
- Quando uma ação não pode ser gravada, o sistema deve avisar o usuário durante a gravação.
- Quando o usuário salva os passos editados de um teste, o sistema deve conferir cada passo e descartar o resultado da versão anterior.
- Quando chega o dia e o horário agendados com o aplicativo aberto, o sistema deve executar os testes escolhidos e avisar o resultado.
- Quando o computador volta de uma suspensão que cobriu horários agendados, o sistema deve executar uma única vez.
- Quando um teste falha, o sistema deve guardar a tela daquele momento, mostrá-la junto do resultado e incluí-la no relatório em HTML.
- Quando o resultado de um teste muda ou é descartado, o sistema deve apagar a captura da falha anterior.
- Quando o usuário escolhe um ambiente, o sistema deve executar os testes nos endereços dele, sem alterar os testes salvos.
- Quando o resultado de um teste muda duas ou mais vezes nas mesmas condições, o sistema deve apontá-lo como instável.
- Quando um teste tem tabela de exemplos, o sistema deve executá-lo uma vez por linha, em um navegador novo, e indicar as linhas que falharam.
- Quando o usuário exporta um teste com exemplos, o sistema deve gerar um Esquema do Cenário e um código que roda um teste por linha.
- Quando um passo usa um dado do ambiente, o sistema deve preenchê-lo com o valor do ambiente escolhido.
- Quando o usuário busca, executa em grupo ou exporta o relatório, o sistema deve considerar só os testes listados.
- Quando o usuário pede para repetir as falhas, o sistema deve executar só os testes listados cujo último resultado é falha.
- Quando o usuário cola células de uma planilha na tabela de exemplos, o sistema deve distribuí-las a partir da célula escolhida e criar as colunas e linhas que faltam.
- Quando o usuário executa vários testes em navegador externo, o sistema deve rodar ao mesmo tempo o número de testes escolhido e mostrar o andamento do grupo.
- Quando o usuário interrompe a execução em grupo, o sistema deve encerrar os testes em andamento e não iniciar os que faltam.
- Quando um teste falha em navegador externo com a gravação ligada, o sistema deve guardar o vídeo da execução e permitir ver e salvar em arquivo.
- Quando o agente aponta uma sequência de passos reutilizável, o sistema deve guardá-la como método com parâmetros e trocar por ela a mesma sequência nos testes salvos.
- Quando um teste usa um método, o sistema deve executar os passos dele com os valores do teste e indicar em qual passo do método houve falha.
- Quando o usuário aprova a correção de um elemento que está em um método, o sistema deve corrigir o método para todos os testes que o usam.
- Quando o usuário exporta um teste que usa métodos, o sistema deve gravar os métodos como funções em um arquivo comum, sem repeti-los no teste.
- Quando o usuário cria um teste a partir de uma requisição, o sistema deve gerar um passo de API com método, endereço, cabeçalhos, corpo e status, e guardar as credenciais fora do Gherkin.
- Quando um passo de API declara campos do JSON, o sistema deve conferir cada um na resposta e informar o valor recebido quando ele difere.
- Quando um teste tem um passo de simulação, o sistema deve aplicá-la às chamadas da página até o passo que a encerra ou o fim do cenário.
- Quando um teste compara a tela, o sistema deve falhar se a mudança em relação à imagem aprovada passar do limite e exibir a aprovada, a atual e a diferença.
- Quando o usuário aprova a tela atual, o sistema deve usá-la como referência para o mesmo teste, navegador e viewport.
- Quando o usuário filtra os testes por resultado ou etiqueta, o sistema deve exibir e executar em grupo só os que atendem ao filtro.
- Quando um teste faz login, o sistema deve executá-lo em sessão limpa, sem alterar o login do usuário no navegador embutido, e permitir trocar a sessão de cada teste.
- Quando um seletor encontra mais de um elemento ou nenhum visível, o sistema deve usar o único alcançável ou informar quantos encontrou, se está escondido e em que página.
- Quando o usuário sai da edição de passos com alterações não salvas, o sistema deve pedir confirmação.
- Quando o usuário escolhe ver a execução, o sistema deve mostrar o navegador durante o teste, inclusive o embutido.
- Quando o usuário move testes para uma pasta, o sistema deve agrupá-los nela e permitir executar a pasta inteira.
- Quando o usuário abre um teste da lista, o sistema deve exibir o detalhe ao lado dela e devolver a largura à lista quando ele é fechado.
- Quando o usuário seleciona testes, o sistema deve permitir executar, mover, etiquetar, exportar e excluir todos juntos.
- Quando o teste é de aplicativo, o sistema deve exportá-lo só em Gherkin e mostrar o aparelho no lugar do navegador.
- Quando o usuário corrige um elemento de uma tela, o sistema deve aplicar a correção a todos os testes e fluxos que o usam.
- Quando o usuário monta um teste, o sistema deve permitir escolher tela, elemento, ação e valor sem escrever seletor nem código.
- Quando o usuário grava a partir de um passo, o sistema deve inserir as ações gravadas naquele ponto do teste.
- Quando o usuário pede para conferir um elemento, o sistema deve destacá-lo na página aberta ou informar por que não o encontrou, e guardar na tela se ele está estável, frágil ou não achado.
- Quando existem testes sem telas, o sistema deve propor telas e elementos a partir deles e aplicar só o que o usuário confirmar.
- Quando o usuário salva um teste sem nenhuma conferência, o sistema deve avisar que ele não confere nada e permitir salvar.
- Quando o usuário executa ou agenda uma suíte, o sistema deve executar os testes que têm as etiquetas dela.
- Quando um teste tem o passo de acessibilidade, o sistema deve verificar a página ou o elemento no estado em que o teste os deixou e falhar se houver problema da gravidade escolhida ou maior que não foi aceito.
- Quando o passo de acessibilidade falha, o sistema deve listar a regra, os elementos e a correção, e permitir relatar cada problema como bug.
- Quando o usuário aceita um problema de acessibilidade, o sistema deve exigir o motivo, guardar quem aceitou e uma validade opcional, e continuar mostrando o problema no resultado.
- Quando a pessoa depura um teste, o sistema deve abrir a página ao lado dos passos e executar um passo a cada pedido dela.
- Quando um passo falha na depuração, o sistema deve parar nele, mostrar o motivo e deixar corrigir e tentar de novo sem recomeçar.
- Quando a pessoa pausa a depuração, o sistema deve interromper o passo em andamento sem marcá-lo como falho.
- Quando a pessoa cancela o arrasto com Esc, o sistema deve devolver o passo ao lugar de antes.
- Quando um teste tem o passo de evento do Google Analytics, o sistema deve esperar o evento com os valores informados, na web e no aplicativo, e dizer o parâmetro que veio diferente.
- Quando a pessoa fecha ou reinicia o aplicativo com algo por salvar, o sistema deve pedir confirmação antes.
- Quando a pessoa sai da depuração enquanto o navegador ou o celular ainda abre, o sistema deve encerrá-la e liberar o que ela usava.
- Quando a pessoa usa Ctrl+F, o sistema deve levar o foco à busca da página.
- Quando uma execução em grupo termina, o sistema deve manter o resultado na página Testes até a pessoa fechar, com um atalho para o que falhou.
- Quando a pessoa interrompe um teste, o sistema deve parar na hora, mesmo com uma página que não responde.
- Quando um teste de um grupo não pode começar, como por falta de um dado, o sistema deve executar os outros e dizer qual não começou e por quê.
- Quando a pessoa sai de um formulário de dado, ambiente ou suíte com mudanças, o sistema deve perguntar antes de perdê-las.
- Quando um teste falha e a repetição está ligada, o sistema deve executá-lo de novo até o limite escolhido, guardar uma execução só e manter a primeira falha.
- Quando um teste passa só na repetição, o sistema deve contá-lo como aprovado e indicar que ele é instável.
- Quando o usuário troca o idioma com um projeto aberto, o sistema deve pedir confirmação antes de regravar os arquivos.
- Quando o usuário dá um duplo clique, arrasta um elemento até outro ou aciona um item que a página só mostra com o mouse em cima durante a gravação, o sistema deve gravar os passos que repetem a ação.
- Quando chega o horário agendado e há outros testes em execução, o sistema deve esperar que terminem e então executar uma vez.
- Quando o usuário sai de uma mudança de nome não salva, o sistema deve perguntar antes de descartá-la.
- Quando um teste é exportado como código, o sistema deve conferir textos, valores e opções de lista do mesmo jeito que o aplicativo confere.
- Quando a gravação escolhe a opção sem texto de uma lista, o sistema deve guardar e repetir essa escolha.
- Quando o usuário busca testes, o sistema deve achar os que têm todas as palavras no nome, na funcionalidade, na pasta ou nas etiquetas, em qualquer ordem.
- Quando o usuário sai da página com o relato de uma falha aberto, o sistema deve mantê-lo com o que foi escrito até ele ser salvo ou descartado.
- Quando o usuário troca de suíte, fecha um elemento de tela ou deixa etiquetas editadas sem salvar, o sistema deve perguntar antes de perder as mudanças.
- Quando uma pasta só tem subpastas, o sistema deve mostrá-la na lista e permitir executá-la inteira.
- Quando um arrasto não termina em outro elemento durante a gravação, o sistema deve avisar que ele não foi gravado.
- Quando um passo envia um arquivo, o sistema deve gerar o arquivo com o nome e o tamanho pedidos e entregá-lo ao campo de arquivo ligado ao elemento.
- Quando a pessoa escolhe um arquivo durante a gravação, o sistema deve gravar o envio com o nome e o tamanho dele e avisar que o conteúdo não foi copiado.
- Quando um passo de API guarda um campo da resposta com um nome, o sistema deve usar o valor nos passos seguintes do mesmo cenário em que o nome aparece entre < e >.
- Quando a pessoa escolhe um contrato OpenAPI ou Swagger e as operações, o sistema deve criar um teste por caso de sucesso, campo ausente, limite, falta de autorização e item inexistente, com o status declarado no contrato.
- Quando um passo confere o tempo da página, o sistema deve medir a última página aberta e falhar acima do limite, dizendo o tempo e o limite.
- Quando a pessoa abre um teste que mede o tempo, o sistema deve mostrar as medidas das últimas execuções de cada página, com o limite marcado.
- Quando a pessoa pede a explicação de uma falha, o sistema deve mostrar a causa sugerida pela IA, a certeza, o motivo e os sinais, sem executar o teste de novo.
- Quando a pessoa escolhe a causa de uma falha, o sistema deve guardar a escolha com o resultado, até a próxima execução, e mostrar no relatório.

### State-driven

- Enquanto a depuração está parada, o sistema deve deixar incluir, editar, mover e tirar passos, e usar a versão da tela no próximo avanço.
- Enquanto a pessoa arrasta um passo, o sistema deve mostrar a caixa junto do ponteiro e abrir o espaço em que ela vai entrar.
- Enquanto a janela está no menor tamanho, a lista de testes deve mostrar o nome de cada teste em até duas linhas e manter a ação principal à vista.
- Enquanto um teste está em execução, o sistema deve mostrar o ambiente com que ele começou.
- Enquanto o contrato não declara a resposta de um caso, o sistema deve usar o status de costume e dizer em quantos casos isso acontece.

### Unwanted-behavior (must-not)

- O sistema não deve alterar um teste salvo por correção da IA sem a aprovação do usuário.
- O sistema não deve expor a gravação ao site testado nem mostrar no Gherkin a senha digitada.
- O sistema não deve salvar um passo incompleto; deve dizer qual passo tem problema e manter a edição aberta.
- O sistema não deve executar um teste em outro endereço quando o ambiente escolhido não existe mais; deve avisar.
- O sistema não deve salvar uma tabela com coluna que nenhum passo usa.
- O sistema não deve executar um teste com dado sem valor, nem incluir senhas de ambientes ou de tabelas nas exportações, no relatório ou nas mensagens de falha.
- O sistema não deve manter o vídeo de um teste que passou, foi editado ou foi excluído.
- O sistema não deve guardar senha em um método nem dois métodos com os mesmos passos.
- O sistema não deve quebrar testes quando um método é desfeito; deve devolver os passos a cada teste.
- O sistema não deve aplicar a um teste a simulação que o usuário ligou no navegador.
- O sistema não deve aprovar uma tela sem o pedido do usuário.
- O sistema não deve mostrar no Gherkin, no código, no relatório ou no que envia à IA o CPF ou CNPJ de um teste com o mascaramento ligado.
- O sistema não deve preferir um seletor com parte gerada, como um id com número longo ou um rótulo com contagem, quando há outro.
- O sistema não deve deixar de avisar quando um componente com shadow DOM fechado impede a gravação do que foi preenchido nele.
- O sistema não deve salvar um teste que mistura passos de site e de aplicativo.
- O sistema não deve apagar um elemento em uso sem mostrar quais testes e fluxos dependem dele.
- O sistema não deve alterar um teste salvo ao organizar telas sem a confirmação do usuário.
- O sistema não deve apresentar uma verificação automática sem problemas como prova de que a página é acessível.
- A depuração não deve mudar o último resultado, o histórico nem as imagens aprovadas do teste.
- O sistema não deve incluir em uma exportação a senha ou o token escrito no endereço ou no corpo de um passo de API.
- O sistema não deve repetir um teste quando falta algo que só a pessoa resolve, nem depois que a pessoa interrompe.
- O sistema não deve deixar a rede escolhida para um teste valendo no navegador depois que ele termina ou é interrompido.
- O sistema não deve arredondar um resultado para cima ao compará-lo com a meta.
- O sistema não deve criar arquivos em um projeto que não usa essas opções.
- O sistema não deve salvar nem executar uma linha de exemplo que deixa uma conferência sem texto.
- O sistema não deve excluir só uma parte dos testes selecionados quando um deles não pode ser excluído.
- O sistema não deve salvar um passo que arrasta sem o passo seguinte dizer onde soltar.
- O sistema não deve guardar no teste o conteúdo do arquivo que a pessoa escolheu.
- O sistema não deve mostrar em mensagens, nem deixar a IA digitar em um campo comum, um valor guardado que tem nome de senha.
- O sistema não deve seguir com um passo que guarda um campo ausente ou vazio, nem aceitar um nome que já é de um dado ou de uma coluna.
- Se a operação usa um corpo que não é JSON ou uma autenticação não aceita, então o sistema deve deixá-la de fora e mostrar o motivo.
- Se o navegador não informa a medida escolhida, então o sistema deve falhar o passo e dizer isso, sem supor um tempo.
- Se o teste rodou de novo enquanto a IA respondia, então o sistema deve descartar a resposta e avisar.

### Optional

- Onde o sistema operacional pede menos movimento, a lista deve mudar sem animação.

## Acceptance criteria

1. [verified] Um teste gerado pela IA aparece em Gherkin e o código só aparece quando solicitado. — verified by `test/e2e-agent.test.ts`
2. [verified] Um teste salvo é reexecutado com todos os conectores de IA desligados. — verified by `test/e2e-agent.test.ts`
3. [verified] Uma correção proposta para um seletor quebrado só altera o teste depois da aprovação. — verified by `test/e2e-agent.test.ts`
4. [verified] Os testes salvos rodam no Chrome, em paralelo e sem IA — verified by `test/e2e-parallel.test.ts`
5. [verified] Um login feito à mão vira um teste em Gherkin que, reexecutado, envia os mesmos dados — verified by `test/e2e-record.test.ts`
6. [verified] Um clique dentro de iframe mostra o aviso de que não foi gravado — verified by `test/e2e-record.test.ts`
7. [verified] A página testada não encontra nenhum sinal da gravação no próprio contexto — verified by `test/e2e-record.test.ts`
8. [verified] Um passo vazio é recusado com o número dele — verified by `test/editing.test.ts`
9. [verified] Um teste que falhava passa depois de ter passos editados, acrescentados e reordenados — verified by `test/e2e-tests.test.ts`
10. [verified] O próximo horário respeita os dias escolhidos, e horários perdidos na suspensão geram uma só execução — verified by `test/schedule.test.ts`
11. [verified] No horário, o aplicativo executa a funcionalidade agendada e mostra o resultado — verified by `test/e2e-tests.test.ts`
12. [verified] A captura existe só enquanto a falha é o último resultado — verified by `test/failure-image.test.ts`
13. [verified] Uma falha no Chrome e outra no navegador embutido mostram a tela do momento — verified by `test/e2e-environments.test.ts`
14. [verified] Site e API são trocados pelos do ambiente, e endereços de terceiros ficam como estão — verified by `test/environments.test.ts`
15. [verified] O mesmo teste passa em homologação e falha em produção, onde a tela é outra — verified by `test/e2e-environments.test.ts`
16. [verified] Os ambientes acompanham o perfil exportado — verified by `test/profile.test.ts`
17. [verified] Um defeito corrigido ou uma diferença entre navegadores ou ambientes não conta como instabilidade — verified by `test/test-history.test.ts`
18. [verified] Um teste que alterna no mesmo ambiente aparece como instável — verified by `test/e2e-environments.test.ts`
19. [verified] O código exportado roda uma vez por linha com os valores dela — verified by `test/data.test.ts`
20. [verified] Cada linha envia os próprios dados ao sistema, e só a linha errada falha — verified by `test/e2e-examples.test.ts`
21. [verified] A senha do ambiente chega ao sistema testado e não aparece na interface — verified by `test/e2e-examples.test.ts`
22. [verified] O perfil exportado não contém as senhas, e importá-lo não apaga as deste computador — verified by `test/profile.test.ts`
23. [verified] Um texto como <script> continua no teste como foi escrito — verified by `test/data.test.ts`
24. [verified] A execução em grupo roda só os testes pedidos — verified by `test/batch.test.ts`
25. [verified] A busca ignora acentos, a cópia abre pronta para editar e só a falha se repete — verified by `test/e2e-examples.test.ts`
26. [verified] Células do Excel, com vazios, aspas e quebras de linha, ocupam as posições certas — verified by `test/data.test.ts`
27. [verified] Uma tabela colada com o cabeçalho roda como exemplos do teste — verified by `test/e2e-examples.test.ts`
28. [verified] A execução em grupo respeita o número escolhido e informa quantos terminaram e falharam — verified by `test/batch.test.ts`
29. [verified] Interromper o grupo encerra os testes em andamento e deixa os demais sem executar — verified by `test/e2e-video.test.ts`
30. [verified] Um teste que falha no Chrome guarda um vídeo que o aplicativo reproduz e salva em arquivo — verified by `test/e2e-video.test.ts`
31. [verified] O vídeo é apagado quando o teste passa, é editado ou é excluído — verified by `test/failure-image.test.ts`
32. [verified] Uma sequência vira método, a senha vira parâmetro e os testes que a repetiam passam a usá-lo — verified by `test/methods.test.ts`
33. [verified] Os passos expandidos de um teste com métodos são iguais aos passos originais — verified by `test/methods.test.ts`
34. [verified] O código exportado importa os métodos de um arquivo comum e compila — verified by `test/methods.test.ts`
35. [verified] Uma correção aprovada em um teste vale para os outros que usam o mesmo método — verified by `test/e2e-qa.test.ts`
36. [verified] Desfazer um método mantém os testes executáveis — verified by `test/methods.test.ts`
37. [verified] Voltar, recarregar e conferir campo recusado ou botão desabilitado funcionam no embutido e no Chrome — verified by `test/e2e-qa.test.ts`
38. [verified] Um teste criado de uma requisição repete a chamada com as credenciais e não as mostra — verified by `test/e2e-api.test.ts`
39. [verified] Um campo do JSON diferente do esperado falha com o valor recebido — verified by `test/e2e-api.test.ts`
40. [verified] Um teste com simulação dá o mesmo resultado no embutido e no Chrome, e a simulação do usuário volta depois — verified by `test/e2e-api.test.ts`
41. [verified] A tela sem mudança passa e a tela alterada falha, no embutido e no Chrome, sem contar o elemento ignorado — verified by `test/e2e-quality.test.ts`
42. [verified] Etiquetas e resultado filtram a lista, e o agendamento aceita uma etiqueta — verified by `test/e2e-quality.test.ts`
43. [verified] Um login gravado passa na reexecução com o usuário já dentro do sistema, e o login dele continua — verified by `test/e2e-replay.test.ts`
44. [verified] Um campo repetido na página é preenchido no lugar visível, e a falha diz por que o elemento não serviu — verified by `test/e2e-replay.test.ts`
45. [verified] CPF e CNPJ viram um nome no Gherkin e no código, e o teste executa com o valor real — verified by `test/documents.test.ts`
46. [verified] Sair da edição sem salvar pede confirmação, e executar durante a edição salva antes — verified by `test/e2e-organize.test.ts`
47. [verified] Um teste no navegador embutido aparece na tela quando o usuário escolhe ver — verified by `test/e2e-organize.test.ts`
48. [verified] Testes selecionados mudam de pasta, e a pasta executa só os dela — verified by `test/e2e-organize.test.ts`
49. [verified] Em cada pasta, os testes que falharam vêm primeiro, com as últimas execuções e os bugs ligados na linha — verified by `test/e2e-tests-list.test.ts`
50. [verified] Uma etiqueta aplicada em lote chega só aos testes selecionados — verified by `test/e2e-tests-list.test.ts`
51. [verified] O motor e o Playwright acham o mesmo elemento dentro de componentes aninhados, repetidos e com conteúdo encaixado — verified by `test/shadow.test.ts`
52. [verified] Um teste gravado dentro de componentes, com campos, senha, lista e botões, passa no navegador embutido e no Chrome, e um componente fechado gera aviso — verified by `test/e2e-shadow.test.ts`
53. [verified] Um teste de aplicativo é exportado sem arquivo Playwright, e passos de site e de aplicativo não se misturam — verified by `test/app-steps.test.ts`
54. [verified] A gravação de um botão com nome gera um localizador por papel e nome, e o código exportado usa getByRole — verified by `test/locators.test.ts`
55. [verified] Um localizador que encontra mais de um elemento é trocado pelo próximo da ordem ou completado até ser único — verified by `test/locators.test.ts`
56. [verified] Corrigir um elemento corrige os testes e fluxos que o usam — verified by `test/screens.test.ts`
57. [verified] Os testes de versões anteriores executam sem conversão, e o perfil leva e traz as telas — verified by `test/profile.test.ts`
58. [verified] Um teste montado só com escolhas na interface passa na execução — verified by `test/e2e-builder.test.ts`
59. [verified] Um trecho gravado entra no ponto escolhido do teste — verified by `test/e2e-builder.test.ts`
60. [verified] Conferir uma tela mostra quais elementos estão estáveis, frágeis e não achados — verified by `test/e2e-builder.test.ts`
61. [verified] Reordenar passos funciona só com o teclado — verified by `test/e2e-builder.test.ts`
62. [verified] Excluir um elemento em uso mostra os testes afetados e pede confirmação — verified by `test/e2e-builder.test.ts`
63. [verified] Uma suíte executa só os testes com as etiquetas dela — verified by `test/e2e-builder.test.ts`
64. [verified] O passo encontra o mesmo problema no navegador embutido e no Chrome — verified by `test/e2e-a11y-step.test.ts`
65. [verified] Um problema aceito com motivo não derruba o teste, e um novo ou com validade vencida derruba — verified by `test/a11y-step.test.ts`
66. [verified] Um problema abaixo da gravidade escolhida aparece no resultado sem derrubar o teste — verified by `test/a11y-step.test.ts`
67. [verified] Um problema do resultado vira bug com regra, elemento e correção — verified by `test/e2e-a11y-step.test.ts`
68. [verified] O projeto exportado verifica com o mesmo nível, gravidade e problemas aceitos — verified by `test/a11y-step.test.ts`
69. [verified] Nenhum passo roda antes do pedido, e uma falha é corrigida e refeita na mesma página aberta — verified by `test/e2e-debug.test.ts`
70. [verified] Um elemento escolhido na página e uma conferência entram no ponto em que a execução parou, e salvar não a encerra — verified by `test/e2e-debug.test.ts`
71. [verified] Incluir, tirar ou mover um passo mantém o ponto da execução — verified by `test/debugging.test.ts`
72. [verified] Os vizinhos se deslocam durante o arrasto, a ordem nova é salva, e Esc a desfaz — verified by `test/e2e-step-drag.test.ts`
73. [verified] Um passo muda de lugar só pelo teclado — verified by `test/e2e-step-drag.test.ts`
74. [verified] O passo espera um evento que sai depois da ação e aponta o valor errado, no navegador embutido, no Chrome e no aplicativo — verified by `test/e2e-tags.test.ts`
75. [verified] O código Playwright exportado confere o mesmo evento — verified by `test/e2e-tags.test.ts`
76. [verified] Fechar o aplicativo com um teste em edição pergunta antes, e cancelar mantém a edição — verified by `test/e2e-audit.test.ts`
77. [verified] Sair da tela com o celular ainda conectando libera o celular — verified by `test/e2e-android-tests.test.ts`
78. [verified] Senha e token no endereço, no formulário ou no JSON de um passo não saem com o teste — verified by `test/data.test.ts`
79. [verified] Na janela de 1024 x 640, nada passa da largura, e o nome do teste e a ação principal estão à vista — verified by `test/e2e-audit.test.ts`
80. [verified] Ctrl+F foca a busca, e excluir um teste confirma e leva o foco ao vizinho — verified by `test/e2e-audit.test.ts`
81. [verified] O resultado do grupo continua ao trocar de página, filtra o que falhou e pode ser fechado — verified by `test/e2e-tests-list.test.ts`
82. [verified] Interromper encerra a execução com uma página parada — verified by `test/e2e-forms.test.ts`
83. [verified] Um teste sem o dado preenchido não para o grupo — verified by `test/batch.test.ts`
84. [verified] Os formulários perguntam antes de sair, e deixar de ser senha pede o valor de novo — verified by `test/e2e-forms.test.ts`
85. [verified] A espera do ambiente vale mais que a geral, e a página que não abre diz o prazo — verified by `test/e2e-execution.test.ts`
86. [verified] A repetição guarda uma execução e a primeira falha, e não repete o que só a pessoa resolve — verified by `test/execution.test.ts`
87. [verified] A rede muda de verdade, aparece na tela e volta ao normal no fim — verified by `test/e2e-execution.test.ts`
88. [verified] A cor aparece com o nome do ambiente no Navegador, em Testes e no agente — verified by `test/e2e-project-style.test.ts`
89. [verified] A meta compara o valor real e leva aos testes instáveis — verified by `test/e2e-project-style.test.ts`
90. [verified] Trocar o idioma pergunta antes, muda só as palavras-chave e pode ser desfeito — verified by `test/project-style.test.ts`
91. [verified] As opções vão com a pasta e sobrevivem à junção de versões — verified by `test/project-style.test.ts`
92. [verified] A linha de exemplo vazia é recusada ao salvar e ao executar, dizendo a linha e a coluna — verified by `test/data.test.ts`
93. [verified] O controle deslizante repete o valor gravado, e as ações que não são gravadas avisam — verified by `test/e2e-record-gaps.test.ts`
94. [verified] Um agendamento que coincide com testes em andamento roda uma vez depois deles — verified by `test/schedule.test.ts`
95. [verified] A exclusão em grupo tira todos os testes ou nenhum — verified by `test/storage.test.ts`
96. [verified] Sair com um nome novo não salvo pede confirmação — verified by `test/e2e-forms.test.ts`
97. [verified] Um teste criado de uma requisição com cabeçalho vazio continua editável — verified by `test/regression.test.ts`
98. [verified] o código exportado e o aplicativo dão o mesmo resultado nas mesmas páginas — verified by `test/exported-code.test.ts`
99. [verified] O relato de uma falha, os nomes, as suítes e os elementos editados não se perdem sem aviso — verified by `test/e2e-unsaved.test.ts`
100. [verified] Uma pasta que só tem subpastas aparece e é executada inteira — verified by `test/e2e-unsaved.test.ts`
101. [verified] Duplo clique, item que só aparece com o mouse, arrasto por código e arrasto nativo são gravados e se repetem no embutido e no Chrome — verified by `test/e2e-record-gaps.test.ts`
102. [verified] O projeto exportado repete os passos do mouse — verified by `test/e2e-project-run.test.ts`
103. [verified] O arquivo gerado tem o nome, o tipo e o tamanho pedidos, e um nome com caminho é recusado — verified by `test/test-file.test.ts`
104. [verified] O envio é gravado e se repete no embutido e no Chrome, com o campo escondido — verified by `test/e2e-record-gaps.test.ts`
105. [verified] O valor guardado entra no endereço, no corpo e nas conferências, e um segredo não aparece no erro — verified by `test/keep-value.test.ts`
106. [verified] A pessoa guarda um valor no editor, o usa no passo seguinte e vê o motivo quando o campo não existe — verified by `test/e2e-api.test.ts`
107. [verified] O projeto exportado repete a chamada com o valor guardado — verified by `test/e2e-project-run.test.ts`
108. [verified] Os casos seguem os limites, a obrigatoriedade e as respostas do contrato — verified by `test/contract.test.ts`
109. [verified] Os testes criados rodam sem abrir uma página, acham o limite que a API não confere e não se repetem — verified by `test/e2e-contract.test.ts`
110. [verified] As medidas da mesma página ficam em ordem, com a mais lenta de cada execução — verified by `test/page-time.test.ts`
111. [verified] O teste passa com a página rápida, falha com a lenta e mostra o histórico, no embutido e no Chrome — verified by `test/e2e-page-time.test.ts`
112. [verified] O pedido leva os fatos sem dados sensíveis, e uma resposta fora do formato é recusada — verified by `test/failure.test.ts`
113. [verified] A IA sugere, a pessoa decide, e a senha do teste não entra no resultado nem no pedido — verified by `test/e2e-failure-cause.test.ts`

## Maturity

**MVP (committed):**

- Testes de interface e de API, reexecução e correção aprovada.

**Future (aspirational, not committed):**


## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
