# Tasks — Change 0008-exportar-bugs-jira-businessmap

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0008-exportar-bugs-jira-businessmap` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Conversão do relato e clientes do Jira, do Businessmap e do Obsidian
  Files: src/main/trackers.ts, src/main/exporter.ts, src/main/http.ts, src/main/vault.ts, src/main/store.ts, src/main/agents/api.ts, src/shared/**
  Verify: npx vitest run test/trackers.test.ts
- [x] Configuração dos destinos e envio pela interface
  Files: src/main/index.ts, src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
