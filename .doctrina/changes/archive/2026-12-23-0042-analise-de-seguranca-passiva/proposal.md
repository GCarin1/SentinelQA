# Change 0042-analise-de-seguranca-passiva — Análise de segurança passiva

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** seguranca

<!--
Optional, and usually absent. The closing docs gate reads COMMAND and FLAG
names out of the prose below and asks for documentation when it finds any.
It cannot tell a change from a mention: explaining an effect, or writing a
Scope boundaries line about what this deliberately does NOT touch, names
things just as loudly as changing them would.

When that happens, say so on the record instead of forcing the close:

- **Documented surface:** n/a — names two commands to explain an effect; alters neither

`none` reads the same as `n/a`, and a BARE one silences nothing — the
reason is the declaration.
-->

## Why

Análise passiva de segurança da página aberta no navegador e como passo de teste, com cada achado virando bug

## What

Base: a varredura passiva do OWASP ZAP, as recomendações do OWASP Secure Headers Project e a base de bibliotecas vulneráveis do Retire.js.

**Só leitura.** A análise usa o que a página já carregou no navegador: respostas, cookies, endereço, armazenamento e scripts. Não faz pedidos ao site, não preenche campos e não envia ataques. Decisão registrada na ADR 0014.

**O que confere.**

- HTTPS, conteúdo misto e formulário enviado sem HTTPS.
- Cabeçalhos: HSTS, CSP e suas brechas, proteção contra quadros, `nosniff`, Referrer-Policy e CORS aberto com credenciais.
- Cookies de sessão sem Secure, sem HttpOnly ou com SameSite=None. A falta de SameSite não é apontada: os navegadores atuais já usam Lax.
- Token, senha ou dado pessoal no endereço, e token guardado no armazenamento do navegador.
- Bibliotecas JavaScript com falha publicada, com o CVE e a versão que corrige.
- Versão do servidor e detalhe interno de erro expostos na resposta.

**Onde aparece.** Uma aba **Segurança** ao lado de Acessibilidade, e o passo de teste **a página não tem problema de segurança**, com gravidade mínima e problemas conhecidos aceitos com motivo. Cada achado explica o risco, a evidência mascarada, como corrigir e a referência CWE, e vira bug ou teste com um clique. No projeto Playwright, a verificação vai em `core/`.

## Scope boundaries

- Varredura ativa fica de fora. Se vier, será outra mudança, só para ambientes liberados pela pessoa.
- A análise não prova que o site é seguro, e a tela e o README dizem isso.
- Uma biblioteca empacotada sem sinal de versão pode não ser reconhecida.
- A base de bibliotecas vai no instalador e se atualiza com o aplicativo: nada sobre o site visitado é enviado para fora.
- A verificação do projeto exportado cobre cabeçalhos, cookies, HTTPS e endereço. As bibliotecas são conferidas pelo aplicativo.

## Verification

<!--
How you will know the change is correctly applied. Use checkboxes: every
box here is a claim that must be PROVEN before the change is done.
`doctrina change archive` refuses to archive while any box below is
unchecked (pass --force to archive anyway and record the gap). Distinguish
"task marked done" from "verification passed" — link the evidence.
-->

- [x] Automated checks pass (`doctrina verify`, or the project's typecheck/test/build).
- [x] Each criterion this change writes cites the proof that exists — a test, a signed-off [manual] check — or stays [unverified] in a spec that declares `Implementation: planned — <why>` (`doctrina coverage`).

## Open questions

<!-- List unresolved decisions. Empty if none. -->

<!-- doctrina:applied-deltas specs/seguranca/delta.md=text:13c85a6d -->
