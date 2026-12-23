# Dossier — 0069-acessibilidade-no-aplicativo-android

**Acessibilidade no aplicativo Android** · lane product

**Why.** Verificar a acessibilidade da tela do aplicativo Android, como já existe na web, e relatar cada problema como bug

## What changed

- aplicativo-android: Quando o usuário verifica a acessibilidade do aplicativo, o sistema deve listar por gravidade os problemas da tela aberta, mostrar cada elemento nela e permitir relatar um bug com a imagem.
- aplicativo-android: Se a imagem da tela não puder ser lida, então o sistema deve avisar que o contraste não foi medido.

## How it is known to work

- aplicativo-android: Um problema da tela é destacado no celular e vira bug com o que corrigir — `test/e2e-app-accessibility.test.ts`
- aplicativo-android: Nome, rótulo, área de toque na densidade do aparelho, nome repetido e contraste são conferidos sem acusar item cortado, desligado ou de outro aplicativo — `test/app-accessibility.test.ts`
- aplicativo-android: Uma tela protegida mostra o aviso e as outras regras continuam valendo — `test/e2e-app-accessibility.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Verificar a tela aberta do aplicativo, mostrar o elemento e relatar o bug | `npm run build && xvfb-run -a npx vitest run test/app-accessibility.test.ts test/e2e-app-accessibility.test.ts` | 1 |

## Scope

- src/shared/app-accessibility.ts
- src/main/android/index.ts
- src/main/index.ts
- src/renderer/src/AppAccessibility.tsx
- src/renderer/src/AccessibilityPanel.tsx
- src/renderer/src/AppPage.tsx
- README.md
- test/app-accessibility.test.ts
- test/e2e-app-accessibility.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
