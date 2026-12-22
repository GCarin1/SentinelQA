# SentinelQA

Aplicativo para Windows que reúne o dia a dia do analista de QA: navegar no sistema testado, relatar bugs com os dados técnicos já preenchidos e usar a sua própria assinatura de IA para escrever o relato.

O projeto está em fase de teste. Hoje ele oferece:

- **Navegador embutido** com viewport ajustável, lista de requisições e console.
- **Relato de interface:** clique em um elemento e o bug nasce com seletor, dimensões, estilos e capturas de tela.
- **Relato de API:** escolha uma requisição e o bug nasce com método, URL, status, cabeçalhos, corpo e resposta.
- **IA pela assinatura:** Claude ou Cursor organizam o texto do bug, sem chave de API.
- **Mascaramento opcional** de senhas, tokens e dados pessoais ao enviar à IA e ao exportar.
- **Agentes de IA:** peça em português e veja o agente operar o navegador, criar testes, explorar o sistema e relatar bugs. Até seis ao mesmo tempo, cada um no próprio navegador, viewport e monitor, e você orienta cada um enquanto ele trabalha.
- **Navegador à escolha:** embutido, Chrome, Edge, Firefox ou WebKit (o motor do Safari).
- **Testes em Gherkin** que você reexecuta quando quiser, sem IA. O código Playwright aparece só se você pedir, e a IA só corrige um seletor quebrado com a sua aprovação.
- **Base de conhecimento** com as especificações do seu sistema, somada às práticas de teste que já vêm no aplicativo.
- **Exportação** de bugs em Markdown, com as capturas, e de testes em `.feature` e Playwright.

Ponte com a IDE, observabilidade e exportação para Jira, Businessmap e Obsidian estão especificados em [`.doctrina/product.md`](.doctrina/product.md) e ainda não foram construídos.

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

O SentinelQA usa o programa oficial que você já tem no computador e não lê o seu login.

| IA | O que precisa estar instalado | Entrar na conta (uma vez) |
|---|---|---|
| Claude | [Claude Code](https://code.claude.com/docs) | `claude auth login` |
| Cursor | [CLI do Cursor](https://cursor.com/cli) | `cursor-agent login` |

Depois, escolha a conexão e o modelo em **Configurações**.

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
