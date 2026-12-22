# Spec — distribuicao

**Capability:** distribuicao
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC6
**Last updated:** 2026-12-22
**Version:** 0.1.0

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
- Quando o usuário aciona o botão de atualização, o sistema deve baixar e instalar a versão nova.

### Unwanted-behavior (must-not)

- O sistema não deve oferecer uma pré-release a quem usa a versão estável.

## Acceptance criteria

1. [unverified] Um push com versão na develop cria uma pré-release com instalador, notas e SHA256SUMS.txt.
2. [unverified] Um push com versão na main cria uma release estável com instalador, notas e SHA256SUMS.txt.
3. [unverified] O hash do instalador baixado confere com SHA256SUMS.txt.
4. [unverified] O aplicativo em versão anterior exibe o botão e passa para a versão nova ao acioná-lo.

## Maturity

**MVP (committed):**

- Release automática por branch e atualização pelo aplicativo.

**Future (aspirational, not committed):**

- Linux, macOS e instalador assinado.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
