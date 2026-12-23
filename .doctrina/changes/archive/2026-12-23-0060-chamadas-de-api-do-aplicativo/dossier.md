# Dossier — 0060-chamadas-de-api-do-aplicativo

**Chamadas de API do aplicativo** · lane product

**Why.** Ver as chamadas de API do aplicativo Android

## What changed

- no spec requirement changed

## How it is known to work

- apis-do-aplicativo: Uma chamada HTTPS a um endereço escolhido aparece com corpo e resposta, e chega igual ao servidor — `test/app-proxy.test.ts`
- apis-do-aplicativo: Um endereço não escolhido passa sem ser aberto: o certificado que o aplicativo recebe é o do servidor — `test/app-proxy.test.ts`
- apis-do-aplicativo: Um aplicativo que recusa o certificado aparece como não lido, com o motivo — `test/app-proxy.test.ts`
- apis-do-aplicativo: A rede do celular volta ao valor anterior ao desligar, e depois de uma queda, na próxima conexão — `test/e2e-app-api.test.ts`
- apis-do-aplicativo: A chave não aparece em arquivo, exportação nem registro — `test/app-proxy.test.ts`
- apis-do-aplicativo: O proxy recusa conexões de outro endereço que não o do próprio computador — `test/app-proxy.test.ts`
- apis-do-aplicativo: Um servidor com certificado inválido gera um erro visível na lista — `test/app-proxy.test.ts`
- apis-do-aplicativo: O bug leva só as chamadas escolhidas, mascaradas na exportação e no pedido à IA — `test/e2e-app-api.test.ts`
- apis-do-aplicativo: A lista guarda no máximo 500 chamadas e corta corpos grandes com aviso — `test/app-proxy.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Certificado no sistema do emulador, conferido em um aplicativo sem alteração, e a decisão do proxy registrada em ADR | `npx vitest run test/app-proxy.test.ts` | 1 |
| 2. Proxy local: endereços escolhidos, leitura, repasse, limites e chave no cofre | `npx vitest run test/app-proxy.test.ts` | 1 |
| 3. Rede do celular com devolução garantida, lista de chamadas, escolha no bug e README | `npm run build && xvfb-run -a npx vitest run test/e2e-app-api.test.ts` | 1 |
| 4. Revisão adversarial de segurança por outro modelo, com os achados resolvidos em findings.md | `npx vitest run test/app-proxy.test.ts` | 1 |

## Scope

- src/main/android/**
- .doctrina/decisions/**
- test/**
- src/shared/**
- test/app-proxy.test.ts
- src/main/**
- src/preload/index.ts
- src/renderer/src/**
- README.md
- .doctrina/changes/0060-chamadas-de-api-do-aplicativo/findings.md
- src/**

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-23 (Risk: high) — apis-do-aplicativo

## Cost

- not measured
