# Tasks — Change 0060-chamadas-de-api-do-aplicativo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0060-chamadas-de-api-do-aplicativo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Certificado no sistema do emulador, conferido em um aplicativo sem alteração, e a decisão do proxy registrada em ADR
  Files: src/main/android/**, .doctrina/decisions/**, test/**
  Verify: npx vitest run test/app-proxy.test.ts
- [x] Proxy local: endereços escolhidos, leitura, repasse, limites e chave no cofre
  Files: src/main/android/**, src/shared/**, test/app-proxy.test.ts
  Verify: npx vitest run test/app-proxy.test.ts
- [x] Rede do celular com devolução garantida, lista de chamadas, escolha no bug e README
  Files: src/main/**, src/preload/index.ts, src/shared/**, src/renderer/src/**, test/**, README.md
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-app-api.test.ts
- [x] Revisão adversarial de segurança por outro modelo, com os achados resolvidos em findings.md
  Files: .doctrina/changes/0060-chamadas-de-api-do-aplicativo/findings.md, src/**, test/**
  Verify: npx vitest run test/app-proxy.test.ts
