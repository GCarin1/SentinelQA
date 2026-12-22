# Spec — navegador

**Capability:** navegador
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC1
**Last updated:** 2026-12-22
**Version:** 0.4.0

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

### State-driven

- Enquanto nenhum site estiver aberto, o sistema deve exibir a tela inicial com um campo de endereço no lugar do site.

### Unwanted-behavior (must-not)

- O sistema não deve levar o login a outro navegador sem o pedido do usuário, nem gravá-lo em arquivo ou enviá-lo à IA.
- O sistema não deve exibir um aviso atrás do site aberto.

## Acceptance criteria

1. [verified] Uma página aberta com viewport de 390 x 844 informa essa largura e altura em window.innerWidth e window.innerHeight. — verified by `test/e2e.test.ts`
2. [verified] Um clique em modo de inspeção mostra o seletor, a largura e a altura do elemento e não aciona o clique da página. — verified by `test/e2e.test.ts`
3. [verified] Uma requisição que responde 500 aparece na lista de rede com método, URL e status. — verified by `test/e2e.test.ts`
4. [verified] O mesmo teste falha no Chrome com sessão limpa e passa quando o login é levado — verified by `test/e2e-record.test.ts`
5. [verified] Sem site aberto, a camada do site fica oculta e a tela inicial abre o endereço informado — verified by `test/e2e-ui.test.ts`
6. [verified] Com o painel aberto, redimensionado ou recolhido, a posição do site coincide com a área reservada a ele — verified by `test/e2e-ui.test.ts`
7. [verified] O aviso no Navegador aparece abaixo do site, com o painel aberto ou recolhido — verified by `test/e2e-ui.test.ts`

## Maturity

**MVP (committed):**

- Navegação, viewport livre e predefinido, inspeção, rede e console.

**Future (aspirational, not committed):**

- Mais de uma aba ou sessão ao mesmo tempo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
