# Dossier — 0055-aplicativo-android-aparelho-inspecao-e-mapa

**Aplicativo Android: aparelho, inspeção e mapa** · lane product

**Why.** Testar aplicativos Android: conectar um celular, instalar o APK, usar a tela espelhada, inspecionar elementos e mapear as telas enquanto a pessoa navega

## What changed

- no spec requirement changed

## How it is known to work

- aplicativo-android: A página orienta a conectar e autorizar, e conecta sozinha — `test/e2e-android.test.ts`
- aplicativo-android: Um arquivo de ferramenta diferente do oficial é descartado — `test/android.test.ts`
- aplicativo-android: O APK é instalado e aberto, e a desinstalação de uma versão incompatível exige confirmação — `test/e2e-android.test.ts`
- aplicativo-android: Toque, toque longo, rolagem e texto com acentos chegam ao celular na posição certa — `test/e2e-android.test.ts`
- aplicativo-android: A inspeção mostra e copia os dados do elemento, com mouse e teclado, sem tocar no aplicativo — `test/e2e-android.test.ts`
- aplicativo-android: O localizador preferido é o identificador, depois a descrição e o texto únicos, e o de posição é marcado como frágil — `test/android.test.ts`
- aplicativo-android: Cada tela nova entra na lista e na pasta durante a navegação, sem repetir a tela ao voltar nem ao rolar — `test/e2e-android.test.ts`
- aplicativo-android: O texto digitado e outros aplicativos ficam fora do mapa — `test/e2e-android.test.ts`
- aplicativo-android: O mapa é retomado quando o cabo volta — `test/e2e-android.test.ts`
- aplicativo-android: Fechar o aplicativo encerra o auxiliar no celular — `test/e2e-android.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Conexão, espelho, inspeção e mapa | `npx vitest run test/android.test.ts` | 1 |
| 2. Página Aplicativo | `npm run build && xvfb-run -a npx vitest run test/e2e-android.test.ts` | 1 |

## Scope

- src/main/android/index.ts
- src/main/android/adb.ts
- src/main/android/helper.ts
- src/main/android/apk.ts
- src/shared/android.ts
- src/renderer/src/AppPage.tsx
- src/renderer/src/DeviceMirror.tsx
- src/renderer/src/MapPanel.tsx
- test/e2e-android.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
