# Change 0041-versionamento-e-linhagem — Versionamento e linhagem

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** versionamento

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

Interface de versionamento ligada ao Git do projeto: branch atual, de qual nasceu, o que falta enviar e receber, mudanças em linguagem de QA, conflitos e linhagem de branches e testes

## What

**Git da pessoa.** O aplicativo usa o Git instalado no Windows. O login no GitHub é o do Git Credential Manager, que abre no navegador: o SentinelQA não pede, não lê e não guarda token. Sem Git, um botão o instala com confirmação. Decisão registrada na ADR 0013.

**Onde estou.** A branch atual fica sempre à vista, com a de origem, a que recebe as mudanças e quantos commits há para enviar e para receber.

**O que mudou.** As mudanças aparecem por teste, tela, fluxo e dado, em linguagem de QA, com antes e depois em Gherkin. Arquivos fora do SentinelQA aparecem com o próprio nome.

**Ações.** Salvar versão (commit) com os itens escolhidos e mensagem sugerida, enviar, receber, criar branch, trocar de branch e abrir o pull request no navegador. Publicar em um repositório novo abre a página do GitHub preenchida, e a pessoa cola o endereço.

**Conflito.** É resolvido item a item: a minha versão, a que chegou ou, em um teste, passo a passo. Cancelar devolve tudo como estava.

**Linhagem das branches.** Um desenho mostra qual branch nasceu de qual, onde a pessoa está e a distância entre elas. O Git não guarda a origem de uma branch. O SentinelQA registra a das que cria, no `.git/config` local. As demais são calculadas pelo ancestral comum e marcadas como prováveis, e a pessoa pode corrigir.

**Linhagem do teste.** Versões com autor e data, comparação entre duas versões, restaurar uma versão antiga como mudança nova, branches em que o teste difere, teste de que foi copiado, regras que cobre e bugs ligados.

## Scope boundaries

- O aplicativo não faz push forçado, rebase, reset nem apaga branch remota.
- Criar e aprovar o pull request acontece no GitHub, no navegador.
- Só uma pasta por vez. Submódulos, LFS e vários remotos ficam de fora: o aplicativo mostra o que não sabe tratar e não mexe.
- Outros servidores Git funcionam para enviar e receber. A página de pull request só é aberta no GitHub.
- A capacidade é declarada de risco alto: ela publica conteúdo e pode perder trabalho se errar.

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

<!-- doctrina:applied-deltas specs/versionamento/delta.md=text:eb74f17d -->
