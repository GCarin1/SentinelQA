# Tasks — Change 0083-limites-do-que-o-agente-pode-fazer

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0083-limites-do-que-o-agente-pode-fazer` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Limites do agente
  Files: README.md, src/main/agent-limiter.ts, src/main/agents/focus.ts, src/main/android/agent.ts, src/main/android/driver.ts, src/main/automation.ts, src/main/browsers/embedded.ts, src/main/browsers/external.ts, src/main/browsers/port.ts, src/main/driver-scripts.ts, src/main/driver.ts, src/main/ide/tools.ts, src/main/index.ts, src/preload/index.ts, src/renderer/src/AgentPanel.tsx, src/renderer/src/App.tsx, src/renderer/src/settings/AgentLimitsBlock.tsx, src/renderer/src/styles/telas.css, src/renderer/src/unsaved.ts, src/shared/agent-limits.ts, src/shared/android.ts, src/shared/preferences.ts, src/shared/types.ts, test/agent-limits.test.ts, test/e2e-agent-limits.test.ts, test/e2e-android-limits.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/agent-limits.test.ts test/e2e-agent-limits.test.ts test/e2e-android-limits.test.ts
