# ADR 0010 — Simulação de API dentro do navegador, sem proxy

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `src/shared/simulate.ts`, `src/main/browsers/embedded.ts`, `src/main/browsers/external.ts`, `test/e2e-api.test.ts`
- **Landed:** —

## Context

O dono do produto pediu para simular respostas da API, na navegação manual, nos testes e no agente. A troca pode acontecer em um proxy local ou dentro do próprio navegador.

## Decision

A simulação usa a interceptação do navegador: o domínio Fetch do CDP no embutido e as rotas do Playwright nos externos. Vale só para XHR e fetch da página, e cada chamada simulada fica marcada na Rede. O que o usuário liga na aba Navegador é suspenso durante testes e agentes e volta depois.

## Consequences

Não há certificado nem porta a configurar, e o HTTPS do sistema testado não é aberto por terceiros. Páginas, imagens e o passo de requisição à API não são simulados. Cada motor de navegador precisa da própria implementação da mesma regra, conferida pelos mesmos testes.
