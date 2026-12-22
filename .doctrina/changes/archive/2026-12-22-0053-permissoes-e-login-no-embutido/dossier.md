# Dossier — 0053-permissoes-e-login-no-embutido

**Permissões e login no embutido** · lane product

**Why.** Quando a pessoa usa o navegador embutido, ele pede as permissões do site, deixa escolher o certificado e abre as janelas de login

## What changed

- navegador: Quando o site do navegador embutido pede localização, câmera, microfone, notificações ou outro recurso conhecido, o sistema deve perguntar à pessoa e valer a resposta para aquele site até o aplicativo fechar.
- navegador: Quando o servidor pede um certificado, o sistema deve mostrar os disponíveis e enviar só o que a pessoa escolher.
- navegador: Quando o site abre uma janela própria de login, o sistema deve abri-la com a sessão do site e com o endereço no título.
- navegador: O sistema não deve fazer perguntas do site enquanto um agente ou um teste conduz o navegador embutido.

## How it is known to work

- navegador: A permissão é pedida uma vez por site, com bloquear como escolha padrão — `test/e2e-consent.test.ts`
- navegador: O certificado escolhido vale para o mesmo servidor, e recusar não envia nenhum — `test/e2e-consent.test.ts`
- navegador: A janela de login devolve o resultado à página que a abriu e não alcança a ponte do aplicativo — `test/e2e-consent.test.ts`
- navegador: Com o agente conduzindo, o site recebe a recusa sem pergunta — `test/e2e-consent.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Permissões, certificado e janelas de login | `xvfb-run -a npx vitest run test/e2e-consent.test.ts` | 1 |

## Scope

- src/main/browsers/consent.ts
- src/main/browsers/embedded.ts
- test/e2e-consent.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
