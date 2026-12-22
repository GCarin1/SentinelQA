# SentinelQA

Aplicativo para Windows que reúne o dia a dia do analista de QA: navegar no sistema testado, relatar bugs com os dados técnicos já preenchidos e usar a IA que você já tem para escrever o relato e criar testes.

O projeto está em fase de teste. Hoje ele oferece:

- **Navegador embutido** com viewport ajustável, lista de requisições e console.
- **Relato de interface:** clique em um elemento e o bug nasce com seletor, dimensões, estilos e capturas de tela.
- **Relato de API:** escolha uma requisição e o bug nasce com método, URL, status, cabeçalhos, corpo e resposta.
- **A IA que você já tem:** assinatura Claude ou Cursor, agente da IDE, chave de API ou modelo local.
- **Mascaramento opcional** de senhas, tokens e dados pessoais ao enviar à IA e ao exportar.
- **Agentes de IA:** peça em português e veja o agente operar o navegador, criar testes, explorar o sistema e relatar bugs. Até seis ao mesmo tempo, cada um no próprio navegador, viewport e monitor, e você orienta cada um enquanto ele trabalha.
- **Navegador à escolha:** embutido, Chrome, Edge, Firefox ou WebKit (o motor do Safari).
- **Testes em Gherkin** que você reexecuta quando quiser, sem IA. O código Playwright aparece só se você pedir, e a IA só corrige um seletor quebrado com a sua aprovação.
- **Base de conhecimento** com as especificações do seu sistema, somada às práticas de teste que já vêm no aplicativo.
- **Exportação** de bugs em Markdown, com as capturas, e de testes em `.feature` e Playwright.
- **Ponte com a IDE:** o agente do Cursor, do VS Code ou do Claude Code usa o navegador, os testes e os bugs do SentinelQA, e executa as tarefas que você põe na fila.

Observabilidade e exportação para Jira, Businessmap e Obsidian estão especificados em [`.doctrina/product.md`](.doctrina/product.md) e ainda não foram construídos.

## Instalar

### Pelo terminal

No PowerShell. O comando baixa a versão, confere o SHA256 e instala, sem assistente e sem administrador:

```powershell
$env:SENTINELQA_CHANNEL = 'beta'
irm https://raw.githubusercontent.com/GCarin1/SentinelQA/develop/scripts/install.ps1 | iex
```

Sem a primeira linha, ele instala a versão estável, quando existir uma.

Para compilar no seu computador a partir do código, em vez de baixar o instalador pronto (exige Git e Node.js 22.12 ou mais recente):

```powershell
$env:SENTINELQA_CHANNEL = 'beta'
$env:SENTINELQA_SOURCE = '1'
irm https://raw.githubusercontent.com/GCarin1/SentinelQA/develop/scripts/install.ps1 | iex
```

### Pelo instalador

Baixe `SentinelQA-Setup-<versão>.exe` em [Releases](https://github.com/GCarin1/SentinelQA/releases). Ele ainda não tem assinatura digital, então o Windows pode exibir um aviso. O arquivo `SHA256SUMS.txt` permite conferir o download.

### Atualizar

Quando sai uma versão nova, o botão **Atualizar** aparece na barra lateral. Quem usa a versão estável não recebe versões de teste.

## Conectar a IA

Escolha a conexão e o modelo em **Configurações**, ou use a página **IDE**.

### Assinatura

O SentinelQA usa o programa oficial que você já tem no computador e não lê o seu login.

| IA | O que precisa estar instalado | Entrar na conta (uma vez) |
|---|---|---|
| Claude | [Claude Code](https://code.claude.com/docs) | `claude auth login` |
| Cursor | [CLI do Cursor](https://cursor.com/cli) | `cursor-agent login` |

### Agente da IDE, sem chave e sem terminal

1. Na página **IDE**, clique em **Conectar** no Cursor, no VS Code ou no Claude Code. Os outros servidores MCP que você já usa continuam lá.
2. Reinicie a IDE e deixe o SentinelQA aberto.
3. Ponha um pedido na fila, ou use **Enviar para a IDE** em um bug, e cole no chat da IDE o texto de **Copiar pedido para o agente**.

O agente da IDE aparece na aba **Agente**, onde você acompanha, orienta ou interrompe. Para outro programa que aceite MCP, a página tem uma configuração pronta para copiar.

### Chave de API

Anthropic, OpenAI ou qualquer servidor compatível com a API da OpenAI. O provedor cobra por uso. A chave fica criptografada pelo Windows, no seu usuário.

### Modelo local

[Ollama](https://ollama.com) ou [LM Studio](https://lmstudio.ai) com o servidor local ligado. Modelos pequenos organizam bem o texto de um bug, mas podem se perder ao operar o navegador.

## Usar os agentes

- O navegador embutido aproveita o login que você já fez nele e atende um agente por vez. Os demais abrem com sessão limpa.
- Chrome e Edge precisam estar instalados. Firefox e WebKit podem ser baixados pelo próprio aplicativo, na aba Agente ou Testes.
- O pedido vai à IA como você escreveu, sem mascaramento. Use sempre credenciais de teste: a senha usada pelo agente fica guardada no computador, sem criptografia, para o teste poder ser reexecutado. Ela não vai para os arquivos exportados.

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
