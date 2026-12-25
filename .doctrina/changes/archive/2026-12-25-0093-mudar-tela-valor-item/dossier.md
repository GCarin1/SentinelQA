# Dossier — 0093-mudar-tela-valor-item

**Mudar pela tela o valor de um item: o aplicativo acha a API que fornece o valor, com a IA quando houver dúvida, simula a resposta com o valor novo e mostra o resultado no site** · lane product

**Why.** Mudar pela tela o valor de um item: o aplicativo acha a API que fornece o valor, com a IA quando houver dúvida, simula a resposta com o valor novo e mostra o resultado no site

## What changed

- navegador: Quando o usuário muda pela tela o valor de um item, o sistema deve achar a API que o fornece, simular a resposta com o valor novo, recarregar a página e dizer se ele apareceu.
- navegador: Quando a origem do valor não é evidente, o sistema deve perguntar à IA qual campo o fornece, com os dados sensíveis cobertos quando o mascaramento está ligado, e conferir a resposta antes de simular.
- navegador: O sistema não deve simular uma API que atende a pedidos diferentes no mesmo endereço, nem enviar de novo um formulário para mostrar um valor.

## How it is known to work

- navegador: Um valor de origem evidente muda sem IA, e uma segunda mudança se soma à primeira — `test/e2e-change-value.test.ts`
- navegador: A IA acha o campo que a tela mostra de outro jeito, sem receber dados pessoais — `test/e2e-change-value.test.ts`
- navegador: Um texto fixo, uma chamada compartilhada e uma senha são recusados com o motivo — `test/e2e-change-value.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Achar o campo e trocar o valor | `npx vitest run test/change-value.test.ts` | 1 |
| 2. Simular, recarregar e conferir na página | `npx tsc --noEmit` | 1 |

## Scope

- src/shared/change-value.ts
- test/change-value.test.ts
- src/main/value-change.ts
- src/main/browsers/embedded.ts
- src/main/index.ts
- src/renderer/src/ValuePanel.tsx
- test/e2e-change-value.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
