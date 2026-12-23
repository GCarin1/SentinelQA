# Tasks — Change 0058-relatar-bug-partir-aplicativo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0058-relatar-bug-partir-aplicativo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Evidência de aplicativo: dados, texto, mascaramento, passos e registro do fechamento
  Files: src/shared/types.ts, src/shared/markdown.ts, src/shared/mask.ts, src/shared/bug-list.ts, src/shared/bug-groups.ts, src/shared/test-bug.ts, src/shared/app-bug.ts, src/shared/android.ts, test/app-bug.test.ts
  Verify: npx vitest run test/app-bug.test.ts test/report.test.ts test/test-bug.test.ts test/bug-list.test.ts
- [x] Captura no celular, última tela, aviso de fechamento e bug criado pelo agente
  Files: src/main/android/**, src/main/automation.ts, src/main/index.ts, src/preload/index.ts, src/shared/types.ts, test/fake-android.ts, test/e2e-android-agent.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-android-agent.test.ts
- [x] Telas de relato, detalhe do bug, reteste no aplicativo e README
  Files: src/renderer/src/**, src/main/index.ts, test/e2e-app-bug.test.ts, test/e2e-android-tests.test.ts, README.md
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-app-bug.test.ts test/e2e-android-tests.test.ts
- [x] Revisão adversarial de privacidade por outro modelo, com os achados resolvidos em findings.md
  Files: .doctrina/changes/0058-relatar-bug-partir-aplicativo/findings.md, src/**, test/**
  Verify: npx vitest run test/app-bug.test.ts
