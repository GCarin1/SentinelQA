# Change 0039-construcao-de-testes-sem-codigo — Construção de testes sem código

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** testes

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

O QA constrói testes automatizados sem código: telas com elementos nomeados, fluxos reutilizáveis, dados e suítes, seguindo as camadas do ISTQB CTAL-TAE e os localizadores recomendados pelo Playwright

## What

Base: ISTQB CTAL-TAE v2.0, seções 3.1.3, 3.1.5 e 4.3.1 (três camadas, page object, fluxo, nomes e estrutura comuns, nada fixo no código) e as boas práticas do Playwright (localizar pelo que a pessoa vê).

**Telas e elementos.** Cada tela do sistema testado tem nome, endereço e elementos com nome. Os testes apontam para o elemento, não para o seletor: quando a tela muda, corrige-se em um lugar. Gravar, relatar e o agente reconhecem os elementos já guardados.

**Localizadores.** O aplicativo guarda papel e nome acessível, rótulo, texto e identificador de teste, nessa ordem, e o CSS só como último recurso. A tela mostra se o localizador é firme ou frágil e por quê.

**Construtor.** O teste é montado em blocos: tela, elemento, ação e valor, além de conferências, fluxos e tabela de exemplos. Dá para gravar um trecho no meio do teste e testar um elemento na página aberta. O Gherkin acompanha a edição, e o código só aparece quando pedido.

**Fluxos.** Os métodos de hoje passam a se chamar fluxos e podem usar os elementos das telas.

**Suítes.** Uma suíte tem nome, objetivo (fumaça, regressão ou outro) e as etiquetas que a formam. Dá para executar e agendar a suíte.

## Scope boundaries

- Os testes salvos continuam funcionando sem conversão. O aplicativo propõe agrupar os elementos deles em telas, e nada muda sem confirmação.
- Nenhuma ação de passo sai, e nenhum teste é apagado.
- O nome métodos deixa de aparecer na interface. Os dados guardados e o perfil exportado continuam aceitos.
- Não há editor de código: quem quer programar usa o projeto da mudança 0040.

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

<!-- doctrina:applied-deltas specs/testes/delta.md=d90b5a5b,e2a5a524,f1a3cd10,6ac8e327,2ad9baf2,e76f6ed6,d892adf5,157f0649,9b77f8af,c5e51758,bc5847d0,5797e35d,1872597a,b8509627,59fea166,10f79160,c41bf3ba,5ad5adba,e1bbc634,289cbf88,770893fc,9b170e9f -->
