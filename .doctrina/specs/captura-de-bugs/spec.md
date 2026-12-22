# Spec — captura-de-bugs

**Capability:** captura-de-bugs
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC1
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.1.0
**Risk:** high

## Purpose

Transforma o que o QA vê no navegador em um relato de bug completo, para interface e para API, escrito à mão ou com apoio da IA.

## Requirements (EARS)

### Ubiquitous

- O sistema deve armazenar os bugs localmente, com evidências e especificações técnicas.

### Event-driven

- Quando o usuário relata um bug a partir de um elemento, o sistema deve preencher o relato com captura de tela, seletor, dimensões, URL e viewport.
- Quando o usuário relata um bug a partir de uma requisição, o sistema deve preencher o relato com método, URL, status, cabeçalhos, corpo e resposta.
- Quando o usuário envia o relato ao agente, o sistema deve devolver título e descrição organizados para revisão.
- Quando o usuário pede ao agente que crie o bug, o sistema deve salvar o bug criado pelo agente.

## Acceptance criteria

1. [unverified] Um bug relatado a partir de um elemento abre com captura, seletor, dimensões, URL e viewport preenchidos.
2. [unverified] Um bug relatado a partir de uma requisição com status 500 abre com os dados da requisição e da resposta preenchidos.
3. [unverified] O texto proposto pelo agente aparece para revisão e preserva as evidências originais.
4. [unverified] Um bug salvo continua disponível depois de reiniciar o aplicativo.

## Maturity

**MVP (committed):**

- Relato de interface e de API, captura de tela, apoio do agente.

**Future (aspirational, not committed):**

- Anotações sobre a captura e gravação de vídeo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
