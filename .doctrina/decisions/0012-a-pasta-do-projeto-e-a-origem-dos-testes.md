# ADR 0012 — A pasta do projeto é a origem dos testes

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —


## Context

O dono do produto quer publicar os testes como repositório e ver no aplicativo os testes da branch em que está. Os testes vivem em SQLite, e a exportação gera arquivos sem volta.

## Decision

Com um projeto aberto, testes, telas, fluxos e suítes são lidos de arquivos estruturados na pasta, um por item e com identidade própria. O código Playwright e o Gherkin são gerados a partir deles. Execuções, capturas e preferências continuam em SQLite, ligadas à identidade do teste e à branch. Sem projeto, vale a ADR 0002 como está.

## Alternatives considered

1. Manter o banco como origem e exportar: trocar de branch não mudaria os testes exibidos.
2. Ler o código TypeScript como origem: não há como converter qualquer código em blocos com segurança.

## Consequences

**Positive**

- A branch define o que o QA vê.
- O time revisa e executa os testes sem o SentinelQA.

**Negative**

- Uma alteração feita no código não volta para os blocos.
- O formato estruturado precisa de versão e migração.
