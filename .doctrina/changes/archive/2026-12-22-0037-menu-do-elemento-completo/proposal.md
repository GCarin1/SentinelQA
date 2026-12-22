# Change 0037-menu-do-elemento-completo — Menu do elemento completo

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product (confident; signals: criar)
- **Affects specs:** captura-de-bugs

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

Menu do elemento: verificar a acessibilidade só dele, simular falha na API que ele aciona, criar um teste a partir dele e ver medidas e estilos

## What

O menu do botão direito no elemento ganha quatro ações:

- **Verificar acessibilidade:** verifica só o elemento e o que está dentro dele. O resultado abre no painel Acessibilidade, com o nome do elemento, e cada problema vira bug como hoje.
- **Simular falha na API:** usa as chamadas já capturadas do elemento. Sem captura, pede o clique da pessoa primeiro. Ela escolhe a chamada e a falha (erro do servidor, sem resposta, lenta ou acesso negado), clica de novo no elemento e vê como a tela reage. A simulação aparece acima do site com a opção de voltar às respostas reais.
- **Criar teste a partir dele:** abre a edição de um teste com os passos abrir a página, ver o elemento e a ação dele: clicar em botão e link, preencher em campo, selecionar em lista. Nada é executado nem salvo antes da confirmação.
- **Ver medidas e estilos:** painel com tamanho, posição, margem, borda, preenchimento, fonte, cores e contraste do texto em relação ao fundo, com copiar e relatar bug com esses valores.

## Scope boundaries

- O aplicativo continua sem clicar no elemento por conta própria.
- Em um quadro (iframe), Simular falha fica desabilitada, como a captura de APIs.
- O contraste só é calculado com cor de fundo sólida. Sobre imagem ou degradê, o painel diz que não dá para calcular.
- O menu continua fora de gravação, teste e agente em andamento.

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=7e0d120b,fb22c949,0ad9a957,a4ecc8ad,5c81f68c,330f7896,bcc81027,25702375,d90b5a5b -->
