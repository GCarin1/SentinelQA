# ADR 0017 — Mac sem conta de desenvolvedor da Apple, com atualização própria

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `src/main/mac-update.ts`, `scripts/install.sh`, `test/mac-update.test.ts`
- **Landed:** —

<!--
A light ADR (`doctrina decision new --light`): a decision small enough that
an alternatives list and a long consequences section would be ceremony. It
is still an ADR — numbered, immutable once accepted, superseded rather than
edited. Cite its Evidence in backticks once it is implemented, or write
"n/a — <why>".
-->

## Context

O dono do produto pediu o SentinelQA também no Mac. O atualizador do Electron no macOS só troca aplicativos com a assinatura da conta paga de desenvolvedor da Apple, que o projeto não tem. Sem ela, o macOS também bloqueia a primeira abertura de um arquivo baixado pelo navegador.

## Decision

Publicar para Apple Silicon e Intel com assinatura local, sem conta da Apple. A instalação recomendada é pelo Terminal, que confere o SHA256 publicado. O aplicativo se atualiza sozinho: baixa o pacote da release, confere o SHA256, a versão e a integridade da assinatura, e troca a própria pasta depois de fechar, voltando à anterior se a troca falhar. Os instaladores são gerados e abertos em máquinas Mac do GitHub Actions antes de publicar.

## Consequences

Não há custo nem cadastro. A confiança vem do HTTPS do GitHub e do SHA256, não de uma identidade verificada pela Apple. Quem instala pelo `.dmg` precisa liberar a primeira abertura em Ajustes. As Chaves do macOS podem pedir a senha do usuário depois de cada atualização, porque a assinatura local muda. Se o projeto passar a ter a conta da Apple, esta decisão deve ser substituída.
