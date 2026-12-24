# Dossier — 0076-temas-de-cores-e-tema-proprio-por-css

**Temas de cores e tema próprio por CSS** · lane product

**Why.** Temas de cores: padrões prontos, seguir o sistema e tema próprio por CSS

## What changed

- perfil: Quando o usuário escolhe um tema, o sistema deve mudar as cores do aplicativo na hora e abrir com elas na próxima vez.
- perfil: Quando o usuário edita um tema próprio, o sistema deve mostrar o resultado antes de salvar e avisar sobre texto com pouco contraste.
- perfil: Quando o usuário usa Ctrl+Alt+0, o sistema deve voltar ao tema Grafite, mesmo com a tela escondida por um CSS.
- perfil: Enquanto o tema acompanha o computador, o sistema deve trocar entre claro e escuro junto com ele.
- perfil: O sistema não deve buscar na internet nada que o CSS de um tema peça, nem mudar as cores do site testado.

## How it is known to work

- perfil: Todo tema pronto tem texto com contraste mínimo de 4,5 para 1 em todas as superfícies — `test/themes.test.ts`
- perfil: O tema muda na hora, vale na próxima abertura e acompanha o modo do computador — `test/e2e-themes.test.ts`
- perfil: Um tema próprio nasce pelas cores ou por CSS, avisa sobre texto ilegível e só é guardado ao salvar — `test/e2e-themes.test.ts`
- perfil: Um CSS que esconde tudo tem saída pelo teclado — `test/e2e-themes.test.ts`
- perfil: Os temas próprios vão no arquivo de perfil e somam aos do destino — `test/profile.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Temas prontos e cores em variáveis | `npx vitest run test/themes.test.ts` | 1 |
| 2. Página Aparência, tema próprio e perfil | `npm run build && xvfb-run -a npx vitest run test/e2e-themes.test.ts test/profile.test.ts` | 1 |

## Scope

- src/shared/themes.ts
- src/shared/types.ts
- src/renderer/src/theme.ts
- src/renderer/src/main.tsx
- src/renderer/src/App.tsx
- src/renderer/src/styles/base.css
- src/renderer/src/styles/componentes.css
- src/renderer/src/styles/telas.css
- src/main/index.ts
- test/themes.test.ts
- src/renderer/src/ThemeSettings.tsx
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/unsaved.ts
- src/main/profile.ts
- README.md
- test/e2e-themes.test.ts
- test/profile.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
