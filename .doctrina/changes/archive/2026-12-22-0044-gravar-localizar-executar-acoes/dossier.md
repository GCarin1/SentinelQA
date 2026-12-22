# Dossier — 0044-gravar-localizar-executar-acoes

**Gravar, localizar e executar ações em elementos dentro de shadow DOM (componentes web), em vez de recusar** · lane product

**Why.** Gravar, localizar e executar ações em elementos dentro de shadow DOM (componentes web), em vez de recusar

## What changed

- testes: O sistema deve gravar, localizar, conferir e executar os elementos de componentes com shadow DOM aberto do mesmo jeito que os do resto da página, com localizadores que o Playwright também entende.
- testes: O sistema não deve deixar de avisar quando um componente com shadow DOM fechado impede a gravação do que foi preenchido nele.

## How it is known to work

- testes: O motor e o Playwright acham o mesmo elemento dentro de componentes aninhados, repetidos e com conteúdo encaixado — `test/shadow.test.ts`
- testes: Um teste gravado dentro de componentes, com campos, senha, lista e botões, passa no navegador embutido e no Chrome, e um componente fechado gera aviso — `test/e2e-shadow.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Motor, gravação, avisos e README | `xvfb-run -a npx vitest run test/shadow.test.ts test/locators.test.ts test/e2e-shadow.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/recording.ts
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
