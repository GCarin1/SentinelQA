# Spec — captura-de-bugs

**Capability:** captura-de-bugs
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC1
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.10.0
**Risk:** high

## Purpose

Transforma o que o QA vê no navegador em um relato de bug completo, para interface e para API, escrito à mão ou com apoio da IA.

## Requirements (EARS)

### Ubiquitous

- O sistema deve armazenar os bugs localmente, com evidências e especificações técnicas.
- O sistema deve permitir que o usuário ative ou desative o mascaramento de dados sensíveis.
- O sistema deve mostrar o status de cada bug: aberto, corrigido ou validado.
- O sistema deve mostrar os bugs em uma lista com miniatura da captura ou método e status da API e permitir agrupá-los por execução, página, severidade ou data.
- O sistema deve permitir que o usuário defina um modelo de relato com a severidade inicial, as seções obrigatórias e o começo do título.
- O sistema deve permitir que o usuário informe outros nomes de campo a mascarar e mostrar o efeito em um texto de teste antes de salvar.

### Event-driven

- Quando o usuário relata um bug a partir de um elemento, o sistema deve preencher o relato com captura de tela, seletor, dimensões, URL e viewport.
- Quando o usuário relata um bug a partir de uma requisição, o sistema deve preencher o relato com método, URL, status, cabeçalhos, corpo e resposta.
- Quando o usuário envia o relato ao agente, o sistema deve devolver título e descrição organizados para revisão.
- Quando o usuário pede ao agente que crie o bug, o sistema deve salvar o bug criado pelo agente.
- Quando um teste falha, o sistema deve oferecer ao usuário a opção de relatar um bug e mostrar os bugs já relatados a partir desse teste.
- Quando o usuário relata um bug a partir de um teste que falhou, o sistema deve preencher o relato com a tela da falha, os passos até o que falhou, a mensagem, o navegador, o ambiente e a linha de exemplo.
- Quando o usuário marca uma captura, o sistema deve desenhar caixas e setas sobre ela e permitir desfazer antes de aplicar.
- Quando o usuário cobre uma área da captura, o sistema deve substituir os pixels da área por uma cor opaca na imagem salva, exportada e enviada.
- Quando o usuário pede para retestar um bug ligado a um teste, o sistema deve executar o teste e sugerir o status pelo resultado.
- Quando o usuário pede para retestar um bug sem teste ligado, o sistema deve abrir no navegador a página em que ele foi relatado ou, em um bug de aplicativo, abrir o aplicativo no celular conectado sem limpar os dados e informar quando a versão instalada é outra.
- Quando um bug novo é salvo, o sistema deve mostrar na barra lateral a quantidade de bugs ainda não vistos.
- Quando o usuário abre um bug novo ou marca os novos como vistos, o sistema deve considerá-los vistos.
- Quando o usuário exclui os bugs selecionados, o sistema deve informar a quantidade e apagar todos depois de uma confirmação.
- Quando o usuário clica com o botão direito em um elemento, o sistema deve abrir um menu com relatar bug, capturar APIs, copiar seletor, copiar imagem e testar com o agente.
- Quando o usuário relata um bug pelo menu do elemento, o sistema deve guardar só a imagem do elemento, o seletor, o tamanho, a posição e as APIs capturadas dele.
- Quando o usuário pede para capturar as APIs de um elemento, o sistema deve listar as chamadas de API iniciadas até 3 segundos depois do clique do usuário nele.
- Quando o usuário verifica a acessibilidade de um elemento pelo menu, o sistema deve listar só os problemas dele e do que está dentro dele.
- Quando o usuário pede para simular falha na API de um elemento, o sistema deve oferecer as chamadas capturadas dele e, sem captura, pedir antes o clique do usuário.
- Quando o usuário cria um teste a partir de um elemento, o sistema deve abrir a edição com os passos de abrir a página, ver o elemento e a ação dele, sem salvar nem executar.
- Quando o usuário pede as medidas de um elemento, o sistema deve exibir tamanho, posição, espaçamentos, fonte, cores e contraste do texto.
- Quando o usuário abre um bug da lista, o sistema deve exibir o detalhe para leitura ao lado dela e devolver a largura à lista quando ele é fechado.
- Quando o usuário seleciona bugs, o sistema deve permitir mudar o status e a severidade, exportar e excluir todos juntos.
- Quando o agente relata um defeito em um elemento da tela, o sistema deve guardar a página com o elemento contornado e a imagem só dele.
- Quando o usuário relata um bug da tela do aplicativo Android, o sistema deve preencher o relato com a captura, o aplicativo, a versão, a tela, o aparelho e a versão do Android.
- Quando o usuário relata um bug a partir de um elemento inspecionado, o sistema deve usar a imagem parada da inspeção e incluir a imagem do elemento, o localizador, a posição e o tamanho.
- Quando o aplicativo em teste fechou por um erro, o sistema deve incluir no relato o registro desse fechamento.
- Quando o agente relata um defeito em um aplicativo, o sistema deve criar o bug com a tela, os dados do aparelho e os passos do cenário até ali.
- Quando um relato novo é aberto, o sistema deve preencher a severidade e o começo do título pelo modelo, sem repetir o que o título já tem.
- Quando o usuário salva um relato novo sem uma seção obrigatória, o sistema deve recusar, dizer o que falta e manter o que foi escrito.
- Quando a IA cria um bug sem uma seção obrigatória a pedido do usuário, o sistema deve manter o texto no formulário para ser completado, sem salvar.
- Quando o agente ou a IDE relata um bug sem uma seção obrigatória, o sistema deve salvar o bug e indicar o que falta.

### State-driven

- Enquanto o mascaramento está ativo, o sistema deve ocultar senhas, tokens e dados pessoais reconhecidos no texto enviado à IA e no texto exportado.
- Enquanto o texto do bug é igual ao salvo, o sistema deve manter desativado o botão de salvar alterações.
- Enquanto o mascaramento está ativo, o sistema deve ocultar também o valor dos campos informados pelo usuário, sem diferenciar maiúsculas, acentos, traços e espaços.
- Enquanto o mascaramento está ativo, o sistema deve ocultar números de cartão de 13 a 19 dígitos com dígito verificador válido, também sem espaços, e celulares brasileiros com DDD.

### Unwanted-behavior (must-not)

- O sistema não deve deixar o conteúdo capturado do site encerrar o bloco de evidência do pedido à IA nem criar outro.
- O sistema não deve transformar uma falha de teste em bug sem a confirmação do usuário.
- O sistema não deve incluir no relato senhas de testes, de ambientes ou de tabelas de exemplos.
- O sistema não deve guardar a versão descoberta de uma captura depois que a cobertura é aplicada.
- O sistema não deve trocar a imagem de um bug salvo sem a confirmação do usuário.
- O sistema não deve mudar o status de um bug sem a confirmação do usuário.
- O sistema não deve clicar no elemento sozinho para descobrir as APIs que ele aciona.
- O sistema não deve mostrar na lista de bugs os parâmetros do endereço da página ou da API.
- O sistema não deve guardar no bug a tela, os elementos ou o registro de outro aplicativo do celular.
- O sistema não deve incluir nos passos nem nos dados técnicos do relato o que foi digitado em um campo de senha do aplicativo.
- O sistema não deve enviar à IA a captura da tela do celular.
- O sistema não deve trocar os campos mascarados deste computador ao importar um perfil, só acrescentar os que faltam.
- O sistema não deve alterar bugs já salvos quando o modelo muda.

## Acceptance criteria

1. [verified] Um bug relatado a partir de um elemento abre com captura, seletor, dimensões, URL e viewport preenchidos. — verified by `test/e2e.test.ts`
2. [verified] Um bug relatado a partir de uma requisição com status 500 abre com os dados da requisição e da resposta preenchidos. — verified by `test/e2e.test.ts`
3. [verified] O texto proposto pelo agente aparece para revisão e preserva as evidências originais. — verified by `test/e2e.test.ts`
4. [verified] Um bug salvo continua disponível depois de reiniciar o aplicativo. — verified by `test/e2e.test.ts`
5. [verified] Com o mascaramento ativo, nenhum segredo da evidência aparece na exportação nem no pedido à IA; desativado, a evidência sai completa. — verified by `test/report.test.ts`
6. [verified] Um corpo grande não tira do pedido à IA a resposta nem os erros, e um conteúdo copiado não fecha o bloco de evidência — verified by `test/report.test.ts`
7. [verified] Um teste que falhou abre um relato com tela, passos, mensagem, navegador e ambiente preenchidos — verified by `test/e2e-examples.test.ts`
8. [verified] Descartar o relato não cria bug; só a confirmação salva — verified by `test/e2e-examples.test.ts`
9. [verified] As senhas usadas no teste não aparecem no relato, no Markdown nem no pedido à IA — verified by `test/test-bug.test.ts`
10. [verified] Um teste mostra os bugs já relatados a partir dele e abre cada um — verified by `test/e2e-examples.test.ts`
11. [verified] Os pixels cobertos saem opacos no arquivo salvo e na exportação em Markdown — verified by `test/e2e-marks.test.ts`
12. [verified] Depois de aplicar a cobertura, nenhum arquivo do aplicativo contém a imagem original — verified by `test/e2e-marks.test.ts`
13. [verified] Caixas e setas aparecem na imagem no lugar e na proporção em que foram desenhadas — verified by `test/marks.test.ts`
14. [verified] Um bug salvo por uma versão anterior aparece como aberto, e o status acompanha o Markdown e o perfil — verified by `test/bug-status.test.ts`
15. [verified] Um reteste que passa sugere validado e só grava depois da confirmação — verified by `test/e2e-bug-status.test.ts`
16. [verified] A lista de bugs filtra por status — verified by `test/e2e-bug-status.test.ts`
17. [verified] Bugs salvos por uma versão anterior aparecem como vistos, e a origem acompanha o perfil — verified by `test/bug-groups.test.ts`
18. [verified] O número de bugs novos aparece na barra lateral e diminui quando cada um é aberto — verified by `test/e2e-bugs.test.ts`
19. [verified] Os bugs de uma execução de agente ficam no mesmo grupo — verified by `test/e2e-bugs.test.ts`
20. [verified] Excluir os bugs selecionados apaga só eles e as imagens deles — verified by `test/e2e-bugs.test.ts`
21. [verified] Salvar alterações só fica ativo depois de uma mudança — verified by `test/e2e-bugs.test.ts`
22. [verified] O texto do bug é organizado pela IA escolhida na tela — verified by `test/e2e-bugs.test.ts`
23. [verified] O bug relatado pelo menu tem uma única imagem, com o tamanho do elemento, e as APIs que o clique acionou — verified by `test/e2e-element-menu.test.ts`
24. [verified] Sem o clique do usuário, a captura de APIs não aciona o elemento — verified by `test/e2e-element-menu.test.ts`
25. [verified] A verificação de acessibilidade de um elemento não traz problemas do resto da página — verified by `test/e2e-element-tools.test.ts`
26. [verified] A falha escolhida chega à página no clique seguinte do usuário, e as respostas reais voltam quando ele desliga — verified by `test/e2e-element-tools.test.ts`
27. [verified] O teste criado a partir de um elemento só é salvo depois da confirmação e passa na reexecução — verified by `test/e2e-element-tools.test.ts`
28. [verified] O contraste calculado confere com os valores de referência da WCAG — verified by `test/element-style.test.ts`
29. [verified] Um bug de tela relatado pelo agente traz a página e a imagem do elemento, e um de API traz a chamada — verified by `test/e2e-bugs.test.ts`
30. [verified] A lista mostra a miniatura do bug de tela e o método e status do bug de API, sem os parâmetros do endereço — verified by `test/e2e-bugs.test.ts`
31. [verified] Mudar o status de vários bugs de uma vez muda só os selecionados — verified by `test/bug-list.test.ts`
32. [verified] Fechar o detalhe devolve a largura à lista e o foco à linha — verified by `test/e2e-bugs.test.ts`
33. [verified] O relato da tela e o do elemento inspecionado abrem com captura, aplicativo, versão, tela, aparelho e localizador, e só a confirmação salva o bug — verified by `test/e2e-app-bug.test.ts`
34. [verified] A captura do bug tem a resolução do celular, e a do elemento tem o tamanho dele — verified by `test/e2e-app-bug.test.ts`
35. [verified] Com outro aplicativo na frente, o relato sai sem imagem e sem elementos, com o motivo — verified by `test/app-bug.test.ts`, `test/e2e-app-bug.test.ts`
36. [verified] Uma tela protegida contra captura gera o relato sem imagem, com o motivo — verified by `test/e2e-app-bug.test.ts`
37. [verified] O registro do fechamento traz só o aplicativo em teste e cabe no limite de tamanho — verified by `test/app-bug.test.ts`
38. [verified] Com o mascaramento ativo, nenhum segredo dos passos, do elemento ou do registro aparece na exportação, no pedido à IA nem no perfil — verified by `test/app-bug.test.ts`
39. [verified] Um teste de aplicativo que falhou abre o relato com a tela, os passos e o aparelho, sem a senha usada — verified by `test/e2e-app-bug.test.ts`
40. [verified] A área coberta na captura do celular sai opaca no arquivo salvo e na exportação — verified by `test/e2e-app-bug.test.ts`
41. [verified] O reteste abre o aplicativo sem limpar os dados e avisa quando a versão mudou — verified by `test/e2e-app-bug.test.ts`
42. [verified] Bugs de navegador continuam com o mesmo texto na exportação e no pedido à IA — verified by `test/app-bug.test.ts`
43. [verified] O modelo preenche severidade e título, e o relato incompleto é recusado sem perder o texto — verified by `test/e2e-bug-template.test.ts`
44. [verified] Criar com IA incompleto não salva, e o bug do agente e da IDE é salvo com a indicação do que falta — verified by `test/e2e-bug-template.test.ts`
45. [verified] Os campos informados são cobertos em JSON, formulário, XML, endereço, cabeçalho e texto livre, no pedido à IA, na exportação e na ponte da IDE — verified by `test/mask-fields.test.ts`
46. [verified] Cartão sem espaços e celular com DDD são cobertos, e um número de pedido com o mesmo tamanho continua legível — verified by `test/mask-fields.test.ts`
47. [verified] O texto de teste usa a mesma função do envio, e importar um perfil só acrescenta campos — verified by `test/mask-fields.test.ts`

## Maturity

**MVP (committed):**

- Relato de interface e de API, captura de tela, apoio do agente.

**Future (aspirational, not committed):**

- Anotações sobre a captura e gravação de vídeo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
