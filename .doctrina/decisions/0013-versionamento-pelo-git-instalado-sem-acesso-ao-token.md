# ADR 0013 — Versionamento pelo Git instalado, sem acesso ao token

- **Status:** proposed
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —


## Context

O aplicativo precisa versionar o projeto e publicar no GitHub sem que o QA use o terminal.

## Decision

Comandar o Git instalado no Windows, com argumentos separados e sem shell. A autenticação fica com o Git Credential Manager, que abre o navegador. O nome da conta vem de `git credential-manager github list`, que não expõe o token, e a conferência automática roda com `GCM_INTERACTIVE=0`. O aplicativo não pede, não lê e não guarda token, e não força envio nem reescreve histórico.

## Alternatives considered

1. Embutir o Git: aumenta o instalador e obriga a acompanhar as correções de segurança dele.
2. Git em JavaScript: exigiria que o aplicativo tratasse a credencial.

## Consequences

**Positive**

- Mesma regra da ADR 0003: a credencial fica com a ferramenta oficial.
- Funciona com qualquer servidor Git.

**Negative**

- Quem não tem o Git precisa instalá-lo.
- A versão instalada varia entre computadores.
