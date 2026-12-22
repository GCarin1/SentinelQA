# Spec — perfil

**Capability:** perfil
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC5
**Depends on:** testes
**Last updated:** 2026-12-22
**Version:** 0.2.0

## Purpose

Guarda o trabalho localmente e permite levá-lo para outra máquina, para que o usuário não fique preso à plataforma.

## Requirements (EARS)

### Ubiquitous

- O sistema deve salvar o perfil do usuário localmente, sem exigir conta.
- O arquivo de perfil deve levar também as especificações e os bugs com as capturas.

### Event-driven

- Quando o usuário exporta o perfil, o sistema deve gerar um arquivo com o perfil e os testes.
- Quando o usuário importa um arquivo de perfil, o sistema deve restaurar o perfil e os testes.
- Quando o usuário importa um perfil, o sistema deve somar o que é novo e manter o que já existe.

### Unwanted-behavior (must-not)

- O sistema não deve incluir credenciais no arquivo exportado.
- O sistema não deve gravar nada de um arquivo danificado ou fora do formato.

## Acceptance criteria

1. [verified] Um perfil exportado e importado em uma instalação limpa restaura preferências e testes. — verified by `test/profile.test.ts`
2. [verified] Os testes exportados são arquivos .feature e de código legíveis fora do SentinelQA. — verified by `test/profile.test.ts`
3. [verified] O arquivo exportado não contém chaves nem tokens cadastrados. — verified by `test/e2e-data.test.ts`
4. [verified] Importar o mesmo arquivo duas vezes não duplica nada — verified by `test/profile.test.ts`
5. [verified] Um arquivo danificado ou alterado é recusado por inteiro, com o motivo — verified by `test/profile.test.ts`

## Maturity

**MVP (committed):**

- Perfil local, exportação e importação.

**Future (aspirational, not committed):**

- Sincronização entre máquinas.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
