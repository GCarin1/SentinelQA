# Spec — distribuicao

**Capability:** distribuicao
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC6
**Last updated:** 2026-12-22
**Version:** 0.4.0

## Purpose

Publica versões do SentinelQA no GitHub e as entrega ao usuário dentro do aplicativo.

## Requirements (EARS)

### Ubiquitous

- O sistema deve publicar instaladores apenas para Windows.
- O sistema deve incluir em cada release notas detalhadas, instalador e SHA256SUMS.txt.

### Event-driven

- Quando a develop recebe uma versão, o sistema deve publicar uma pré-release no GitHub.
- Quando a main recebe uma versão, o sistema deve publicar uma release estável no GitHub.
- Quando existe uma versão mais nova no GitHub, o sistema deve exibir um botão de atualização.
- Quando o usuário aciona o botão de atualização, o sistema deve baixar a versão nova enquanto ele continua trabalhando.
- Quando o usuário procura uma versão nova em Sobre, o sistema deve informar o resultado da busca.
- Quando o usuário escolhe receber versões de teste, o sistema deve oferecer também as pré-releases.
- Quando a versão nova está baixando, o sistema deve mostrar o progresso em uma barra no lugar do botão.
- Quando a versão nova termina de baixar, o sistema deve oferecer o botão de reiniciar e aplicá-la quando o usuário o acionar ou fechar o aplicativo.
- Quando existe uma versão nova, o sistema deve oferecer, ao lado do botão de atualização, as notas dela antes do download.
- Quando o usuário abre Novidades nas Configurações, o sistema deve mostrar as notas das versões que pode baixar, da instalada e das anteriores do canal escolhido.
- Quando as notas não podem ser lidas, o sistema deve informar o motivo e permitir tentar de novo.

### Unwanted-behavior (must-not)

- O sistema não deve oferecer uma pré-release a quem usa a versão estável e não escolheu receber versões de teste.
- O sistema não deve depender da ordem da lista de releases para achar a versão mais nova.
- O sistema não deve reiniciar para atualizar sem o pedido do usuário nem com um agente ou teste em execução.

## Acceptance criteria

1. [unverified] Um push com versão na develop cria uma pré-release com instalador, notas e SHA256SUMS.txt.
2. [unverified] Um push com versão na main cria uma release estável com instalador, notas e SHA256SUMS.txt.
3. [unverified] O hash do instalador baixado confere com SHA256SUMS.txt.
4. [unverified] O aplicativo em versão anterior exibe o botão e passa para a versão nova ao acioná-lo.
5. [verified] A versão mais nova é escolhida pelo número em qualquer ordem da lista, com e sem versões de teste — verified by `test/updates.test.ts`
6. [verified] O download termina sem reiniciar, e só o segundo acionamento instala — verified by `test/updater.test.ts`
7. [verified] A faixa mostra a barra e depois o botão de reiniciar — verified by `test/e2e-lessons.test.ts`
8. [verified] As notas publicadas são lidas sem hash, commit nem instruções de instalação, no canal do usuário — verified by `test/notes.test.ts`
9. [verified] O botão ao lado do Atualizar abre as notas da versão nova — verified by `test/e2e-lessons.test.ts`

## Maturity

**MVP (committed):**

- Release automática por branch e atualização pelo aplicativo.

**Future (aspirational, not committed):**

- Linux, macOS e instalador assinado.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
