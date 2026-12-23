# Dossier — 0059-emulador-android-proprio

**Emulador Android próprio** · lane product

**Why.** O dono do produto pediu um emulador dentro do aplicativo, para testar um APK sem ter um celular por perto.

## What changed

- aplicativo-android: Quando a pessoa pede o emulador, o sistema deve baixar a versão oficial do Google, conferi-la antes do uso e continuar um download interrompido de onde parou.
- aplicativo-android: Quando a pessoa liga o emulador, o sistema deve esperar o Android dele responder e mostrar a tela como a de um celular.
- aplicativo-android: Quando falta a virtualização do Windows, o sistema deve avisar antes de baixar o arquivo maior e mostrar como ligá-la.
- aplicativo-android: Quando a pessoa remove o emulador, o sistema deve apagar tudo o que ele ocupa no disco, depois de confirmar.
- aplicativo-android: Quando o SentinelQA fecha, o sistema deve desligar o emulador que ele abriu.
- aplicativo-android: O sistema não deve começar o download do emulador sem espaço livre suficiente no disco.

## How it is known to work

- aplicativo-android: O emulador é baixado, conferido, instalado e removido por inteiro, e um arquivo diferente do oficial é descartado — `test/emulator.test.ts`
- aplicativo-android: Um download interrompido continua de onde parou — `test/emulator.test.ts`
- aplicativo-android: A falta de virtualização ou de espaço aparece antes do arquivo maior, com a orientação — `test/emulator.test.ts`
- aplicativo-android: O emulador liga, abre a tela sozinho, desliga pelo menu e fecha com o SentinelQA — `test/e2e-emulator.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Baixar, conferir, extrair, retomar e remover o emulador | `npx vitest run test/emulator.test.ts` | 1 |
| 2. Ligar, usar e desligar na página Aplicativo, com a orientação da virtualização e o README | `npm run build && xvfb-run -a npx vitest run test/e2e-emulator.test.ts test/e2e-android.test.ts` | 1 |

## Scope

- src/main/android/package.ts
- src/main/android/emulator.ts
- test/emulator.test.ts
- src/main/android/**
- src/main/index.ts
- src/preload/index.ts
- src/shared/**
- src/renderer/src/**
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
