# ADR 0009 — Métodos reutilizáveis guardados fora dos testes

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `src/shared/methods.ts`, `src/main/store.ts`, `src/main/exporter.ts`
- **Landed:** —

## Context

Cada teste guardava a própria cópia de passos comuns, como o login. Quando a tela muda, a mesma correção se repete em todos, e o projeto exportado cresce com código duplicado. O dono do produto pediu que o agente reutilize o que já criou.

## Decision

Um método é uma sequência de passos com nome e parâmetros, guardada em tabela própria. O teste guarda só a chamada, com os valores. O motor troca a chamada pelos passos antes de executar, então navegador, dados de ambiente, exemplos e relato de bug continuam vendo passos simples.

- Um método não contém outro.
- Toda senha vira parâmetro. O valor fica no teste, nunca no método.
- A troca de passos por um método só acontece quando desfazê-la devolve exatamente os mesmos passos.
- Na exportação, os métodos viram funções em `metodos.ts`, e os testes as importam.

## Alternatives considered

1. Gerar os métodos só na exportação: o código sairia limpo, mas a correção continuaria teste a teste no aplicativo.
2. Métodos dentro de métodos: mais reuso, com falhas mais difíceis de localizar e risco de ciclo.

## Consequences

- Corrigir um elemento no método corrige todos os testes que o usam, e um erro nele também atinge todos.
- A falha precisa apontar o passo do teste e o passo dentro do método.
- Métodos não mudam enquanto há testes em execução.
- Um perfil exportado com métodos exige esta versão ou uma mais nova para ser importado.
