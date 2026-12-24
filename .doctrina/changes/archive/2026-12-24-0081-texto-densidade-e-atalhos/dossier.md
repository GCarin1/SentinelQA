# Dossier — 0081-texto-densidade-e-atalhos

**Texto, densidade e atalhos** · lane product

**Why.** Escolher o tamanho do texto e a densidade das listas, e ver e trocar os atalhos de teclado

## What changed

- perfil: O sistema deve permitir que o usuário escolha o tamanho do texto e a densidade das listas.
- perfil: O sistema deve permitir que o usuário veja e troque as teclas de atalho e volte às de fábrica.
- perfil: Quando a janela não comporta o tamanho de texto escolhido, o sistema deve usar o maior que cabe.
- perfil: Quando o usuário escolhe uma tecla que já está em uso, o sistema deve dizer por quem e pedir confirmação antes de trocar.
- perfil: O sistema não deve aceitar como atalho uma tecla reservada ao sistema ou à escrita.
- perfil: O sistema não deve mudar o tamanho do site testado nem gravar um atalho do aplicativo como passo.

## How it is known to work

- perfil: O site fica no lugar e no tamanho dele em cada tamanho de texto, e o clique acerta — `test/e2e-comfort.test.ts`
- perfil: Trocar uma tecla recusa a reservada, avisa do conflito, vale na hora e volta ao padrão — `test/e2e-comfort.test.ts`
- perfil: Uma tecla inválida, repetida ou de uma ação que não existe é ignorada — `test/shortcuts.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Tamanho do texto, densidade e atalhos | `npm run build && xvfb-run -a npx vitest run test/shortcuts.test.ts test/e2e-comfort.test.ts` | 1 |

## Scope

- README.md
- src/main/browsers/embedded.ts
- src/main/index.ts
- src/preload/index.ts
- src/renderer/src/App.tsx
- src/renderer/src/BrowserPage.tsx
- src/renderer/src/BugDetail.tsx
- src/renderer/src/BugsPage.tsx
- src/renderer/src/CoveragePage.tsx
- src/renderer/src/DebugPanel.tsx
- src/renderer/src/ImageEditor.tsx
- src/renderer/src/ScreensPage.tsx
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/ShortcutsPanel.tsx
- src/renderer/src/TestBuilder.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/TestsPage.tsx
- src/renderer/src/settings/ShortcutsBlock.tsx
- src/renderer/src/settings/TextBlock.tsx
- src/renderer/src/shortcuts.ts
- src/renderer/src/styles/telas.css
- src/renderer/src/ui/Dialog.tsx
- src/renderer/src/ui/list.ts
- src/shared/preferences.ts
- src/shared/shortcuts.ts
- src/shared/text-size.ts
- src/shared/types.ts
- test/e2e-comfort.test.ts
- test/shortcuts.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
