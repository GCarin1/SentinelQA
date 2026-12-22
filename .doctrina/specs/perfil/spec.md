# Spec — perfil

**Capability:** perfil
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC5
**Depends on:** testes
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Guarda o trabalho localmente e permite levá-lo para outra máquina, para que o usuário não fique preso à plataforma.

## Requirements (EARS)

### Ubiquitous

- O sistema deve salvar o perfil do usuário localmente, sem exigir conta.

### Event-driven

- Quando o usuário exporta o perfil, o sistema deve gerar um arquivo com o perfil e os testes.
- Quando o usuário importa um arquivo de perfil, o sistema deve restaurar o perfil e os testes.

### Unwanted-behavior (must-not)

- O sistema não deve incluir credenciais no arquivo exportado.

## Acceptance criteria

1. [unverified] Um perfil exportado e importado em uma instalação limpa restaura preferências e testes.
2. [unverified] Os testes exportados são arquivos .feature e de código legíveis fora do SentinelQA.
3. [unverified] O arquivo exportado não contém chaves nem tokens cadastrados.

## Maturity

**MVP (committed):**

- Perfil local, exportação e importação.

**Future (aspirational, not committed):**

- Sincronização entre máquinas.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
