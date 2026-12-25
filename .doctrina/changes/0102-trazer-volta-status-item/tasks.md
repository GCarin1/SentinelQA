# Tasks — Change 0102-trazer-volta-status-item

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0102-trazer-volta-status-item` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Ler o status nas duas ferramentas e guardar no bug
  Files: src/main/trackers.ts, src/main/store.ts, src/main/index.ts, src/shared/trackers.ts, src/shared/types.ts, src/preload/index.ts, test/trackers.test.ts, test/tracker-server.ts
  Verify: npx vitest run test/trackers.test.ts
- [x] Mostrar o status no bug e o aviso na página Bugs
  Files: src/renderer/src/BugsPage.tsx, src/renderer/src/BugDetail.tsx, test/e2e-data.test.ts
  Verify: npm run typecheck
