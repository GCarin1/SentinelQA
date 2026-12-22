# Tasks — Change 0042-analise-de-seguranca-passiva

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0042-analise-de-seguranca-passiva` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Regras de cabeçalhos, cookies, HTTPS, dados expostos e bibliotecas, com evidência mascarada
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**, package.json, package-lock.json
  Verify: npx vitest run test/security-rules.test.ts
- [ ] Aba Segurança no navegador, com achados que viram bug ou teste
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**
  Verify: xvfb-run -a npx vitest run test/e2e-security.test.ts
- [ ] Passo de segurança no aplicativo, no Chrome e no projeto exportado, e README
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-security-step.test.ts
