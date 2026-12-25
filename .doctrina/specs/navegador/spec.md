# Spec — navegador

**Capability:** navegador
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC1
**Last updated:** 2026-12-22
**Version:** 0.12.0

## Purpose

Navegador embutido onde o QA abre o sistema testado no viewport desejado, inspeciona elementos e observa requisições e console. É a fonte de dados da captura de bugs e o palco das ações do agente.

## Requirements (EARS)

### Ubiquitous

- O sistema deve exibir o site testado em um navegador embutido na janela do aplicativo.
- O sistema deve registrar as requisições de rede e as mensagens de console da página aberta.

### Event-driven

- Quando o usuário define um viewport, o sistema deve redimensionar a página para a largura e a altura informadas.
- Quando o usuário clica em um elemento no modo de inspeção, o sistema deve exibir o seletor e as dimensões do elemento.
- Quando o usuário pede para usar o login do navegador embutido, o sistema deve abrir o navegador externo com os cookies dele e o armazenamento local da página aberta.
- Quando o usuário recolhe ou redimensiona o painel de rede e console, o sistema deve ajustar o site ao espaço livre e lembrar a escolha.
- Quando o usuário filtra as requisições por tipo, endereço, método, status, domínio ou duração, o sistema deve exibir só as que atendem a todos os filtros e quantas são do total.
- Quando o usuário filtra o console por tipo ou texto, o sistema deve exibir só as mensagens que atendem ao filtro.
- Quando o usuário abre uma requisição, o sistema deve exibir os cabeçalhos enviados e recebidos, o corpo e a resposta, com o JSON formatado.
- Quando o usuário copia uma requisição como cURL ou exporta a lista em HAR, o sistema deve aplicar o mascaramento quando ele está ligado.
- Quando o usuário simula a resposta de uma API, o sistema deve entregar à página a resposta, a demora ou a falha escolhida e marcar a chamada como simulada.
- Quando o usuário verifica a acessibilidade da página, o sistema deve listar os problemas por gravidade e permitir abrir um bug a partir de um elemento.
- Quando uma chamada respondeu com sucesso e a página não leu o resto da resposta, o sistema deve exibi-la como interrompida, sem contá-la como falha.
- Quando o site do navegador embutido pede localização, câmera, microfone, notificações ou outro recurso conhecido, o sistema deve perguntar à pessoa e valer a resposta para aquele site até o aplicativo fechar.
- Quando o servidor pede um certificado, o sistema deve mostrar os disponíveis e enviar só o que a pessoa escolher.
- Quando o site abre uma janela própria de login, o sistema deve abri-la com a sessão do site e com o endereço no título.
- Quando a pessoa escolhe o perfil do SentinelQA no Chrome ou no Edge instalado, o sistema deve manter o login entre execuções em uma pasta própria, separada do perfil do dia a dia.
- Quando a pessoa apaga o perfil do SentinelQA, o sistema deve remover os logins guardados nele.
- Quando a pessoa escolhe o Edge ou o Chrome já aberto e o acesso está desligado nele, o sistema deve mostrar como ligá-lo, sem ligá-lo sozinho.
- Quando o navegador aberto autoriza a ligação, o agente, a execução e a gravação de testes devem usar abas novas, com a sessão que a pessoa já tem nele.
- Quando a pessoa desliga a ligação ou fecha o SentinelQA, o sistema deve fechar as abas que abriu e manter o navegador e as outras abas como estavam.
- Quando a página envia um evento ao Google Analytics 4, o sistema deve mostrar o nome, os parâmetros, os itens, o consentimento e o ID de medição, sem alterar o envio.
- Quando o usuário busca um evento que não foi enviado, o sistema deve permitir relatar a falta dele como bug.
- Quando a página não abre, o sistema deve mostrar o motivo em português no lugar do site, com a opção de tentar de novo.
- Quando o usuário muda pela tela o valor de um item, o sistema deve achar a API que o fornece, simular a resposta com o valor novo, recarregar a página e dizer se ele apareceu.
- Quando a origem do valor não é evidente, o sistema deve perguntar à IA qual campo o fornece, com os dados sensíveis cobertos quando o mascaramento está ligado, e conferir a resposta antes de simular.

### State-driven

- Enquanto nenhum site estiver aberto, o sistema deve exibir a tela inicial com um campo de endereço no lugar do site.
- Enquanto houver uma simulação ligada, o sistema deve exibi-la acima do site com a opção de voltar às respostas reais.
- Enquanto o perfil estiver aberto, o sistema deve recusar outro uso dele e dizer o que fazer.
- Enquanto o sistema está ligado ao navegador aberto, a interface deve mostrar isso com a opção de desligar.

### Unwanted-behavior (must-not)

- O sistema não deve levar o login a outro navegador sem o pedido do usuário, nem gravá-lo em arquivo ou enviá-lo à IA.
- O sistema não deve exibir um aviso atrás do site aberto.
- O sistema não deve criar um teste a partir de uma resposta simulada.
- O sistema não deve fazer perguntas do site enquanto um agente ou um teste conduz o navegador embutido.
- O sistema não deve incluir o perfil do SentinelQA na exportação nem usá-lo em um teste de sessão limpa.
- O sistema não deve ler, mudar nem fechar uma aba que não abriu.
- O sistema não deve contornar uma política da empresa que impede a ligação; deve explicar o motivo.
- O sistema não deve oferecer o navegador aberto a um teste que exige começar sem login.
- O sistema não deve simular uma API que atende a pedidos diferentes no mesmo endereço, nem enviar de novo um formulário para mostrar um valor.

## Acceptance criteria

1. [verified] Uma página aberta com viewport de 390 x 844 informa essa largura e altura em window.innerWidth e window.innerHeight. — verified by `test/e2e.test.ts`
2. [verified] Um clique em modo de inspeção mostra o seletor, a largura e a altura do elemento e não aciona o clique da página. — verified by `test/e2e.test.ts`
3. [verified] Uma requisição que responde 500 aparece na lista de rede com método, URL e status. — verified by `test/e2e.test.ts`
4. [verified] O mesmo teste falha no Chrome com sessão limpa e passa quando o login é levado — verified by `test/e2e-record.test.ts`
5. [verified] Sem site aberto, a camada do site fica oculta e a tela inicial abre o endereço informado — verified by `test/e2e-ui.test.ts`
6. [verified] Com o painel aberto, redimensionado ou recolhido, a posição do site coincide com a área reservada a ele — verified by `test/e2e-ui.test.ts`
7. [verified] O aviso no Navegador aparece abaixo do site, com o painel aberto ou recolhido — verified by `test/e2e-ui.test.ts`
8. [verified] Os filtros de requisições combinam e lembram a última escolha — verified by `test/e2e-api.test.ts`
9. [verified] O cURL e o HAR saem sem senhas, tokens e dados pessoais com o mascaramento ligado — verified by `test/e2e-api.test.ts`
10. [verified] Erro 500, lista vazia e volta às respostas reais aparecem na página — verified by `test/e2e-api.test.ts`
11. [verified] Uma chamada simulada para outro servidor chega à página — verified by `test/e2e-api.test.ts`
12. [verified] O console filtra por tipo e por texto sem diferenciar acentos — verified by `test/e2e-api.test.ts`
13. [verified] Um problema de acessibilidade vira bug com o elemento, a captura e o que corrigir — verified by `test/e2e-quality.test.ts`
14. [verified] Uma chamada com resposta 200 abandonada pela página não aparece como falha, e uma recusada continua aparecendo — verified by `test/e2e-replay.test.ts`
15. [verified] A permissão é pedida uma vez por site, com bloquear como escolha padrão — verified by `test/e2e-consent.test.ts`
16. [verified] O certificado escolhido vale para o mesmo servidor, e recusar não envia nenhum — verified by `test/e2e-consent.test.ts`
17. [verified] A janela de login devolve o resultado à página que a abriu e não alcança a ponte do aplicativo — verified by `test/e2e-consent.test.ts`
18. [verified] Com o agente conduzindo, o site recebe a recusa sem pergunta — verified by `test/e2e-consent.test.ts`
19. [verified] A pessoa entra uma vez e os testes e agentes seguintes começam dentro do sistema, mesmo com cookie sem validade — verified by `test/e2e-profile-login.test.ts`
20. [verified] Um teste de sessão limpa não usa o perfil, e apagá-lo tira o login — verified by `test/e2e-profile-login.test.ts`
21. [verified] O aplicativo fecha sem esperar a janela do perfil — verified by `test/e2e-profile-login.test.ts`
22. [verified] Sem a autorização da pessoa, nada é executado e a tela explica o que falta — verified by `test/e2e-open-browser.test.ts`
23. [verified] O teste roda em uma aba nova com a sessão existente, e as outras abas continuam iguais — verified by `test/open-browser.test.ts`
24. [verified] Desligar fecha só as abas do SentinelQA, e o navegador continua aberto — verified by `test/open-browser.test.ts`
25. [verified] A aba Tags mostra os eventos enviados por sendBeacon e fetch, agrupados ou por um servidor próprio, com o consentimento — verified by `test/e2e-tags.test.ts`
26. [verified] Um evento que falta vira relato com os eventos que saíram — verified by `test/e2e-tags.test.ts`
27. [verified] Uma página que não abre mostra o motivo e volta ao site quando ele responde — verified by `test/e2e-audit.test.ts`
28. [verified] Um valor de origem evidente muda sem IA, e uma segunda mudança se soma à primeira — verified by `test/e2e-change-value.test.ts`
29. [verified] A IA acha o campo que a tela mostra de outro jeito, sem receber dados pessoais — verified by `test/e2e-change-value.test.ts`
30. [verified] Um texto fixo, uma chamada compartilhada e uma senha são recusados com o motivo — verified by `test/e2e-change-value.test.ts`

## Maturity

**MVP (committed):**

- Navegação, viewport livre e predefinido, inspeção, rede e console.

**Future (aspirational, not committed):**

- Mais de uma aba ou sessão ao mesmo tempo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
