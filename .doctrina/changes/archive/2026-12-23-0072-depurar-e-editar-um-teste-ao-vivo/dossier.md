# Dossier — 0072-depurar-e-editar-um-teste-ao-vivo

**Depurar e editar um teste ao vivo** · lane runtime

**Why.** Depurar um teste durante a edição: avançar um passo de cada vez quando a pessoa clicar, e incluir, editar ou remover passos com o navegador parado naquele ponto

## What changed

- testes: Quando a pessoa depura um teste, o sistema deve abrir a página ao lado dos passos e executar um passo a cada pedido dela.
- testes: Enquanto a depuração está parada, o sistema deve deixar incluir, editar, mover e tirar passos, e usar a versão da tela no próximo avanço.
- testes: Quando um passo falha na depuração, o sistema deve parar nele, mostrar o motivo e deixar corrigir e tentar de novo sem recomeçar.
- testes: Quando a pessoa pausa a depuração, o sistema deve interromper o passo em andamento sem marcá-lo como falho.
- testes: A depuração não deve mudar o último resultado, o histórico nem as imagens aprovadas do teste.

## How it is known to work

- testes: Nenhum passo roda antes do pedido, e uma falha é corrigida e refeita na mesma página aberta — `test/e2e-debug.test.ts`
- testes: Um elemento escolhido na página e uma conferência entram no ponto em que a execução parou, e salvar não a encerra — `test/e2e-debug.test.ts`
- testes: Incluir, tirar ou mover um passo mantém o ponto da execução — `test/debugging.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Execução de um passo por vez, com a edição ao vivo | `npm run build && xvfb-run -a npx vitest run test/debugging.test.ts test/e2e-debug.test.ts` | 1 |

## Scope

- src/main/automation.ts
- src/main/index.ts
- src/main/android/driver.ts
- src/main/browsers/embedded.ts
- src/renderer/src/debugging.ts
- src/renderer/src/DebugPanel.tsx
- src/renderer/src/TestBuilder.tsx
- src/renderer/src/building.ts
- README.md
- test/debugging.test.ts
- test/e2e-debug.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
