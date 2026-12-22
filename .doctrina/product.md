# SentinelQA — Product

## Vision

SentinelQA é um aplicativo desktop para Windows que reúne o dia a dia do analista de QA em um só lugar: navegar no sistema testado, capturar bugs com os dados técnicos já preenchidos, gerar testes em Gherkin com ajuda de IA, reexecutá-los sem IA e acompanhar os resultados. A pessoa usa a IA que já tem: assinatura, agente da IDE, API ou modelo local.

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
- Exportação para Jira, Businessmap, Markdown e Obsidian.
- Perfil local exportável, com os testes.
- Release automática no GitHub e atualização pelo próprio aplicativo.

Out of scope (deferred or rejected):

- Builds de Linux e macOS (adiado).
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

## Delivery order (walking skeleton)

1. Esqueleto: abrir um site, clicar em um elemento ou em uma API com falha, a IA (Claude ou Cursor) preencher o bug, salvar e exportar em Markdown. Instalador publicado como pré-release pela develop.
2. Botão de atualização e perfil exportável.
3. Testes em Gherkin: gravação, geração por IA e reexecução.
4. Base de conhecimento e modo exploratório.
5. Observabilidade.
6. Exportação para Jira, Businessmap e Obsidian.
7. Conectores de API e de modelo local.

## Open questions

- A Anthropic permite que outro aplicativo comande o Claude Code oficial com a assinatura do próprio usuário? A documentação não responde. Escolha atual: nunca tocar em login ou token, e isolar o conector. (owner: dono do produto, junto à Anthropic)
- O CLI do Cursor atende um cliente próprio com login da conta e escolha de modelo? Falta teste em uma máquina com assinatura. (owner: engenharia)
- O perfil exportado deve levar credenciais? Escolha atual: não leva, e o usuário as informa de novo. (owner: dono do produto)
- Tokens, senhas e dados pessoais em requisições capturadas devem ser mascarados antes de ir à IA ou à exportação? Sugestão: sim, por padrão. (owner: dono do produto)
- O instalador será assinado digitalmente? Sem assinatura, o Windows pode exibir um alerta ao instalar. (owner: dono do produto)
- O idioma da interface será só português? Escolha atual: português. (owner: dono do produto)
- A exportação para Jira e Businessmap só cria itens ou também sincroniza o status? Escolha atual: só cria. (owner: dono do produto)
