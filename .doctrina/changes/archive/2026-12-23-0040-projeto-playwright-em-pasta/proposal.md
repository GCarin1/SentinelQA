# Change 0040-projeto-playwright-em-pasta — Projeto Playwright em pasta

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** projeto-de-testes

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

Os testes vivem em uma pasta que é um projeto Playwright completo e executável, organizada em roteiros, telas, fluxos, base comum e dados, e o repositório é a origem do que o aplicativo mostra

## What

Base: ISTQB CTAL-TAE v2.0, seções 3.1.3 e 5.1.2 (camadas e gestão de configuração dos testes) e a documentação do Playwright sobre configuração, login por projeto de setup e fixtures.

**A pasta.** O projeto é uma pasta que roda com `npx playwright test`, sem o SentinelQA:

- `tests/`: roteiros por funcionalidade. Só chamam telas e fluxos.
- `pages/`: telas e localizadores. `flows/`: fluxos.
- `core/`: base comum, sem nada do sistema testado.
- `data/`: exemplos e ambientes, sem senhas. `features/`: os mesmos testes em Gherkin.
- `playwright.config.ts`, `package.json`, `tsconfig.json`, `.env.example`, `.gitignore` e README.
- `.sentinelqa/`: o conteúdo estruturado de cada teste, tela, fluxo e suíte, um arquivo por item, com identidade própria. É dele que o aplicativo lê.

**Origem.** Com um projeto aberto, os testes exibidos são os da pasta. Salvar no aplicativo grava o arquivo estruturado e o código. Quando a pasta muda por fora, a lista acompanha. Execuções, capturas e vídeos ficam no computador e não vão para a pasta.

**Edição à mão.** Se alguém altera um código gerado, o aplicativo marca o teste como editado fora e não o sobrescreve. A pessoa escolhe entre manter o código, que sai da edição visual, e gerar de novo, com cópia do que havia.

**Senhas.** Uma senha escrita em um passo vira o nome de um dado. O valor fica no cofre do Windows, e o projeto recebe só o nome em `.env.example`.

Decisão registrada na ADR 0012.

## Scope boundaries

- Quem não cria um projeto continua usando os testes como hoje.
- Criar um projeto a partir dos testes atuais copia, não move, e pede confirmação da pasta.
- Uma alteração feita no código não volta para os blocos: ler TypeScript qualquer não é confiável.
- Arquivos que o SentinelQA não gerou nunca são alterados. As exceções são os que ele cria na raiz, só na criação do projeto.
- O workflow do GitHub Actions para o repositório da pessoa é opcional e vem desligado.
- O aplicativo executa os testes com o motor dele. Rodar o Playwright instalado na máquina fica de fora.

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

<!-- doctrina:applied-deltas specs/projeto-de-testes/delta.md=text:ab6bc39f -->
