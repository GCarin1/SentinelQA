# Dossier — 0073-arrastar-passos-com-animacao

**Arrastar passos com animação** · lane chore

**Why.** Arrastar um passo mostra a caixa acompanhando o ponteiro e as demais abrindo espaço, com animação ao incluir, mover e tirar

## What changed

- testes: Enquanto a pessoa arrasta um passo, o sistema deve mostrar a caixa junto do ponteiro e abrir o espaço em que ela vai entrar.
- testes: Quando a pessoa cancela o arrasto com Esc, o sistema deve devolver o passo ao lugar de antes.
- testes: Onde o sistema operacional pede menos movimento, a lista deve mudar sem animação.

## How it is known to work

- testes: Os vizinhos se deslocam durante o arrasto, a ordem nova é salva, e Esc a desfaz — `test/e2e-step-drag.test.ts`
- testes: Um passo muda de lugar só pelo teclado — `test/e2e-step-drag.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Arrasto com ponteiro e teclado, e animação das mudanças da lista | `npm run build && xvfb-run -a npx vitest run test/e2e-step-drag.test.ts` | 1 |

## Scope

- src/renderer/src/reorder.ts
- src/renderer/src/TestBuilder.tsx
- src/renderer/src/StepEditor.tsx
- src/renderer/src/styles/telas.css
- test/e2e-step-drag.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
