# Dossier — 0056-gravar-reexecutar-testes-aplicativo

**Gravar e reexecutar testes em aplicativo Android** · lane product

**Why.** Gravar e reexecutar testes em aplicativo Android

## What changed

- aplicativo-android: Quando a pessoa grava no aplicativo, o sistema deve abri-lo do começo e transformar cada toque, toque longo, texto e verificação em um passo, sem IA.
- aplicativo-android: Quando a pessoa rola a tela durante a gravação e usa um elemento em seguida, o sistema deve gravar a rolagem até esse elemento.
- aplicativo-android: Quando o toque gravado não tem um elemento que o identifique, o sistema deve gravar a posição e avisar que ela pode falhar em outro aparelho.
- aplicativo-android: Quando um teste de aplicativo é executado, o sistema deve abrir o aplicativo do começo no aparelho conectado e repetir os passos sem chamar um modelo.
- aplicativo-android: Quando o aplicativo fecha sozinho ou para de responder durante um passo, o sistema deve dizer isso no motivo da falha.
- aplicativo-android: Quando não há aparelho para os testes de aplicativo de um grupo, o sistema deve informar quantos não foram executados, sem contá-los como falha.
- aplicativo-android: O sistema não deve limpar os dados do aplicativo antes de um teste ou de uma gravação sem que a pessoa ligue essa opção.
- aplicativo-android: O sistema não deve aceitar toques da pessoa na imagem do celular enquanto um teste o usa.
- aplicativo-android: O sistema não deve mostrar, nos passos gravados, a senha digitada em um campo de senha.
- testes: Quando o teste é de aplicativo, o sistema deve exportá-lo só em Gherkin e mostrar o aparelho no lugar do navegador.
- testes: O sistema não deve salvar um teste que mistura passos de site e de aplicativo.

## How it is known to work

- aplicativo-android: A gravação vira um teste em Gherkin que passa ao ser executado sem IA — `test/e2e-android-tests.test.ts`
- aplicativo-android: O passo acha o elemento pelo identificador, pela descrição, pelo texto ou pela dica, e rola a tela até ele quando preciso — `test/android-driver.test.ts`
- aplicativo-android: Um toque sem elemento é gravado pela posição, com aviso — `test/android-driver.test.ts`
- aplicativo-android: O fechamento do aplicativo aparece como motivo da falha do passo — `test/android-driver.test.ts`
- aplicativo-android: Sem aparelho, o grupo informa os testes de aplicativo que não rodaram e executa os outros — `test/e2e-android-tests.test.ts`
- aplicativo-android: Os dados do aplicativo só são limpos com a opção ligada — `test/e2e-android-tests.test.ts`
- aplicativo-android: A senha gravada não aparece nos passos e fica fora da exportação — `test/e2e-android-tests.test.ts`
- testes: Um teste de aplicativo é exportado sem arquivo Playwright, e passos de site e de aplicativo não se misturam — `test/app-steps.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Passos e localizadores de aplicativo | `npx vitest run test/app-steps.test.ts` | 1 |
| 2. Motor no celular, reserva do aparelho e execução em grupo | `npx vitest run test/android-driver.test.ts` | 1 |
| 3. Gravação e telas | `npm run build && xvfb-run -a npx vitest run test/e2e-android-tests.test.ts` | 1 |

## Scope

- src/shared/steps.ts
- src/shared/locators.ts
- src/shared/android.ts
- src/shared/editing.ts
- src/main/android/driver.ts
- src/main/android/port.ts
- src/main/automation.ts
- src/main/android/capture.ts
- src/main/recorder.ts
- src/renderer/src/AppPage.tsx

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
