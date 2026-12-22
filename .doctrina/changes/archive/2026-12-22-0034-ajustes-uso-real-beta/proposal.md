# Change 0034-ajustes-uso-real-beta — Ajustes do uso real do beta 13

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
- **Affects specs:** testes, navegador, modo-agente, ponte-ide, distribuicao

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

O uso real do beta 13 mostrou falhas que os testes não pegavam:

- Um login gravado falha na reexecução: a gravação deixa a pessoa dentro do sistema, e o teste procura o campo de login numa página que já entrou.
- CPF e CNPJ digitados aparecem no Gherkin e no código, inclusive em seletores com o documento no id.
- A edição de passos não tem saída clara, e um teste no navegador embutido roda sem a pessoa ver.
- Chamadas que responderam 200 aparecem como falha quando a página não lê o resto da resposta.
- O agente usa sempre a IA de Configurações, e a exploração não mostra quanto falta nem como termina.
- Uma tarefa da IDE é pega por qualquer IDE conectada.
- A atualização nunca aparece a partir do beta 9: o atualizador usa a primeira release da lista do GitHub, que põe beta.9 antes de beta.13.

## What

- Seletores: ids e rótulos com partes geradas saem da frente; o motor aceita o único alcançável entre vários e diz por que não achou.
- Sessão por teste: automática (limpa quando o teste faz login), limpa ou a que está aberta. No embutido, a sessão limpa é um navegador separado, sem tocar no login da pessoa.
- Documentos trocados por um nome no Gherkin, no código, no relatório e no que vai à IA.
- Testes: abas de passos, código e edição, com aviso antes de perder alterações; escolha de ver ou não a execução; pastas e seleção múltipla.
- Agente: conexão e modelo por agente, duração, andamento, resumo final e concluir agora.
- IDE: tarefa com destino.
- Atualização: escolha própria da versão mais nova, faixa no topo, busca em Sobre e canal estável ou de teste.

## Scope boundaries

Os pedidos sobre a página Bugs, o menu do botão direito e o aviso de bug novo tocam `captura-de-bugs`, de risco alto, e ficam na mudança 0035. Nada aqui acessa o ambiente de teste do usuário.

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

<!-- doctrina:applied-deltas specs/distribuicao/delta.md=f8a0659c,99094701,9220b079,d4dcd0a3,55bbda47,d90b5a5b specs/modo-agente/delta.md=6cbb24d2,f6e152f0,944dbf43,33922e13,7f898ff2,835def1b,d90b5a5b specs/navegador/delta.md=1a66b589,3e4c0b46,d90b5a5b specs/ponte-ide/delta.md=0a9be7f8,beea2203,d8065a64,d90b5a5b specs/testes/delta.md=2f80c878,e009d871,44ad47f9,152f97d0,b7272bae,7a7d6c6c,25b1a566,ed05262b,0ccef8e6,054531dd,89061568,fcc0383d,fae3cde7,d90b5a5b -->
