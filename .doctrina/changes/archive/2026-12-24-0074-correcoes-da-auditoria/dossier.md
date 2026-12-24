# Dossier — 0074-correcoes-da-auditoria

**Correções da auditoria** · lane product

**Why.** Correções da auditoria: depuração, registro do celular e defeitos achados pelo testador

## What changed

- base-de-conhecimento: Quando o usuário importa um texto em UTF-16 ou na codificação antiga do Windows, o sistema deve guardar os acentos corretos.
- base-de-conhecimento: Quando o usuário sai de uma especificação com alterações não salvas, o sistema deve pedir confirmação.
- modo-agente: O sistema não deve abrir um segundo agente por causa de um clique repetido em Iniciar agente.
- testes: Quando a pessoa fecha ou reinicia o aplicativo com algo por salvar, o sistema deve pedir confirmação antes.
- testes: Quando a pessoa sai da depuração enquanto o navegador ou o celular ainda abre, o sistema deve encerrá-la e liberar o que ela usava.
- testes: O sistema não deve incluir em uma exportação a senha ou o token escrito no endereço ou no corpo de um passo de API.

## How it is known to work

- aplicativo-android: Uma linha baixa de lista é acusada, a cortada pela borda não, e o rótulo dentro do campo vale como nome dele — `test/app-accessibility.test.ts`
- aplicativo-android: O registro detalhado do Firebase também desliga ao fim de um teste de aplicativo — `test/e2e-tags.test.ts`
- base-de-conhecimento: Um texto em UTF-8, UTF-16 ou Windows-1252 mantém os acentos — `test/text.test.ts`
- base-de-conhecimento: Uma especificação em edição só se perde depois da confirmação, e dois cliques em Salvar criam uma só — `test/e2e-audit.test.ts`
- modo-agente: Dois cliques seguidos iniciam um agente só — `test/e2e-audit.test.ts`
- testes: Fechar o aplicativo com um teste em edição pergunta antes, e cancelar mantém a edição — `test/e2e-audit.test.ts`
- testes: Sair da tela com o celular ainda conectando libera o celular — `test/e2e-android-tests.test.ts`
- testes: Senha e token no endereço, no formulário ou no JSON de um passo não saem com o teste — `test/data.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Fechamento com edição aberta, clique repetido e codificação dos textos | `npm run build && xvfb-run -a npx vitest run test/e2e-audit.test.ts test/text.test.ts` | 1 |
| 2. Depuração que ainda abre e registro do celular | `npm run build && xvfb-run -a npx vitest run test/e2e-android-tests.test.ts test/e2e-tags.test.ts` | 1 |
| 3. Senhas em passo de API, acessibilidade do aplicativo e motivos da captura | `npx vitest run test/data.test.ts test/app-accessibility.test.ts test/app-proxy.test.ts` | 1 |

## Scope

- src/renderer/src/unsaved.ts
- src/preload/index.ts
- src/shared/types.ts
- src/main/index.ts
- src/main/text.ts
- src/renderer/src/KnowledgePage.tsx
- test/e2e-audit.test.ts
- test/text.test.ts
- src/main/automation.ts
- src/renderer/src/debugging.ts
- src/main/android/tags.ts
- src/main/android/index.ts
- test/e2e-android-tests.test.ts
- test/e2e-tags.test.ts
- src/shared/data.ts
- src/shared/app-accessibility.ts
- src/main/android/proxy.ts
- test/data.test.ts
- test/app-accessibility.test.ts
- test/app-proxy.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
