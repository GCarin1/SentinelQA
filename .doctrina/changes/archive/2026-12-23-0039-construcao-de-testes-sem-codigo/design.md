# Projeto, versões, linhagem e segurança: desenho de interface

Protótipo (na pasta `prototipo/`, executado na raiz do repositório): `gen.cjs` gera os HTML com o CSS real do app (`base`, `componentes`, `telas`) mais `extra.css`; `shot.cjs` gera os PNG, procura texto cortado e roda axe (WCAG A/AA).

## Onde cada coisa mora

```
[Projeto]  bloco no alto da barra lateral, sempre visível
  Loja Aurora ▾     trocar, criar, abrir pasta, baixar do GitHub, abrir no editor
  Versões           branch atual + "4 a salvar, 2 a enviar, 1 a receber"
     Mudanças | Branches | Histórico        (o conflito ocupa a tela de Mudanças)
Testar      Navegador (Rede | Console | Acessibilidade | Segurança), Agente, Testes, Bugs
     Testes: Testes | Fluxos | Telas | Dados;  no teste: Teste | Linhagem
Acompanhar  Observabilidade, Cobertura      Preparar  Conhecimento, Configurações
```

- A barra ganha um bloco, não um grupo de páginas. "Versões" é destino e estado ao mesmo tempo, por isso a branch aparece em todas as páginas, inclusive no Navegador, sem nada sobre o site.
- O menu do projeto abre **dentro** da barra, empurrando os itens. Um popover de 204 px invadiria a camada nativa do site.
- Barra recolhida: ícone de branch com ponto quando há algo a salvar, enviar ou receber; `title` e `aria-label` dizem "Versões, branch cupom-desconto, 4 a salvar".
- "Métodos" passa a se chamar "Fluxos". Telas e Dados entram na mesma alternância. Ambientes continuam em Configurações, com atalho em Dados.

## Fluxo das tarefas

1. **Criar e ligar.** Criar projeto > nome, pasta, endereço > Criar projeto > Entrar no GitHub (navegador) > Abrir o GitHub preenchido > Colar > Ligar e enviar. "Deixar para depois" sai em qualquer ponto; o projeto já funciona.
2. **Construir um teste.** Testes > Criar teste (Montar passos | Gravar no navegador | Pedir ao agente) > clicar no elemento à direita, que vira passo com a ação usual > ajustar valor > Conferência > pasta e suítes no alto > Salvar teste.
3. **Saber onde estou e o que vai.** Ler o bloco Projeto > Versões > três paradas: a salvar > a enviar > GitHub > conferir antes e agora > Salvar versão > Enviar.
4. **Resolver conflito.** Receber ou Trazer > o app junta o que dá > para cada item, Ficar com a minha, a do outro ou as duas > Concluir. Desistir volta ao ponto anterior.
5. **História de um teste.** Testes > teste > Linhagem > Comparar.
6. **Segurança para bug.** Navegador > Segurança > Verificar esta página > achado > Relatar bug > revisar > Salvar bug.

## Regra de cada tela

Sem projeto, Testes funciona como hoje, só neste computador (ADR 0012).

- **1 Criar projeto.** O painel da direita traduz cada pasta. Nada vai para a internet nesta etapa. Os testes existentes são copiados, nunca apagados.
- **1b GitHub.** Uma etapa ativa por vez. O endereço é validado ao colar; o repositório precisa estar vazio, senão o app oferece "Baixar do GitHub".
- **2 Construir.** Ocupa a largura toda. O passo fechado é o próprio Gherkin; aberto, mostra Tela, Elemento, O que fazer e Valor. Um passo aberto por vez. O novo entra depois do passo aberto, e a barra Acrescentar diz qual. "Mais" guarda todos os passos de hoje: endereço, API, simular, tela aprovada, tecla, voltar, recarregar. Em janela estreita, Acessibilidade e Segurança vão para "Mais". Sem nenhuma conferência, avisar ao salvar, sem impedir.
- **2b Acessibilidade e segurança.** Limite de gravidade e lista de aceitos com motivo, quem aceitou e validade. Vencida a validade, o achado volta a reprovar.
- **3 Telas.** A situação vem da última conferência no site: Estável, Frágil, Não achado. Trocar o modo de achar vale para todos os testes que usam o elemento. Excluir elemento em uso é recusado e lista os testes.
- **4 Mudanças.** Uma lista, três seções na mesma ordem das paradas. A caixa escolhe o que entra na versão. "Salvar versão" é a ação principal enquanto houver mudança; depois, passa a ser o envio.
- **5 Branches.** Filhas embaixo da mãe, com linha no tempo. As mais recentes ficam mais perto da mãe, para as linhas não se cruzarem. Selecionar outra branch mostra "Trocar para esta branch" como ação principal do painel.
- **6 Linhagem do teste.** Veio de quê, a que está ligado, versões, outras branches. "Comparar" abre antes e depois e oferece "Voltar a esta versão", que cria uma mudança a salvar e não apaga a história.
- **7 Conflito.** Decisão por item, não por linha. A escolha vale ao marcar e pode mudar até concluir. "Ficar com as duas" existe para testes e fluxos; em telas, para elementos com nomes diferentes. Ao concluir: "Executar os 2 itens escolhidos".
- **8 Segurança.** Lista e detalhe dentro do painel; o relato abre no painel lateral atual, que encolhe o site. O limite do que a verificação prova fica sempre à vista. Valores de cookies e dados pessoais aparecem ocultos, também no bug. O achado de biblioteca mostra a data da base de falhas, que envelhece entre versões do app (ADR 0014).

## Git sem medo

- Um só botão de sincronizar, com texto conforme o caso: "Enviar 2", "Receber 1", "Receber 1 e enviar 2", "Tudo em dia". O app recebe antes de enviar; a pessoa não precisa saber a ordem.
- Mudanças a salvar não entram no envio nem o impedem. Se o que chega toca o mesmo arquivo, o app pede "Salvar versão e receber".
- Nunca há push forçado. Descartar pede confirmação e guarda cópia por 30 dias.
- Trocar de branch espera testes, gravação ou agente terminarem.
- Pedir revisão envia antes, se faltar algo, e abre o pull request no navegador.
- Antes de salvar versão, o app procura senha e chave nos arquivos escolhidos e recusa a versão, apontando o passo.
- Bruno vê o código do commit no Histórico e "Código" na comparação.

## Estados (tela 9)

| Estado | Mensagem | Ação |
|---|---|---|
| Sem projeto | Criar projeto, nenhum aberto | Começar do zero, Abrir uma pasta, Baixar do GitHub |
| Sem Git | Falta instalar o Git. Os testes continuam funcionando sem ele. | Instalar o Git, Já instalei |
| Sem internet | GitHub fora de alcance. Você pode continuar salvando. | Tentar de novo |
| Sem permissão | O GitHub não aceitou o envio. Suas 2 versões continuam salvas neste computador. | Trocar de conta, Copiar pedido de acesso |
| Nada a enviar | GitHub em dia | Tudo em dia (desativado), Pedir revisão |
| Andamento | Recebendo 1 e enviando 2 | Cancelar |
| Editado fora | Este fluxo foi editado no código | Ver código, Abrir no editor, Voltar aos passos |
| Sem GitHub ligado | Só neste computador | Ligar ao GitHub |
| Segurança, antes | Só lê o que a página já enviou, sem atacar o site. | Verificar esta página |
| Segurança, sem achado | Nenhum problema encontrado. Isso não prova que o site é seguro. | Verificar de novo |

**Muitos itens.** 204 testes: pastas recolhidas, com contagem e execução por pasta; lista com `content-visibility`. 30 branches: abre em "Em uso" (atividade em 30 dias, mais main, develop e a atual); as outras em "Paradas". O seletor de branch tem busca.

## Palavras

- Usar: salvar versão, enviar, receber, trazer de develop, pedir revisão, juntar, à frente, atrás.
- Mantidos por serem inevitáveis: branch, repositório, GitHub, Git. Explicação única, que aparece no primeiro acesso a Versões, em qualquer aba: "Branch é uma linha de trabalho separada: o que você muda em uma não aparece nas outras até ser juntado."
- "commit" só no texto de apoio de Salvar versão. "pull request" só no `title` de Pedir revisão.
- "provável" sempre que a mãe foi calculada; "Corrigir" grava a escolha.
- Aceitar achado: título "Aceitar este problema?", campo obrigatório "Motivo", campo "Vale até", botão "Aceitar problema".
- Trocar com mudanças: "Salvar versão e trocar", "Levar as mudanças", "Cancelar".

## Teclado e acessibilidade

- Branches é uma árvore: setas andam, Enter seleciona. O desenho tem descrição; tudo o que ele diz está também em texto.
- Passos: Alt + seta move, Enter abre, Esc fecha. Arrastar nunca é o único jeito (menu do passo: subir, descer).
- Conflito: grupo de opções; setas escolhem. Ao escolher, o foco continua ali.
- Diferenças levam sinal (+, −, •) e texto para leitor de tela, além da cor.
- axe sem falhas A/AA em todas as telas do protótipo, com contraste mínimo de 4,5:1. A área do site simulado fica fora da verificação.

## Componentes reaproveitados

`register`, `register-head`, `segmented`, `chips`, `search`, `badge`, `bug-list rows`, `folder`, `spark`, `detail-head`, `tabs`, `logs`, `report`, `bug-form`, `dialog`, `toast`, `progress`, `empty`, `skeleton`, `RunOptions`, `ExamplesEditor`, `GherkinLine`.
Novos: bloco Projeto, três paradas, cartão de passo, catálogo de elementos, comparação de Gherkin, árvore de branches, mapa de ligações, cartão de escolha.

## Decisões tomadas na revisão

1. O nome da conta vem de `git credential-manager github list`, que não expõe o token. Se não vier, a etapa mostra só "Conectado".
2. Misturar passos das duas versões de um teste em conflito fica fora da primeira entrega.
3. A validade de um problema aceito é opcional, com sugestão de 90 dias.
4. O GitHub é conferido ao abrir, ao voltar à janela e a cada 5 minutos, sem abrir janela de login.
5. Execuções, capturas e bugs não vão para o repositório. Por isso o conflito não mostra resultados de outra pessoa.
6. Projeto novo começa só com main, e o app sugere criar uma branch na primeira mudança.
7. O estado do pull request não aparece na lista de branches: exigiria acesso ao token.
8. O número do teste é um atalho deste computador; entre pessoas, valem o nome e a pasta.
