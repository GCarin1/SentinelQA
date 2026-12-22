# Spec — navegador

**Capability:** navegador
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC1
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Navegador embutido onde o QA abre o sistema testado no viewport desejado, inspeciona elementos e observa requisições e console. É a fonte de dados da captura de bugs e o palco das ações do agente.

## Requirements (EARS)

### Ubiquitous

- O sistema deve exibir o site testado em um navegador embutido na janela do aplicativo.
- O sistema deve registrar as requisições de rede e as mensagens de console da página aberta.

### Event-driven

- Quando o usuário define um viewport, o sistema deve redimensionar a página para a largura e a altura informadas.
- Quando o usuário clica em um elemento no modo de inspeção, o sistema deve exibir o seletor e as dimensões do elemento.

## Acceptance criteria

1. [unverified] Uma página aberta com viewport de 390 x 844 informa essa largura e altura em window.innerWidth e window.innerHeight.
2. [unverified] Um clique em modo de inspeção mostra o seletor, a largura e a altura do elemento e não aciona o clique da página.
3. [unverified] Uma requisição que responde 500 aparece na lista de rede com método, URL e status.

## Maturity

**MVP (committed):**

- Navegação, viewport livre e predefinido, inspeção, rede e console.

**Future (aspirational, not committed):**

- Mais de uma aba ou sessão ao mesmo tempo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
