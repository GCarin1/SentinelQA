# Spec — testes

**Capability:** testes
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC3
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.13.0

## Purpose

Repositório de testes escritos em Gherkin. Cada passo guarda a ação estruturada que o originou, da qual sai o código Playwright.

## Requirements (EARS)

### Ubiquitous

- O sistema deve armazenar em Gherkin todos os testes criados pela IA.
- O sistema deve manter o código da automação oculto até que o usuário peça para vê-lo.
- O sistema deve mostrar as últimas 10 execuções de cada teste, com navegador e ambiente.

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

### Unwanted-behavior (must-not)

- O sistema não deve alterar um teste salvo por correção da IA sem a aprovação do usuário.
- O sistema não deve expor a gravação ao site testado nem mostrar no Gherkin a senha digitada.
- O sistema não deve salvar um passo incompleto; deve dizer qual passo tem problema e manter a edição aberta.
- O sistema não deve executar um teste em outro endereço quando o ambiente escolhido não existe mais; deve avisar.
- O sistema não deve salvar uma tabela com coluna que nenhum passo usa.
- O sistema não deve executar um teste com dado sem valor, nem incluir senhas de ambientes ou de tabelas nas exportações, no relatório ou nas mensagens de falha.
- O sistema não deve manter o vídeo de um teste que passou, foi editado ou foi excluído.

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

## Maturity

**MVP (committed):**

- Testes de interface e de API, reexecução e correção aprovada.

**Future (aspirational, not committed):**


## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
