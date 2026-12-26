# SentinelQA

Aplicativo para Windows e Mac que reúne o dia a dia do analista de QA: navegar no sistema testado, relatar bugs com os dados técnicos já preenchidos e usar a IA que você já tem para escrever o relato e criar testes.

O projeto está em fase de teste. Hoje ele oferece:

- **Navegador embutido** com viewport ajustável, requisições e console com filtros, simulação de respostas da API e verificação de acessibilidade.
- **Relato de interface:** clique em um elemento e o bug nasce com seletor, dimensões, estilos e capturas de tela.
- **Relato de API:** escolha uma requisição e o bug nasce com método, URL, status, cabeçalhos, corpo e resposta.
- **A IA que você já tem:** assinatura Claude ou Cursor, agente da IDE, chave de API ou modelo local.
- **Mascaramento opcional** de senhas, tokens e dados pessoais ao enviar à IA e ao exportar. Em **Configurações > Privacidade**, acrescente outros campos, como matrícula, e experimente antes de salvar. Onze dígitos com DDD e 9 contam como celular, exceto depois de palavras como pedido e protocolo. Um telefone fixo sem o nome do campo, um número partido em duas linhas e as imagens não são cobertos.
- **Agentes de IA:** peça em português e veja o agente operar o navegador, criar testes, explorar o sistema e relatar bugs. Até seis ao mesmo tempo, cada um no próprio navegador, viewport e monitor, e você orienta cada um enquanto ele trabalha. Para cada agente, escolha a IA e a duração, acompanhe as rodadas e use **Concluir agora** quando já bastar.
- **Fundamentos de teste incluídos:** o agente já conhece as técnicas do ISTQB para teste funcional, exploratório, negativo, de front, de back, de integração e automação. Você descreve a tarefa, e ele escolhe os cenários pelo risco.
- **Automação sem repetição:** passos que se repetem viram fluxos, que os próximos testes reutilizam.
- **Navegador à escolha:** embutido, Chrome, Edge, Firefox ou WebKit (o motor do Safari).
- **Gravação de testes sem IA:** use o site no navegador embutido, e o caminho vira um teste.
- **Testes em Gherkin** que você reexecuta quando quiser, sem IA. O código Playwright aparece só se você pedir, e a IA só corrige um seletor quebrado com a sua aprovação.
- **Base de conhecimento** com as especificações do seu sistema, inclusive documentos do Word, PDFs e contratos OpenAPI e Swagger, somada às práticas de teste que já vêm no aplicativo.
- **Aplicativos Android (versão de teste):** instale o APK em um celular ou emulador, use o aplicativo pela tela espelhada e veja o identificador, a descrição e o XPath de cada elemento. Com o mapa ligado, cada tela em que você entra vai para uma pasta com a imagem e os localizadores. Veja também as chamadas de API que ele faz. [Ver como](#aplicativo-android).
- **Projeto em uma pasta, com versões:** os testes ficam em um projeto Playwright comum, e o aplicativo mostra o que mudou, a árvore de branches, os conflitos e a linhagem de cada teste, sem terminal.
- **Observabilidade:** aprovação dos testes, execuções por dia, bugs por severidade, os testes que mais falham, os instáveis e os mais lentos, os problemas de acessibilidade, e o que cada agente fez, com duração e custo.
- **Cobertura:** quais regras dos seus documentos têm teste, e o resultado de cada uma.
- **Comparação visual:** o teste avisa quando a tela muda em relação à imagem que você aprovou.
- **Marcar e cobrir a captura:** desenhe caixas e setas no print do bug e cubra dados sensíveis. A cobertura troca os pixels, e a imagem original não fica guardada.
- **Status e reteste:** cada bug fica aberto, corrigido ou validado. **Retestar** executa o teste ligado ao bug e sugere o status pelo resultado; você confirma. Sem teste ligado, **Abrir página** leva à tela em que o bug foi relatado.
- **Tags do Google Analytics:** veja cada evento que o site ou o aplicativo Android envia, com os valores, relate o que falta e confira em um teste. [Ver como](#conferir-as-tags-do-google-analytics).
- **Botão direito no site:** relate o bug com a imagem só daquele elemento, copie o seletor, confira a acessibilidade e as medidas dele, simule uma falha na API que ele aciona ou crie um teste a partir dele. [Ver como](#menu-do-elemento).
- **Lista de bugs:** cada linha mostra a miniatura da tela ou a API com defeito. O detalhe abre ao lado, sem sair da lista, e você muda status e severidade, exporta ou exclui vários de uma vez.
- **Vários bugs de uma vez:** ligue **Marcar vários** e clique nos elementos com defeito. Cada um vai para uma lista, que continua lá se você fechar o aplicativo. No fim, crie um bug por item ou um bug só com todos. Na página Bugs, **Juntar em um** reúne bugs que já existem e **Separar** desfaz.
- **Bug parecido:** ao salvar, o SentinelQA avisa quando já há um bug aberto da mesma chamada, do mesmo elemento ou com título muito próximo. Você salva assim mesmo, abre o outro ou junta o relato nele. A comparação é feita no seu computador, sem IA.
- **Bugs do agente com imagem:** um defeito de tela traz a página com o elemento contornado e a imagem só dele. Um defeito de API traz a chamada.
- **Exportação** de bugs para Jira, Businessmap, Obsidian e Markdown, e de testes em `.feature` e Playwright. Os testes também saem em Python, Ruby, Cypress e Robot Framework.
- **Perfil portátil:** um arquivo com preferências, testes, especificações e bugs, sem credenciais.
- **Ponte com a IDE:** o agente do Cursor, do VS Code ou do Claude Code usa o navegador, os testes e os bugs do SentinelQA, e responde aos pedidos dele com a IA que você já usa nela.

## Instalar

### No Windows

Pelo PowerShell. O comando baixa a versão, confere o SHA256 e instala, sem assistente e sem administrador:

```powershell
irm https://raw.githubusercontent.com/GCarin1/SentinelQA/main/scripts/install.ps1 | iex
```

Para receber a versão de teste, com o que está em desenvolvimento:

```powershell
$env:SENTINELQA_CHANNEL = 'beta'
irm https://raw.githubusercontent.com/GCarin1/SentinelQA/develop/scripts/install.ps1 | iex
```

Para compilar no seu computador a partir do código, em vez de baixar o instalador pronto (exige Git e Node.js 22.12 ou mais recente):

```powershell
$env:SENTINELQA_CHANNEL = 'beta'
$env:SENTINELQA_SOURCE = '1'
irm https://raw.githubusercontent.com/GCarin1/SentinelQA/develop/scripts/install.ps1 | iex
```

Ou baixe `SentinelQA-Setup-<versão>.exe` em [Releases](https://github.com/GCarin1/SentinelQA/releases). Ele ainda não tem assinatura digital, então o Windows pode exibir um aviso. O arquivo `SHA256SUMS.txt` permite conferir o download.

### No Mac

Para macOS 13 ou mais recente, em Apple Silicon (M1 em diante) e Intel. Por enquanto, só na versão de teste. Pelo Terminal, o comando baixa a versão, confere o SHA256, instala em Aplicativos e abre:

```bash
curl -fsSL https://raw.githubusercontent.com/GCarin1/SentinelQA/develop/scripts/install.sh | SENTINELQA_CHANNEL=beta bash
```

Ou baixe o arquivo `.dmg` do seu processador em [Releases](https://github.com/GCarin1/SentinelQA/releases), abra e arraste o SentinelQA para Aplicativos. Ele ainda não tem a certificação paga da Apple, então o macOS bloqueia a primeira abertura. Para liberar, vá em **Ajustes do Sistema > Privacidade e Segurança** e escolha **Abrir Mesmo Assim**. Pelo Terminal, esse aviso não aparece.

Diferenças no Mac:

- **Chaves:** as credenciais ficam protegidas pelas Chaves do macOS. Depois de cada atualização, ele pode pedir a senha do seu usuário para o SentinelQA voltar a lê-las.
- **Git:** se faltar, o botão abre a instalação da própria Apple.
- **Celular Android:** pelo cabo USB, sem instalar driver.

### Atualizar

Quando sai uma versão nova, uma faixa com o botão **Atualizar** aparece no alto da janela. Ele mostra o progresso enquanto baixa, e você continua trabalhando. No fim, vira **Reiniciar para aplicar**: a versão nova entra quando você clicar ou quando fechar o aplicativo. No Mac, isso exige o SentinelQA na pasta Aplicativos, e não aberto direto do `.dmg`. Em **Configurações > Sobre**, use **Procurar nova versão** para verificar na hora e escolha se quer receber também as versões de teste.

O botão **Novidades**, ao lado de **Atualizar**, mostra o que mudou antes de você baixar. As notas da versão instalada e das anteriores ficam em **Configurações > Novidades**.

As versões 0.1.0-beta.9 a 0.1.0-beta.13 têm uma falha e não encontram as mais novas. Se você usa uma delas, instale a seguinte uma vez pelo terminal ou pelo instalador; os seus dados continuam no lugar.

### O que ainda não foi conferido em uso real

A versão 0.1.0 foi testada no Linux, com o Chromium e serviços simulados. No Windows e no Mac com Intel, cada versão só é publicada depois de instalar e abrir. A do Mac com Apple Silicon é gerada no Intel: a assinatura, o processador e a versão são conferidos, mas ela não é aberta antes de sair. Ainda falta conferir com contas e equipamentos de verdade: o Edge, certificados do Windows, o login de uma empresa, os envios para Jira e Businessmap e os modelos locais. Se algo falhar nesses pontos, abra uma [issue](https://github.com/GCarin1/SentinelQA/issues).

## Aplicativo Android

Disponível na versão de teste. Precisa de um celular com Android 8 ou mais novo, de um emulador aberto no mesmo computador ou, no Windows, do emulador que o próprio SentinelQA baixa.

1. Abra **Aplicativo** e use **Baixar a ferramenta**. É a oficial do Google. Se você tem o Android Studio, o SentinelQA usa a dele.
2. No celular, ligue a **Depuração USB** nas Opções do desenvolvedor, conecte o cabo e autorize o computador. Na primeira vez, o SentinelQA instala dois aplicativos auxiliares; **Mais > Remover o auxiliar do celular** os desinstala.
3. Escolha um aplicativo instalado ou use **Instalar arquivo .apk**.

Clique na imagem para tocar, segure para um toque longo e use a roda para rolar. O teclado digita no campo em foco, e Ctrl+V cola. **Inspecionar elemento** para a imagem e mostra os dados do elemento que você escolher.

**Sem um celular?** No Windows, use **Baixar o emulador**, na mesma página. É o oficial do Google, com Android 13: o download tem 2,2 GB, continua de onde parou se cair, e o disco precisa de 15 GB livres. Depois, **Ligar o emulador** abre a tela dele no lugar da de um celular. Ele precisa da **Plataforma do Hipervisor do Windows**, que só um administrador liga; se faltar, o SentinelQA avisa antes do arquivo maior e mostra como ligar. O emulador fecha junto com o SentinelQA. Para desligar antes ou recuperar o espaço, use o menu **Mais**. Ele não tem a loja do Google, e um APK feito só para processador ARM pode não instalar.

**Mapear telas** acompanha a sua navegação, feita no SentinelQA ou no próprio celular. Em **Salvar em uma pasta**, escolha onde quer receber o mapa: cada tela nova entra lá sozinha.

| Arquivo | Conteúdo |
|---|---|
| `mapa.md` | Resumo de cada tela, com imagem, elementos e XPaths |
| `mapa.csv` | Os mesmos elementos em planilha |
| `mapa.json` | Os mesmos dados para outras ferramentas |
| `localizadores.py` | Uma classe por tela, com localizadores para o Appium em Python |
| `telas/` | A imagem de cada tela |

O texto digitado nos campos não entra na lista de elementos, mas pode aparecer nas imagens. Enquanto a página está aberta, o auxiliar aceita comandos também pela rede do celular, então use um Wi-Fi de confiança.

**Gravar teste** abre o aplicativo do começo e transforma em passos o que você fizer na imagem, sem IA. Use a imagem e o teclado do computador: o que for feito direto no celular não é gravado. **Verificar elemento** marca o que o teste deve conferir, e a senha digitada não aparece nos passos. Um toque em algo sem identificador nem texto é gravado pela posição, com um aviso, e pode falhar em outro aparelho.

O teste fica em **Testes**, com os outros, e roda no celular conectado, um por vez. Sem celular, o resumo informa quantos não rodaram. A opção **Limpar os dados do aplicativo**, em **Como executar**, apaga logins e tudo o que o aplicativo salvou no celular antes de cada gravação e de cada teste; ela começa desligada. A exportação é só em Gherkin, sem código Playwright.

Em **Agente**, a opção **Aplicativo** faz a IA usar o aplicativo no celular conectado e salvar um teste por cenário, que depois roda sem IA. Ela recebe o nome e o texto do que aparece na tela, sem imagem e sem o que foi digitado em campos de senha. O agente não abre outros aplicativos, e o que aparece neles não é enviado. Enquanto ele trabalha, a imagem não aceita toques. Quando só você pode fazer um login, ele para e espera. Cada defeito que ele achar vira um bug, com a imagem da tela e os passos até ali. A limpeza dos dados antes de cada cenário também começa desligada, e o celular atende um agente ou teste por vez.

Para **relatar um bug do aplicativo**, use **Mais > Relatar bug desta tela**, **Relatar bug** em um elemento inspecionado ou o mesmo botão em um teste que falhou. O relato leva a imagem na resolução do celular, o aplicativo, a versão, a tela e o aparelho, e nada é salvo sem a sua confirmação. Se o aplicativo fechar por um erro com a página aberta, ela avisa e oferece o relato com a última tela e o registro do Android. O bug do agente é salvo sem revisão: confira a imagem, onde uma notificação pode aparecer.

O SentinelQA só guarda a tela do aplicativo em teste. Com outro na frente, ou com uma tela protegida, o relato sai sem imagem e diz o motivo. A IA recebe só o texto. O registro do fechamento pode trazer dados digitados: o mascaramento cobre os formatos conhecidos, e vale conferir antes de enviar. No bug salvo, **Abrir aplicativo** o abre no celular sem limpar os dados e avisa quando a versão é outra.

### Verificar a acessibilidade do aplicativo

**Analisar > Verificar acessibilidade**, na página Aplicativo, procura problemas na tela aberta, com os mesmos níveis da verificação do navegador: o que se toca sem nome para o leitor de tela, campo sem rótulo, área de toque pequena, texto com pouco contraste, imagem com nome de arquivo e nomes repetidos.

Em cada problema, **Mostrar na tela** destaca o elemento e **Relatar bug** abre o relato com a imagem e o que corrigir. Páginas web dentro do aplicativo ficam de fora, e o contraste não é medido em telas protegidas contra cópia. A verificação encontra só parte dos problemas: percorra o aplicativo com o TalkBack também.

### Ver as chamadas de API do aplicativo

**Analisar > Ver APIs**, na página Aplicativo, mostra as chamadas que ele faz: método, endereço, status, duração, cabeçalhos, corpo e resposta, com os mesmos filtros do navegador. Use em um aplicativo e em um ambiente de teste.

1. **Começar a ler** desvia a rede do celular para o SentinelQA e lista os endereços procurados. Nada é lido ainda.
2. Em **Endereços**, marque os do sistema que você testa. O restante passa fechado, sem ser lido.
3. Use o aplicativo. Em **Chamadas**, relate um bug com as que você escolher, copie o cURL ou exporte em HAR.

- **No emulador do SentinelQA**, o certificado que permite a leitura entra sozinho e sai ao terminar. **Em um celular**, o aplicativo precisa aceitá-lo: **Salvar os arquivos** gera o que o time de desenvolvimento inclui na versão de teste.
- Um aplicativo que só aceita o certificado do próprio servidor (pinning) recusa a leitura. A lista avisa, e o SentinelQA não tenta contornar.
- **Terminar**, desligar o cabo ou fechar o SentinelQA devolve a rede do celular. Se ele estava fora do alcance, volta na próxima conexão. Até lá, fica sem internet.
- As chamadas ficam na memória até você salvar um bug, e senhas e tokens conhecidos saem mascarados. Confira antes de enviar.
- Uma API que roda no seu computador só é alcançada depois que você marca o endereço dela.
- O celular alcança a rede do seu computador enquanto a leitura está ligada. Termine quando não precisar mais.

Páginas web dentro do aplicativo, HTTP/3, gRPC e o conteúdo de WebSocket ainda não aparecem.

Ainda não há vídeo da falha para aplicativos, e o agente das IDEs só usa navegadores. Só foi conferido em emuladores com Android 9 e 13, e falta conferir em celulares reais.

## Conferir as tags do Google Analytics

O SentinelQA lê os eventos do Google Analytics 4 no momento em que eles saem, sem acesso à sua conta e sem mudar nada no envio.

- **No site:** a aba **Tags**, ao lado de Rede, mostra cada evento com os parâmetros, os itens, o consentimento e o ID de medição. O envio agrupado e o servidor de tags próprio também aparecem.
- **No aplicativo Android:** **Analisar > Ver tags do Analytics**, na página Aplicativo, reabre o aplicativo e lê os eventos que o Firebase anota no celular. Não pede certificado nem mudança no APK.

Abra um evento, marque o que importa e use **Criar teste** ou, durante uma gravação no site, **Conferir na gravação**. O que muda a cada visita já vem desmarcado, e um `*` no valor aceita qualquer um. No teste, o passo **Conferir um evento do Google Analytics** espera até 15 segundos, porque o envio pode demorar, e diz o parâmetro que veio diferente. Ele funciona na web, no aplicativo e no código Playwright exportado.

Para um evento que não saiu, busque o nome dele e use **Relatar a falta**.

Os eventos ficam na memória até você limpar, criar um teste ou salvar um bug. Se nada aparecer, o site pode estar esperando o aceite dos cookies, ou o aplicativo pode não usar o Firebase.

## Conectar a IA

Escolha a conexão e o modelo em **Configurações > Inteligência artificial**. Em cada pedido, a lista **IA** mostra todas as conexões, e as que faltam configurar aparecem com o motivo.

Em **Configurações > Modelos e gastos**, você pode escolher uma IA para cada tarefa: relatar bug, corrigir teste, criar teste, explorar e só executar. A troca feita na hora de usar vale só para aquele pedido. Se a IA da tarefa não estiver pronta, o SentinelQA diz o motivo e não usa outra no lugar. Essas escolhas ficam neste computador e não vão no perfil.

### Assinatura

O SentinelQA usa o programa oficial que você já tem no computador e não lê o seu login.

| IA | O que precisa estar instalado | Entrar na conta (uma vez) |
|---|---|---|
| Claude | [Claude Code](https://code.claude.com/docs) | `claude auth login` |
| Cursor | [CLI do Cursor](https://cursor.com/cli) | `cursor-agent login` |

### Agente da IDE, sem chave e sem terminal

1. Em **Configurações > Inteligência artificial**, clique em **Conectar** no Cursor, no VS Code ou no Claude Code. Os outros servidores MCP que você já usa continuam lá.
2. Reinicie a IDE e deixe o SentinelQA aberto.
3. Na lista **IA** de um bug, de um agente ou de um teste, escolha a IDE. O chat dela abre com o texto pronto, e você confirma lá. O agente da IDE fica à escuta e responde aos pedidos seguintes sem nova confirmação, até passar 5 minutos sem pedido. **Interromper** um agente ou **Cancelar** um pedido no SentinelQA também encerra essa escuta. Se a IDE ainda estiver escrevendo uma resposta, ela para ao terminar; para parar antes, use o botão do próprio chat.

O modelo é o que você escolheu no chat da IDE, e cada resposta conta no uso da sua conta nela. Para fixar outro, abra **Trocar o modelo**, logo abaixo do seletor **IA**, e escolha **Modelo**, **Esforço** e, no Cursor, **Contexto**. O SentinelQA cria na IDE um agente chamado `sentinelqa` com essa escolha. O plano da sua conta decide quais modelos estão liberados. As IDEs não informam o consumo: a Observabilidade mostra uma estimativa em tokens pelo texto trocado com o aplicativo e, se você informar os preços, em dólares. O valor real é maior. Uma faixa no alto do SentinelQA mostra o pedido em espera, abre a IDE de novo ou cancela. Ligue **Usar só a IDE** para tirar as outras conexões das listas e não abrir nenhum programa de terminal.

O agente da IDE também pode usar o navegador, os testes e os bugs por conta própria. Ele aparece na aba **Agente**, onde você acompanha, orienta ou interrompe. Para outro programa que aceite MCP, copie a configuração pronta na mesma tela.

Se você conectou uma IDE em uma versão anterior, clique em **Conectar** de novo.

### Chave de API

Anthropic, OpenAI ou qualquer servidor compatível com a API da OpenAI. O provedor cobra por uso. A chave fica criptografada pelo sistema, no seu usuário.

### Modelo local

[Ollama](https://ollama.com) ou [LM Studio](https://lmstudio.ai) com o servidor local ligado. Modelos pequenos organizam bem o texto de um bug, mas podem se perder ao operar o navegador.

## Montar um teste sem código

Em **Testes > Criar teste > Montar passos**:

1. Dê um nome ao cenário e comece pelo endereço da página.
2. Clique em um elemento da lista à direita. Ele vira um passo, já com a ação que se costuma fazer nele. Em **Conferência**, diga o que deve aparecer no fim.
3. **Salvar e executar**.

- Cada passo abre com um clique: tela, elemento, o que fazer e valor. Arraste para mudar a ordem, ou use Alt com as setas. O que você acrescenta entra depois do passo aberto.
- **Gravar daqui** leva ao navegador e transforma em passos o que você fizer no site, no ponto escolhido do teste.
- **Pegar elemento novo no site** guarda o elemento em que você clicar e já o usa no teste.
- O código Playwright só aparece em **Ver código**.

### Depurar um teste

**Depurar**, no teste ou no construtor, abre a página ao lado dos passos e espera por você.

- **Avançar**, ou F10, roda um passo. **Ir até o fim** segue sozinho e para na primeira falha, e **Pausar** interrompe.
- Com a página parada, corrija, arraste, acrescente ou tire passos. O próximo avanço usa o que está na tela, e um passo novo entra no ponto em que você parou.
- **Pegar elemento** cria o passo a partir de um clique na página ao lado.
- Quando um passo falha, o motivo aparece nele. Corrija e escolha **Tentar de novo**, ou **Pular**. No menu do passo você roda só ele, avança até ele ou continua a partir dele.
- **Salvar teste** guarda as mudanças sem encerrar. O último resultado só vem da execução normal.

A depuração usa o navegador embutido, ou o celular conectado em um teste de aplicativo. Sair da tela a encerra, mesmo que ele ainda esteja abrindo.

Fechar ou atualizar o SentinelQA com um teste, um bug ou uma especificação por salvar pede confirmação antes.

**Telas** guarda os elementos do sistema com nome. Quando um botão muda no site, corrija em **Testes > Telas** e todos os testes que o usam acompanham. **Conferir no site** mostra quais elementos estão estáveis, frágeis ou não são mais achados. Para aproveitar os testes que você já tem, use **Organizar em telas**: o aplicativo propõe, você escolhe, e o que cada teste faz não muda.

## Guardar os testes em um projeto

Um projeto é uma pasta no computador com os testes, os fluxos, as telas, as suítes e os dados de um sistema. Ela também é um projeto Playwright comum: quem programa abre e executa sem o SentinelQA, com `npm install` e `npx playwright test`.

1. No alto da barra lateral, escolha **Criar projeto** e dê um nome.
2. Diga se quer levar os testes que já estão no computador. É uma cópia: os originais continuam onde estão e voltam quando você fecha o projeto.
3. **Criar projeto**. Dali em diante, o que você cria ou muda é gravado na pasta.

- **Senhas não vão para a pasta.** O arquivo guarda só o nome do dado, como `<SENHA_LOJA>`. Quem abre o projeto em outro computador informa o valor em **Testes > Dados**. Bugs, resultados, telas de falha e vídeos também ficam fora.
- **Outros ambientes:** escolha com a variável `QA_AMBIENTE`, como `QA_AMBIENTE=Homologação`. No Playwright, cada senha é uma variável de ambiente ou uma linha do arquivo `.env`, que o Git ignora.
- **Mudou na pasta, muda no aplicativo.** Se um teste for alterado por fora enquanto você o edita, o aplicativo mostra as duas versões e você escolhe.
- **Código alterado à mão:** o aplicativo não grava por cima. **Manter o código** deixa o arquivo com quem programa, e o SentinelQA segue executando os passos de antes. **Gerar de novo** volta ao que está nos passos e guarda uma cópia do arquivo no computador.
- **Arquivo com problema:** os outros testes continuam funcionando, e o aviso mostra qual arquivo corrigir.

## Guardar versões do projeto

Com um projeto aberto, **Versões**, logo abaixo do nome dele, mostra em que branch você está e o que falta salvar, enviar ou receber. O aplicativo usa o Git instalado no computador. Se ele faltar, a tela oferece a instalação.

1. **Começar a guardar versões** vale uma vez por projeto. Nada sai do computador.
2. Em **Mudanças**, veja cada teste, tela ou fluxo que mudou, com o antes e o depois dos passos. Marque o que entra, diga o que mudou e escolha **Salvar versão**.
3. **Ligar a um repositório** publica o projeto. Crie um repositório vazio no GitHub, sem README, cole o endereço e confira a lista do que será enviado.
4. **Enviar** recebe antes o que os colegas mandaram e envia o seu em seguida.

- **Login:** quem cuida dele é o Git. O SentinelQA não pede nem guarda senha ou token do GitHub.
- **Branches:** a árvore mostra de qual branch cada uma nasceu, quanto está à frente ou atrás e onde você está. Quando a origem não foi registrada, ela aparece como provável, e **Corrigir** resolve.
- **Trocar de branch** troca os testes, as telas e os fluxos. Se houver mudanças por salvar, você salva uma versão, leva as mudanças junto ou cancela. A troca espera testes, gravações e agentes terminarem.
- **O mesmo teste mudou dos dois lados:** compare e fique com a sua versão, com a que chegou ou com as duas. Até **Concluir**, nada muda no projeto, e dá para desistir.
- **Descartar** guarda uma cópia por 30 dias em **Descartadas**.
- **Senha ou token em um arquivo:** a versão não é salva, e o aviso diz qual arquivo corrigir. O reconhecimento é por padrões conhecidos: revise antes de publicar em um repositório aberto.
- **Pedir revisão** abre no navegador a comparação para o pull request.
- **Linhagem**, no detalhe do teste, mostra de onde ele foi copiado, as regras que cobre, os bugs ligados e todas as versões. Restaurar uma antiga cria uma mudança nova, sem apagar o histórico.

## Gravar um teste

1. Abra o sistema na aba **Navegador** e clique em **Gravar teste**.
2. Use o site. Cliques, textos, opções e teclas aparecem ao lado como passos. **Desfazer** tira o último.
3. Clique em **Verificar elemento** e depois no resultado que o teste deve conferir.
4. Dê um nome e salve. O teste roda em qualquer dos navegadores.

Componentes web (shadow DOM aberto) são gravados e executados como o resto da página, e o código exportado para o Playwright acha os mesmos elementos. Envio de arquivo, conteúdo de `iframe` e o que é preenchido em um componente fechado (shadow DOM fechado) não são gravados, e o aplicativo avisa quando isso acontece. Um clique em um componente fechado é gravado no centro dele. Menus que só aparecem ao passar o mouse podem falhar na execução. A senha digitada fica guardada no computador, sem criptografia, e não aparece no Gherkin nem vai nas exportações.

## Testar APIs e a página

No painel abaixo do site, na aba **Navegador**:

- **Rede** começa mostrando só as chamadas de API. Filtre por endereço, método, status, domínio ou duração; o filtro volta na próxima vez que você abrir o aplicativo. Clique em uma chamada para ver cabeçalhos, corpo e resposta em JSON formatado.
- **Criar teste** transforma a chamada em um teste de API, com os cabeçalhos dela. Em **Editar passos**, confira campos da resposta, como `pedido.itens[0].nome`. Credenciais da chamada ficam no computador e não aparecem no Gherkin nem nas exportações.
- **Copiar cURL** e **Exportar requisições** (arquivo HAR, que o navegador e o Postman abrem) seguem a opção de mascaramento: ligada, senhas, tokens e dados pessoais saem trocados por um marcador; desligada, saem como estão.
- **Simular** troca a resposta que a página recebe: erro 500, vazia, demora de 5 segundos ou sem conexão. Uma faixa acima do site mostra o que está simulado, e **Voltar às respostas reais** encerra. O mesmo existe como passo de teste, e o agente usa nos cenários negativos. A simulação vale para chamadas da página, não para o passo de requisição à API.
- **Condição da rede:** na barra do painel de baixo, escolha **Internet lenta**, **3G** ou **Sem conexão** para usar o site nessa condição. Ela vale até você voltar ao normal ou fechar o aplicativo, não muda os testes nem os agentes, e vai na evidência do bug.
- **Console** tem busca e filtro por tipo de mensagem.
- **Acessibilidade** confere a página com o [axe-core](https://github.com/dequelabs/axe-core) e explica cada problema, que pode virar bug. A verificação automática encontra só parte dos problemas: navegação por teclado e leitor de tela ainda pedem teste manual.

## Menu do elemento

Na aba **Navegador**, clique com o botão direito em um elemento do site:

- **Capturar APIs que ele aciona:** você clica nele, e o aplicativo lista as chamadas iniciadas até 3 segundos depois. Uma chamada periódica da página pode aparecer junto, e você a tira da lista.
- **Simular falha na API que ele aciona:** depois do clique, escolha a chamada e a falha (erro 500, vazia, demora ou sem conexão). Ela vale no próximo clique e aparece na faixa **Voltar às respostas reais**. Atinge também os endereços que continuam o escolhido, como `/api/pedidos/1` para `/api/pedidos`.
- **Verificar acessibilidade:** mostra só os problemas do elemento e do que está dentro dele.
- **Ver medidas e estilos:** tamanho, espaçamentos, fonte, cores e o contraste do texto, para copiar ou relatar como bug. Quando a cor atrás do texto não é conhecida, como em uma imagem, um degradê ou um filtro, o painel diz isso em vez de dar um número.
- **Criar teste a partir dele:** abre o teste com a página, a ação e a verificação do elemento. Você completa e salva.

O menu não abre em sites que têm um menu próprio no botão direito nem durante um teste ou uma gravação. A captura de APIs e a criação de teste não alcançam elementos dentro de um quadro (iframe).

## Organizar bugs e testes

As páginas **Bugs** e **Testes** têm a mesma estrutura: filtros com a quantidade de cada um, a lista e o detalhe ao lado.

- Marque as caixas para agir em vários itens. Com **Shift**, marca do último até o atual; **Ctrl+A** marca todos os listados.
- **Esc** fecha o detalhe, e **Alt** com as setas passa para o item anterior ou o próximo.
- **Ctrl+Enter** executa os testes marcados ou, sem nenhum marcado, o teste aberto.
- Um bug novo deixa de ser novo quando você o abre. O número na barra lateral é o que falta ver.
- No fim de um agente, **Ver os bugs** abre a lista só com os daquela execução.
- Em cada pasta de testes, os que falharam vêm primeiro.

## Testar a acessibilidade

No construtor de testes, acrescente **Conferir a acessibilidade da página**. O teste confere a página ou um elemento dela, no estado em que os passos anteriores a deixaram. Por exemplo, um menu aberto.

- **O que derruba o teste:** escolha o nível da WCAG, A ou AA, e a gravidade a partir da qual ele falha. O que fica abaixo aparece no resultado sem derrubar.
- **No resultado,** cada problema mostra a regra, os elementos e como corrigir. **Relatar bug** já leva tudo isso.
- **Aceitar um problema conhecido** pede o motivo e quem aceita, e pode ter validade. Ele continua no resultado, e o teste volta a falhar se o problema surgir em outro elemento ou se a validade passar.
- **No projeto Playwright,** a mesma conferência fica em `core/acessibilidade.ts` e usa o pacote `@axe-core/playwright`.

Um resultado sem problemas não prova que a página é acessível: navegação por teclado e leitor de tela ainda pedem teste manual. O conteúdo de quadros de outro site também fica de fora.

## Analisar a segurança

Na aba **Navegador**, abra **Segurança** ao lado de Acessibilidade e analise a página aberta. A análise só lê o que a página já carregou: não envia pedidos ao site, não preenche campos e não ataca nada.

- **O que confere:** HTTPS, cabeçalhos de proteção, cookies de sessão, token ou dado pessoal no endereço e no armazenamento do navegador, detalhes internos em mensagens de erro e bibliotecas JavaScript com falha publicada.
- **Em cada problema** aparecem o risco, a evidência sem os valores, como corrigir e a referência. Dali ele vira bug ou teste. Você confere o bug antes de salvar.
- **Em um teste,** acrescente **Conferir a segurança da página** e escolha a partir de qual gravidade ele falha. Um problema conhecido pode ser aceito com motivo e validade, como na acessibilidade.
- **Bibliotecas:** a base é a do projeto Retire.js, vai dentro do aplicativo e muda com as versões dele. A data dela aparece no resultado. Uma biblioteca empacotada sem sinal de versão pode não ser reconhecida.
- **No projeto Playwright,** a conferência fica em `core/seguranca.ts` e cobre HTTPS, cabeçalhos, cookies e endereço. As bibliotecas são conferidas só pelo aplicativo.

Um resultado sem problemas não prova que o site é seguro, e a análise não substitui um teste de invasão.

## Editar, agendar e compartilhar

- **Editar passos** abre o teste no construtor, com tudo o que está em [Montar um teste sem código](#montar-um-teste-sem-código).
- **Ver a execução:** ao lado de **Executar**, escolha **Mostrar na tela**. O navegador embutido aparece na aba **Navegador** enquanto o teste roda, e os outros abrem a própria janela.
- **Pastas** separam os testes por assunto, como `Cadastro/Clientes`. Marque os testes para executar, mover, etiquetar, exportar ou excluir juntos. Executar uma pasta inclui as que estão dentro dela.
- **Sessão do navegador:** um teste que faz login começa sem login, para a tela de acesso aparecer, e o seu login no navegador embutido não muda. Dá para trocar em cada teste.
- **CPF e CNPJ** gravados em um teste aparecem pelo nome, como `<CNPJ_DE_TESTE>`, no Gherkin, no código e nas exportações, enquanto o mascaramento está ligado. O teste usa o valor real.
- **Etiquetas** agrupam testes de funcionalidades diferentes, como `fumaça` e `regressão`. Use **Mais > Etiquetas** e filtre a lista por etiqueta ou por resultado.
- **Escrita dos testes:** em **Configurações > Testes**, escolha as palavras-chave do Gherkin em português ou em inglês, as etiquetas de todo teste novo e uma regra para o nome do cenário, que a IA segue. Com um projeto aberto, essas escolhas e as metas valem para o projeto e vão para a pasta dele.
- **Suítes** juntam testes com um objetivo, como fumaça, regressão ou reteste, a partir das etiquetas deles. Execute uma suíte de uma vez ou agende. Um teste novo com a etiqueta já entra nela.
- **Agendamento** executa todos os testes, ou os de uma suíte, funcionalidade ou etiqueta, nos dias e no horário escolhidos, e avisa o resultado. O SentinelQA precisa estar aberto: em **Configurações > Abertura e avisos**, marque **Iniciar com o computador** para ele abrir minimizado. Se o computador estiver suspenso na hora, a execução começa quando ele voltar. O agendamento não vai no perfil exportado.
- **Relatório** salva um arquivo HTML com o resultado mais recente de cada teste da funcionalidade escolhida e o motivo das falhas. Senhas nunca entram, e os dados pessoais seguem a opção de mascaramento.

## Ambientes, falhas e histórico

- **Ambientes:** em **Testes > Dados**, cadastre os endereços do mesmo sistema, como homologação e produção, incluindo o que você usa ao gravar. Na página **Testes**, abra **Como executar** e escolha o ambiente. O teste salvo não muda, e o agendamento e a IDE usam o ambiente escolhido. Em cada ambiente, guarde o que muda de um para o outro, como usuário e senha, e use nos passos como `<usuário>` e `<senha>`. Escolha também uma **cor** para cada um: a faixa com ela e o nome do ambiente aparece no Navegador e em Testes, para você saber onde está antes de clicar ou executar.
- **Exemplos:** em **Editar passos**, uma tabela transforma o teste em Esquema do Cenário. Cada linha é uma execução em um navegador novo, e os passos usam o nome da coluna, como `<perfil>`. Células copiadas do Excel podem ser coladas na tabela, inclusive com o cabeçalho. O agente cria a tabela quando você pede o mesmo caminho com dados diferentes, como "valide todos os perfis": ele percorre a primeira linha, e as outras são conferidas quando você executa o teste.
- **Tela da falha:** um teste que falha guarda a tela daquele momento, e o relatório leva essa imagem. O mascaramento não altera imagens: confira antes de compartilhar.
- **Vídeo da falha:** em **Testes**, abra **Como executar** e marque **Guardar o vídeo das falhas**. Vale para navegadores externos, e na primeira vez o aplicativo baixa o gravador (cerca de 2 MB). O vídeo da última falha de cada teste fica no computador, some quando o teste passa ou muda, e não vai no relatório, no perfil nem no bug: use **Salvar vídeo** para anexar onde quiser. Ele mostra tudo o que apareceu na tela, sem mascaramento.
- **Tela aprovada:** em **Editar passos**, acrescente **Comparar a tela com a aprovada**. Na primeira execução, confira a imagem e clique em **Aprovar a tela atual**. Depois, o teste falha se a tela mudar além do aceito e mostra as duas imagens com a diferença marcada. Informe os elementos que sempre mudam, como datas, para ficarem de fora. Cada navegador e viewport tem a própria imagem, e elas não vão no perfil.
- **Cobertura:** a página **Cobertura** lista as regras tiradas dos documentos em **Conhecimento** e os testes que conferem cada uma. O agente liga os testes que cria, e você liga os outros. Se a regra mudar no documento, ela volta a aparecer sem teste.
- **Falha que é bug:** um teste que falhou oferece **Relatar bug**. O relato abre com a tela, os passos até a falha, a mensagem, o navegador e o ambiente, sem as senhas do teste. Nada vira bug sozinho: você revisa e decide se salva.
- **Espera:** em **Configurações > Testes**, escolha quanto um teste espera em cada passo e para abrir uma página. Um ambiente mais lento pode ter as próprias esperas, em **Testes > Dados**.
- **Repetição:** no mesmo lugar, escolha repetir até 3 vezes um teste que falhou. Se ele passar, conta como aprovado, aparece como **Passou na 2ª** e entra em **Instável**, e a primeira falha fica guardada para você ver ou relatar.
- **Rede dos testes:** em **Como executar**, rode os testes com internet lenta, 3G ou sem conexão, no Embutido, no Chrome e no Edge. Firefox e WebKit só têm a opção sem conexão, que ainda falta conferir neles, e no seu navegador aberto a rede não muda.
- **Histórico:** cada teste mostra as últimas 10 execuções. O que passa e falha de forma alternada, no mesmo navegador e ambiente, aparece como **instável**.
- **Metas:** em **Configurações > Testes**, escolha a aprovação mínima e o máximo de testes instáveis. A Observabilidade compara o período com elas; uma meta não atingida não impede nada.

- **Dia a dia:** busque por texto, duplique um teste para criar uma variação e use **Repetir as falhas** para executar só o que falhou. O botão **Executar** do alto e **Relatório** valem para os testes que estão na lista. Em navegador externo, **Testes ao mesmo tempo** define quantos rodam juntos, de 1 a 6; se o computador ficar lento, diminua. **Interromper todos** encerra o grupo.

- **Espaço em disco:** **Configurações > Armazenamento** mostra quanto cada coisa ocupa e limpa os vídeos, as telas das falhas e o histórico, na hora ou sozinho depois do prazo que você escolher. Testes, bugs, telas aprovadas e o gasto do mês com IA nunca são apagados. Ali também aparecem as senhas que nenhum projeto usa mais.

As senhas dos ambientes e das tabelas ficam no computador sem criptografia e não vão nas exportações. Com um projeto aberto, elas ficam no cofre do sistema. Use só contas de teste.

## Usar os agentes

Não é preciso saber automação. Abra o sistema na aba **Navegador**, vá em **Agente** e escreva algo como "faça um teste exploratório no cadastro de clientes".

- **Contexto e documentos:** explique o que ajuda a testar e marque os documentos de referência (Word, PDF, Markdown, texto ou OpenAPI). É opcional.
- **Cenários:** o agente mostra um plano e salva um teste para cada cenário. Em **Explorar**, ele inclui ao menos um negativo, como deixar um campo obrigatório vazio e conferir a recusa. Nos navegadores externos, cada cenário começa em sessão limpa. O login que o agente fez uma vez é repetido pelo aplicativo no começo dos próximos, e ele segue direto para o que você pediu.
- **Vários agentes:** cite as telas ou a quantidade no pedido, como "nas visões notebook e celular" ou "abra dois agentes", e o agente abre os outros, cada um com a sua parte e a sua cobrança. Você também pode iniciar outro em **Novo agente**. São até dez ao mesmo tempo, conforme a memória do computador.
- **Acompanhar:** com mais de um agente, todos aparecem lado a lado. Clique em um para ver só ele, e em **Todos lado a lado** para voltar. O trabalho acontece dentro do SentinelQA. Para ver também a janela do navegador, marque **Abrir também a janela do navegador**, que é necessário quando só você pode fazer o login.
- **Quando ele não avança:** uma ação que falhou duas vezes na mesma tela não é repetida. Se nada novo acontece por várias rodadas, o agente para e diz o que atrapalhou, em vez de gastar até o limite.
- **Reaproveitamento:** antes de navegar, o agente lê os passos dos testes salvos ligados ao pedido. Se um deles já faz o que você pediu, ele aponta esse teste e não refaz. Se um deles cobre só o começo, como o login, ele repete esses passos com a senha guardada e segue dali. Para quem está entrando com o mesmo usuário ou documento de um teste salvo, não é preciso informar a senha de novo. A IA nunca recebe a senha, só a informação de que ela existe.
- **Dados do ambiente:** o agente preenche e cria registros no sistema em teste com o que já sabe, sem parar para pedir: o pedido, os dados cadastrados em **Testes > Dados**, os testes salvos e os aprendizados. Um dado secreto só entra em campo de senha, e a IA vê apenas o nome dele. O agente não apaga o que não criou, a menos que você peça.
- **Aprendizados:** o que o agente comprova na tela e poupa trabalho depois vira uma anotação em **Conhecimento > Aprendido**. Cada uma é um arquivo Markdown na pasta `aprendizados`, que o botão **Abrir pasta** mostra. Corrija, apague ou acrescente por ali ou em qualquer editor. O que você escreve ou altera vale como seu, e o agente não modifica.
- **Limite de cada pedido:** o agente reenvia o contexto a cada rodada, então cada pedido tem um teto, de 15 mil tokens na nuvem e na IDE e de 10 mil em modelo local. Mude em **Configurações > Modelos e gastos**. Quando não cabe tudo, saem os trechos de especificações, fluxos, testes e aprendizados com menos a ver com o pedido, e o agente avisa o que ficou de fora. O que você escreveu no pedido e os elementos da tela nunca são cortados. Em **Observabilidade**, abra uma execução para ver o tamanho de cada parte e, quando a conexão informa, os tokens reais e quanto veio do cache. Na API da Anthropic, o começo do pedido, que se repete a cada rodada, é marcado para reaproveitamento.
- **Limite de gasto:** em **Configurações > Modelos e gastos**, defina quanto cada execução e o mês podem gastar, em dólares. Em 80%, o agente avisa. Em 100%, ele para antes do próximo pedido e você escolhe: aumentar o limite, continuar só aquela execução ou parar com o que já foi salvo. O mês recomeça no dia 1º. Em uma chave de API que não informa o custo, digite o preço do modelo para o gasto entrar na conta; sem ele, a tela avisa que o custo é desconhecido. O valor é uma estimativa, e na assinatura mostra quanto o uso custaria na API. Um modelo local não é cobrado, e o que a IDE faz por conta própria não é medido. Limites e preços ficam neste computador e não vão no perfil exportado.
- **Limites do agente:** em **Configurações > Limites do agente**, liste as palavras de botões e links que ele não pode acionar, como Excluir e Pagar, e os sites em que pode entrar. Ele não para: registra o que não acionou e procura outro caminho, e só você libera uma vez, pelo botão **Liberar uma vez** no registro. Vale também para o agente da IDE e para aplicativos, mas não substitui as permissões da conta usada, e os testes salvos que você executa não são limitados. As palavras não valem para caixas de seleção, textos desenhados em imagem e componentes fechados. Um site barrado pode receber uma visita, quando a página redireciona ou abre outra aba: o agente volta, e nada dele vai para a IA.
- **Dúvidas:** quando o documento diz uma coisa e a tela mostra outra, o agente registra os dois lados em **Conhecimento > Dúvidas**, em vez de decidir por você. A resposta vale para os próximos pedidos.
- **Fluxos:** entrar no sistema ou conferir uma mensagem vira um fluxo com parâmetros, em **Testes > Fluxos**. Os testes salvos que repetiam os mesmos passos passam a usá-lo. Corrigir um elemento do fluxo corrige todos esses testes, e **Separar em passos** devolve os passos a cada um. Na exportação, os fluxos ficam em `metodos.ts`, e as senhas nunca ficam neles.
- Um cenário igual a um teste já salvo não cria outro.

- O navegador embutido aproveita o login que você já fez nele e atende um agente por vez. Os demais abrem com sessão limpa, a menos que você marque **Usar o login do navegador embutido**. Nesse caso, entre no sistema pela aba **Navegador** e deixe a página dele aberta: vão os cookies e o armazenamento local dessa página. Sistemas que guardam o login só na aba (`sessionStorage`) ainda pedem que o agente entre.
- **Login que só você pode fazer:** quando o sistema pede a conta da empresa, um segundo fator ou um certificado, o agente para, avisa no aplicativo e no sistema e diz o que falta. Entre pelo navegador dele e escolha **Já entrei, continuar**. Enquanto espera, ele não lê a tela, e o login vale para os cenários seguintes sem ir para os testes salvos. Com a janela do navegador oculta, o agente explica o motivo e termina. Um agente conduzido pela IDE pergunta no chat dela.
- **Perfil do SentinelQA:** no Chrome e no Edge instalados, marque **Usar o perfil do SentinelQA** no agente ou em **Testes > Como executar** e escolha **Abrir para entrar**. Você entra uma vez, fecha a janela e o login fica guardado neste computador, separado do seu perfil do dia a dia e fora da exportação. O navegador segue as políticas e os certificados da máquina. O perfil atende um agente ou teste por vez, e um teste de sessão limpa não o usa. O sistema ainda pode encerrar a sessão pelas regras dele.
- **Permissões, certificado e janela de login no embutido:** o site pergunta antes de usar localização, câmera, microfone, notificações e outros recursos, você escolhe o certificado, e a janela de login abre com o endereço no título. As respostas valem até fechar o aplicativo. Sem você no comando, durante um teste ou um agente, nada é perguntado e o que não foi permitido é negado.
- Chrome e Edge precisam estar instalados. Firefox e WebKit podem ser baixados pelo próprio aplicativo, na aba Agente ou Testes.
- O pedido vai à IA como você escreveu, sem mascaramento. Use sempre credenciais de teste: a senha usada pelo agente fica guardada no computador, sem criptografia, para o teste poder ser reexecutado. Ela não vai para os arquivos exportados.

### Usar o navegador que você já tem aberto

Para testar com o login, os certificados e as regras do seu Edge ou Chrome do dia a dia, escolha **Edge aberto** ou **Chrome aberto** no agente ou em **Testes > Como executar**. Para gravar, comece em **Gravar teste** e abra **Gravar no meu navegador**.

1. No navegador, abra `edge://inspect/#remote-debugging` ou `chrome://inspect/#remote-debugging`. O SentinelQA copia o endereço.
2. Marque a opção que permite a depuração remota. Ela não aparece em versões antigas nem quando a empresa desativou o recurso, e o SentinelQA não contorna isso.
3. Clique em **Ligar** no SentinelQA e autorize na janela do navegador. Ele pergunta de novo a cada ligação.

O trabalho acontece em janelas novas. O SentinelQA não se conecta às outras abas, e ao desligar fecha só as que abriu.

- **Login real:** o que o agente ou o teste fizer é feito em seu nome.
- **Autorização ampla:** o navegador libera tudo de uma vez, inclusive os cookies salvos. Ficar só nas próprias janelas é uma regra do SentinelQA. Ele recebe do navegador a lista de abas abertas, para reconhecer as suas, e descarta o resto sem guardar. Desligue quando terminar.
- **Limites:** um teste por vez e sem vídeo. Um teste de sessão limpa abre em outra janela, sem o seu login. A IDE e os agendamentos só usam o navegador aberto se você já o ligou: nenhum deles pede a autorização. Em uma aba que o próprio site abre, as primeiras chamadas podem escapar da simulação de API.

Conferido com Chromium no Linux. Falta conferir no Edge, no Windows, no Mac e em uma máquina gerenciada pela empresa.

## Usar um modelo de relato

Em **Configurações > Bugs**, defina a severidade inicial, as seções obrigatórias e o começo do título, como `[{ambiente}]`. Um relato novo já abre preenchido e só é salvo com as seções escritas. Os do agente e da IDE são salvos mesmo incompletos e mostram o que falta.

## Exportar testes em outras linguagens

Em **Testes**, use **Exportar automação** para levar os testes listados, ou marque alguns e escolha **Exportar**. Em um teste aberto, a opção está em **Mais > Exportar**.

| Escolha | O que sai |
|---|---|
| TypeScript com Playwright | O Gherkin e o código de cada teste. Com um projeto aberto, a pasta dele já é o projeto completo |
| Python com Playwright | Projeto com pytest |
| Python com Selenium | Projeto com pytest |
| Ruby com Selenium | Projeto com RSpec |
| JavaScript com Cypress | Projeto com um arquivo por teste |
| Robot Framework | Projeto com palavras-chave em português e a SeleniumLibrary |

- Fora do TypeScript, sai uma pasta nova com os testes, os fluxos, os ambientes e um README que diz como instalar e rodar.
- As senhas não vão. Copie `.env.example` para `.env` e preencha.
- Os textos, os campos e os elementos são lidos como no SentinelQA, para o resultado ser o mesmo.
- Comparar a tela, acessibilidade, segurança e eventos do Google Analytics só existem no TypeScript. Simular uma resposta de API também existe no Python com Playwright e no Cypress. Um teste com um passo que a ferramenta não faz sai marcado para pular, com o motivo.
- Testes de aplicativo Android ficam de fora.
- É uma cópia: o que mudar nela não volta para o aplicativo.

## Exportar bugs

Configure cada destino uma vez em **Configurações** e envie pela página **Bugs**. O SentinelQA só cria o item: mudanças de status feitas lá não voltam.

| Destino | O que informar | O que vai |
|---|---|---|
| Jira Cloud | Site, e-mail e [token de API](https://id.atlassian.com/manage-profile/security/api-tokens), projeto e tipo de item | Item com o relato, `bug.md` e capturas em anexo |
| Businessmap | Site e chave de API, quadro, coluna e raia | Cartão com o relato e a prioridade. As capturas não vão: a API não recebe arquivos |
| Obsidian | Pasta do cofre | Nota na subpasta `SentinelQA`, com as capturas |
| Markdown | A pasta, a cada exportação | `bug.md` e capturas |

As credenciais ficam criptografadas pelo sistema e são apagadas se você mudar o site ou a conta.

## Mudar as cores

Em **Configurações > Aparência**, escolha um dos temas prontos (Grafite, Noite, Floresta, Ameixa, Café, Alto contraste, Claro, Névoa ou Papel) ou **Como o computador**, que acompanha o modo claro ou escuro do sistema.

**Criar tema** parte do tema em uso. Mude as cores pela lista ou escreva CSS: o resultado aparece na hora, e nada é guardado até **Salvar tema**. As cores são variáveis:

```css
:root {
  color-scheme: dark;
  --bg: #17181a;      /* Fundo */
  --text: #eceae6;    /* Texto */
  --accent: #93afca;  /* Destaque */
}
```

Qualquer outra regra de CSS também vale, mas os nomes das classes podem mudar entre versões. **Salvar em arquivo** e **Abrir arquivo CSS** servem para passar o tema a outra pessoa. O CSS não busca nada na internet, e o site testado não muda.

Se um CSS deixar a tela ilegível, Ctrl+Alt+0 volta ao tema Grafite sem apagar o que você escreveu.

## Escolher como o aplicativo abre e avisa

Em **Configurações > Abertura e avisos**, escolha a página inicial, que pode ser a última que você usou, e se o último projeto reabre. Os avisos do computador aparecem quando o SentinelQA não está à frente: fim de um grupo de testes, agente parado e gasto em 80% do limite. O clique leva ao assunto do aviso.

Para pedir ajuda, **Configurações > Sobre > Gerar diagnóstico** monta um arquivo de texto com a versão, o sistema e os últimos erros. Você lê o texto inteiro antes de salvar ou copiar, e ele não leva endereços, nomes, senhas nem o que foi enviado à IA.

## Ajustar o texto, as listas e os atalhos

Em **Configurações > Aparência**, escolha o tamanho do texto (Normal, Grande ou Maior) e se as listas ficam confortáveis ou compactas. O site testado e as capturas não mudam de tamanho. Em uma janela pequena, o texto cresce só até caber.

**F1** mostra os atalhos de teclado, também com o foco dentro do site testado. Para trocar uma tecla, vá em **Configurações > Atalhos de teclado**: o aplicativo avisa quando ela já tem outro uso, e cada uma pode voltar ao padrão.

## Levar o perfil para outro computador

Em **Configurações**, use **Exportar perfil** e, no outro computador, **Importar perfil**. O arquivo é um `.zip` comum: os testes também estão nele em Gherkin e Playwright, e os bugs em Markdown. Chaves, tokens, senhas de teste, endereços de servidores de IA e o histórico de execuções não acompanham. Com o mascaramento ligado, os bugs vão mascarados. Importar só acrescenta campos à sua lista de mascaramento, nunca tira.

## Desenvolver

```
npm install
npm run dev
npm run typecheck
npm test
npm run build && npm run test:e2e
```

O projeto segue o [Doctrina](https://github.com/GCarin1/Doctrina): a visão, as especificações e as decisões ficam em `.doctrina/`.

O trabalho vai da branch de trabalho para a `develop`, que publica a versão de teste, e depois para a `main`, que publica a estável. A versão e as notas saem dos commits no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/).
