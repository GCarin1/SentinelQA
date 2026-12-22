# Change 0036-ide-como-conexao-de-ia — IDE como conexão de IA

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** runtime (confident; signals: seletor) — opened anyway (--force)
- **Affects specs:** conectores-de-agente, ponte-ide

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

A IDE conectada vira uma opção no seletor de IA de todas as telas, inclusive no modo agente, com a possibilidade de usar só a IDE, sem CLI de terminal, e a página IDE com a fila de tarefas separada deixa de existir

## What

- O seletor de IA ganha o grupo **IDE**, ao lado de Claude, Cursor, chave de API e modelo local. Ele vale em todas as telas: relato de bug, bug salvo, modo agente, criação e correção de testes.
- Cada IDE conectada é uma opção do grupo: Cursor, VS Code, Claude Code ou outro programa que aceite MCP. O modelo é o que a pessoa escolheu no chat da IDE: o protocolo não informa ao aplicativo a lista de modelos dela.
- O agente da IDE fica à escuta por duas ferramentas novas do servidor MCP: uma espera o próximo pedido do aplicativo, por até 45 segundos por chamada, e a outra devolve a resposta. A escuta termina depois de 5 minutos sem pedido, para não gastar a cota da pessoa.
- Sem ninguém à escuta, o aplicativo abre a IDE com o texto que inicia a escuta já no chat, e o pedido espera. A pessoa confirma na IDE. O pedido em espera mostra em que ponto está e pode ser cancelado.
- No modo agente, a IDE decide os passos e o SentinelQA conduz o navegador, com rodadas, limite, orientação e conclusão iguais aos das outras IAs.
- Configurações, seção IA, ganha as IDEs, com conectar, desconectar, estado e a configuração para copiar, e a opção **Usar só a IDE**: as outras conexões saem dos seletores e o aplicativo não abre programa de terminal nenhum.
- O seletor mostra também as conexões que ainda não estão prontas, desabilitadas e com o motivo, para a pessoa saber que elas existem.
- A página IDE e a fila de tarefas saem. Pedido livre passa a ser feito no modo agente, e reescrever um bug, em Organizar com IA.

## Scope boundaries

- As ferramentas que a IDE já usa por conta própria, como abrir o navegador, salvar teste e criar bug, continuam iguais.
- O recurso "sampling" do MCP fica de fora: foi descontinuado no protocolo e só funciona com uma conversa em andamento.
- O aplicativo não lista nem troca os modelos da IDE e não envia nada pelo chat sem a confirmação da pessoa.
- Tarefas antigas da fila não são convertidas: deixam de aparecer, e o arquivo do banco não as apaga.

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

<!-- doctrina:applied-deltas specs/conectores-de-agente/delta.md=9b2b9ff1,3d3df789,0db2ea77,bbe0a647,ef198be0,8fe420bd,3bfb90f1,59d2a387,c1a38ad1,6093ff13,d90b5a5b specs/ponte-ide/delta.md=23c3786c,0667db75,adf750a8,1885e3ff,d34184f3,569a1477,d9389cd2,dc738952,1a7066a7,d90b5a5b -->
