# Change 0038-telas-de-bugs-e-testes — Telas de bugs e testes

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** captura-de-bugs, testes, modo-agente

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

Telas de Bugs e Testes reorganizadas conforme a pesquisa de mercado e a análise de UX, com os bugs do agente no front trazendo a imagem do elemento com defeito

## What

Base: pesquisa em 17 produtos de QA e de bugs e análise de UX das telas atuais. O mais comum é a lista ser a área principal, com filtros no topo, seleção em massa e o detalhe abrindo ao lado sob demanda. Para testes, todos os 6 produtos pesquisados usam pastas com lista.

**Bugs e Testes, com a mesma estrutura**

- A lista ocupa a largura toda. Um clique abre o detalhe à direita, e Fechar ou Esc devolve a largura e o foco à linha. Alt com as setas passa de um item a outro.
- Filtros em uma linha no topo, com contagem. Caixas de seleção sempre visíveis, Shift para um intervalo e Ctrl+A para todos os listados. Com itens marcados, a linha de filtros dá lugar às ações em lote.

**Bugs**

- Cada linha mostra a miniatura da captura ou, em bug de API, o método e o status, além de título, severidade, status, origem, página ou API e idade. Os parâmetros do endereço não aparecem.
- Abre em Pendentes, do mais grave para o menos grave e do mais novo para o mais antigo, sem grupos. Agrupar por severidade, execução, página ou data é opcional e fica lembrado. Há filtros de origem e de tipo, tela ou API.
- O detalhe abre para leitura, com captura grande, descrição, API e dados técnicos recolhidos. **Editar** troca a descrição pelo formulário, com a IA e o Salvar sempre à vista.
- Em lote: status, severidade, exportar e excluir.
- **Novo** sai quando a pessoa abre o bug ou usa Marcar como vistos. O número na barra lateral passa a ser a fila do que falta ver.
- Sem teste ligado, o botão do reteste passa a se chamar **Abrir página**.

**Bugs do agente**

- No defeito de tela, o agente aponta o elemento, e o bug guarda a página com o elemento contornado e a imagem só dele. Vale para o agente do aplicativo e para o da IDE, no navegador embutido e nos externos. Bug de API continua com a chamada.
- O fim do agente ganha **Ver os bugs**, que abre a lista filtrada por aquela execução.

**Testes**

- Pastas como grupos, com Executar em cada uma. Dentro da pasta: falhou, instável, não executado e passou. Cada linha traz o resultado, as últimas execuções e os bugs ligados.
- As opções de execução ficam em um botão com o resumo do que está escolhido, sem empurrar a lista.
- Em lote: executar, mover de pasta, etiquetar, exportar e excluir.

## Scope boundaries

- Quadro kanban, responsável, menções e visões compartilhadas ficam de fora: servem a equipes, e o aplicativo é de uma pessoa.
- Bugs do agente já salvos não ganham a imagem do elemento: ela só existe no momento do defeito.
- O status continua mudando só por ação da pessoa.
- Nenhuma função atual sai: o que deixar de ficar à vista vai para Mais, Exportar ou Editar.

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=e569a2e7,42f492ad,cd5f0312,b50ca9fd,2f4e4fec,91de0012,8643b98d,bbfaf981,d2c40804,1c04d0fe,8e9bc540,d90b5a5b specs/modo-agente/delta.md=6b0c13b4,8856ac7d,d90b5a5b specs/testes/delta.md=48b3666e,1ad49d86,5946bcf7,55a53281,74d0a16b,d90b5a5b -->
