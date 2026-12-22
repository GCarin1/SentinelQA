# Intake — SentinelQA

- **Status:** converted
- **Date:** 2026-12-22
- **Source:** ../../../tmp/claude-0/s/516531177168/scratchpad/intake.md

<!-- Raw project intent, stored verbatim. The bootstrap playbook
     (doctrina intake) converts it into product.md and capability
     specs. Close it with `doctrina intake --converted`; after that the
     specs are the only source of truth; never edit this file to
     change requirements. -->

---

# SentinelQA: briefing original do dono do projeto

A ideia aqui é um projeto que centraliza tudo que um QA vai fazer + LLM, o mais automatizado possível.

- Ele tem o navegador com o site, com o viewport desejado. Quero que ele possa navegar e relatar bugs capturando em tela, clicando no elemento e dando as dimensões; ou, para uma API que não funciona, ele clica e relata o bug com as especificações preenchidas para ele; ou até mesmo passando essas informações para um agente de IA, que vai organizar a descrição ou criar o bug para você.
- Quero que ele crie os testes automaticamente com os pedidos do usuário. Exemplo: uma IA conectada ao sistema, já sabendo o que validar, seguindo especificações do próprio sistema que o usuário passou anteriormente e já pegando uma base sólida de conhecimento de testes de front e back, criando testes exploratórios que, depois que a IA passou, possam ser simplesmente reexecutados, pois ela salvou o código do automatizado por onde ela passou.
- A plataforma já deve ter uma página de observabilidade, uma aba para o modo agente e um lugar onde ficam armazenados os testes criados pela LLM, todos escritos em Gherkin. O usuário não precisa ver o código se não quiser.
- A ideia é que seja uma plataforma para o QA trabalhar o dia a dia: capturar bugs, exportar ou usar agentes de IA para o trabalho.
- Há imagens de referência (Vessel Browser, BetterBugs, bugAgent). Não quero nada neon nem com emojis.

## Repositório e release

- Release automática, com página detalhada de release no GitHub.
- Apenas versões ou correções prontas vão para a main; a develop tem a versão de teste, que é publicada.
- Reservar o Actions apenas para a release. Não precisa inserir muito teste, apenas publicação de versão por enquanto.
- Tudo deve passar da branch de trabalho para a develop e depois para a main quando estiver estável.
- Inserir o asset SHA para download.

## Conexão do agente (parte central)

1. Via API.
2. Via modelo local (Ollama, LM Studio).
3. A mais importante: poder se conectar via assinatura, sem precisar de API nem de modelo local. Apenas se conecta à sua assinatura Claude ou Cursor, podendo escolher o modelo desejado.
4. Poder fazer as mesmas requisições que o modo agent de uma IDE faz, sem precisar de terminal. Caso o usuário tenha apenas o modo agent de IA na sua IDE, seja Visual Studio Code ou Cursor, poderá ser utilizado.

## Processo

- Usar o Doctrina nesse projeto de ponta a ponta.

## Segunda rodada: respostas do dono (2026-12-22)

1. Stack: pode seguir o que for mais eficiente, não precisa ser Python.
2. Apenas build de Windows por enquanto.
3. Local, mas pode salvar o seu perfil, e pode exportar seu perfil e testes para que não fique preso.
4. Primeiros conectores: Claude e Cursor.
5. Observabilidade: ambas (métricas de QA e atividade do agente: ações, tempo, custo).
6. Exportação: Jira, Businessmap, Markdown, Obsidian.
7. Ok para tudo (aprovação extra em credenciais/conectores e em captura de dados).
8. Incluir um botão de update caso tenha uma atualização no GitHub, para que o usuário não precise ir para o GitHub sempre.

Propostas do agente a que essas respostas se referem: conectores de assinatura usam o CLI oficial já logado
na máquina, sem tocar em login ou token; chaves ficam no cofre do sistema operacional; o SentinelQA expõe um
servidor MCP para o agente da IDE e enfileira tarefas para ele; cada ação da IA vira um passo estruturado que
gera Gherkin e código Playwright; reexecutar não usa IA; se um seletor quebrar, a IA propõe a correção e o
usuário aprova; develop publica pré-release e main publica a versão estável, com notas, instalador e
SHA256SUMS.txt.
