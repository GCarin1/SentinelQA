# Dossier — 0043-acessibilidade-nos-testes

**Acessibilidade nos testes** · lane product

**Why.** Acessibilidade WCAG como passo de teste, com limite de gravidade e problemas conhecidos, dentro do aplicativo e no projeto Playwright

## What changed

- testes: Quando um teste tem o passo de acessibilidade, o sistema deve verificar a página ou o elemento no estado em que o teste os deixou e falhar se houver problema da gravidade escolhida ou maior que não foi aceito.
- testes: Quando o passo de acessibilidade falha, o sistema deve listar a regra, os elementos e a correção, e permitir relatar cada problema como bug.
- testes: Quando o usuário aceita um problema de acessibilidade, o sistema deve exigir o motivo, guardar quem aceitou e uma validade opcional, e continuar mostrando o problema no resultado.
- testes: O sistema não deve apresentar uma verificação automática sem problemas como prova de que a página é acessível.

## How it is known to work

- testes: O passo encontra o mesmo problema no navegador embutido e no Chrome — `test/e2e-a11y-step.test.ts`
- testes: Um problema aceito com motivo não derruba o teste, e um novo ou com validade vencida derruba — `test/a11y-step.test.ts`
- testes: Um problema abaixo da gravidade escolhida aparece no resultado sem derrubar o teste — `test/a11y-step.test.ts`
- testes: Um problema do resultado vira bug com regra, elemento e correção — `test/e2e-a11y-step.test.ts`
- testes: O projeto exportado verifica com o mesmo nível, gravidade e problemas aceitos — `test/a11y-step.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Passo de acessibilidade no motor e no projeto exportado, com nível, gravidade e problemas aceitos | `npx vitest run test/a11y-step.test.ts` | 1 |
| 2. Escolha do passo no construtor, resultado com problemas que viram bug, totais e README | `xvfb-run -a npx vitest run test/e2e-a11y-step.test.ts test/e2e-quality.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
- test/**
- package.json
- package-lock.json
- src/renderer/src/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
