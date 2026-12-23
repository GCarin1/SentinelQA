# SentinelQA — Product

## Vision

SentinelQA é um aplicativo desktop para Windows e Mac que reúne o dia a dia do analista de QA em um só lugar: navegar no sistema testado, capturar bugs com os dados técnicos já preenchidos, gerar testes em Gherkin com ajuda de IA, reexecutá-los sem IA e acompanhar os resultados. A pessoa usa a IA que já tem: assinatura, agente da IDE, API ou modelo local.

## Problem

O trabalho de QA fica espalhado entre navegador, DevTools, capturas de tela, gerenciador de tarefas e repositório de testes. Relatar um bug exige copiar dados à mão, o teste exploratório se perde quando a sessão termina, e as ferramentas com IA costumam exigir uma chave de API paga à parte.

## Target users

- Analistas de QA que testam aplicações web e APIs, com ou sem prática em automação.
- QAs que têm assinatura Claude ou Cursor, ou só o modo agente da IDE (VS Code ou Cursor).

## Scope

In scope:

- Navegador embutido com viewport configurável, inspeção de elementos e captura de rede e console.
- Relato de bugs de interface e de API, com preenchimento automático e apoio de IA.
- Testes em Gherkin criados por IA a partir de pedidos, especificações e exploração, reexecutáveis sem IA.
- Conexão com IA por assinatura (Claude, Cursor), agente da IDE via MCP, API e modelo local.
- Observabilidade de QA e da atividade do agente.
- Projeto de testes em uma pasta, que também é um projeto Playwright executável sem o SentinelQA.
- Exportação para Jira, Businessmap, Markdown e Obsidian.
- Perfil local exportável, com os testes.
- Aplicativos Android em celular ou emulador: tela espelhada, inspeção de elementos e mapa das telas.
- Release automática no GitHub e atualização pelo próprio aplicativo.

Out of scope (deferred or rejected):

- Builds de Linux e macOS (adiado).
- Teste de aplicativos iOS (adiado: exige um Mac para assinar o componente de automação da Apple).
- Execução de testes no GitHub Actions: o Actions é reservado à release (adiado).

## Non-goals

- Não é um serviço em nuvem: não há conta nem servidor do SentinelQA.
- Não oferece login próprio do Claude ou do Cursor, nem revende acesso a modelos.
- Não tem visual neon nem usa emojis na interface.

## Success criteria

- [SC1] O QA relata um bug de interface ou de API a partir do navegador embutido, com os dados técnicos já preenchidos.
- [SC2] O QA usa a IA com a assinatura Claude ou Cursor, ou com o agente da IDE, sem chave de API e sem abrir um terminal.
- [SC3] Um teste criado pela IA fica salvo em Gherkin e é reexecutado sem chamar um modelo.
- [SC4] O QA acompanha em um só lugar as métricas de QA e a atividade do agente.
- [SC5] O QA leva bugs, testes e perfil para fora da plataforma.
- [SC6] Uma versão nova chega ao usuário pelo botão de atualização, sem visita ao GitHub.
- [SC7] O QA testa um aplicativo Android em um celular ou emulador, inspeciona os elementos e leva o mapa das telas.

## Delivery order (walking skeleton)

1. Esqueleto: abrir um site, clicar em um elemento ou em uma API com falha, a IA (Claude ou Cursor) preencher o bug, salvar e exportar em Markdown. Instalador publicado como pré-release pela develop.
2. Botão de atualização e perfil exportável.
3. Testes em Gherkin: gravação, geração por IA e reexecução.
4. Base de conhecimento e modo exploratório.
5. Observabilidade.
6. Exportação para Jira, Businessmap e Obsidian.
7. Conectores de API e de modelo local.
8. Construção de testes sem código e projeto Playwright em pasta (mudanças 0039 e 0040).
9. Versionamento e linhagem (0041).
10. Segurança passiva e acessibilidade como passos de teste (0042 e 0043).
11. Explicação da falha com classificação confirmada pelo usuário, aviso de bug parecido e avisos no Teams ou Slack.
12. Testes manuais, sessão exploratória do QA, plano de teste e parecer de release.
13. Testes de API gerados do contrato e desempenho da página como passo de teste.
14. Depois do MVP: aplicativos móveis, com o que já existe para a web: navegação pelo agente, gravação, inspeção de elementos com XPath, captura de API, bugs e testes. Android por APK primeiro (aparelho, inspeção e mapa na mudança 0055; bugs, gravação, agente e API em seguida); iOS por IPA depois.

## Open questions

- A Anthropic permite que outro aplicativo comande o Claude Code oficial com a assinatura do próprio usuário? A documentação não responde de forma direta. O dono do produto decidiu seguir, com o conector isolado e sem tocar em login ou token. (owner: dono do produto, antes de divulgar ao público)
- O CLI do Cursor responde com uma conta real? As opções foram conferidas na ajuda do CLI oficial, mas falta o teste com login. (owner: dono do produto, no teste da beta)
- As ferramentas aparecem no Cursor e no VS Code reais depois da conexão pela interface? O formato veio da documentação e foi testado com um cliente MCP e com o Claude Code. (owner: dono do produto, no teste da beta)
- O envio funciona com contas reais do Jira e do Businessmap? Os pedidos seguem as especificações públicas e foram testados com servidores simulados. O endereço do cartão do Businessmap não consta na especificação. (owner: dono do produto, no teste da beta)
- O perfil exportado deve levar credenciais? Escolha atual: não leva, e o usuário as informa de novo. (owner: dono do produto)
- Quando assinar o instalador digitalmente? As primeiras versões saem sem assinatura: o Windows pode exibir um alerta, e o macOS bloqueia a primeira abertura do que vem do navegador. No Mac, exige a conta paga de desenvolvedor da Apple (ADR 0017). (owner: dono do produto)
- O idioma da interface será só português? Escolha atual: português. (owner: dono do produto)
- A exportação para Jira e Businessmap só cria itens ou também sincroniza o status? Escolha atual: só cria. (owner: dono do produto)
