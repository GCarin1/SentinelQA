# Dossier — 0042-analise-de-seguranca-passiva

**Análise de segurança passiva** · lane product

**Why.** Análise passiva de segurança da página aberta no navegador e como passo de teste, com cada achado virando bug

## What changed

- no spec requirement changed

## How it is known to work

- seguranca: Cada regra encontra o problema em uma resposta com defeito e não o aponta em uma correta — `test/security-rules.test.ts`
- seguranca: Uma versão vulnerável de biblioteca é apontada com CVE e correção, e a corrigida não — `test/security-rules.test.ts`
- seguranca: Nenhum valor de cookie, token ou senha aparece nos achados — `test/security-rules.test.ts`
- seguranca: Um endereço local sem HTTPS não é tratado como falha de transporte — `test/security-rules.test.ts`
- seguranca: Analisar a página não gera nenhum pedido ao servidor dela — `test/e2e-security.test.ts`
- seguranca: Um achado vira bug com evidência mascarada e só depois da confirmação — `test/e2e-security.test.ts`
- seguranca: O passo falha no embutido e no Chrome com o mesmo problema, e passa quando ele é aceito com motivo — `test/e2e-security-step.test.ts`
- seguranca: No projeto exportado, a verificação falha e passa nas mesmas páginas — `test/e2e-security-step.test.ts`
- seguranca: Um problema aceito volta a derrubar o teste depois da validade — `test/security-rules.test.ts`
- seguranca: Um aceite não vale para outro servidor, outra página nem um problema mais grave — `test/security-rules.test.ts`
- seguranca: Nomes, respostas e scripts feitos para travar a análise terminam em poucos segundos — `test/security-rules.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Regras de cabeçalhos, cookies, HTTPS, dados expostos e bibliotecas, com evidência mascarada | `npx vitest run test/security-rules.test.ts` | 1 |
| 2. Aba Segurança no navegador, com achados que viram bug ou teste | `xvfb-run -a npx vitest run test/e2e-security.test.ts` | 2 |
| 3. Passo de segurança no aplicativo, no Chrome e no projeto exportado, e README | `xvfb-run -a npx vitest run test/e2e-security-step.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
- test/**
- package.json
- package-lock.json
- src/renderer/src/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
