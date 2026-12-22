# Change 0035-bugs-aviso-novos-barra — Organização dos bugs e menu do elemento

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product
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

Bugs: aviso de novos na barra lateral, seleção e exclusão em grupo, separação por execução, salvar só quando algo mudou, IA escolhida ao organizar e menu do botão direito no elemento com captura só dele e a API que ele aciona

## What

- Barra lateral: Bugs mostra quantos bugs novos existem, vindos da pessoa, do agente ou da IDE. O número some quando a página Bugs é aberta, e os novos ficam marcados na lista durante essa visita. Bugs já salvos contam como vistos.
- Lista de bugs em grupos que abrem e fecham. O agrupamento inicial é por execução: cada execução de agente, cada teste e os relatos manuais de cada dia. Também agrupa por página, severidade ou data.
- Seleção: marcar bugs, um grupo ou todos os listados, e excluir juntos depois de uma única confirmação que diz a quantidade.
- Salvar alterações só fica ativo quando o título, a severidade ou a descrição mudou. Sair com mudança não salva pergunta antes.
- Organizar com IA usa a IA escolhida em um seletor com as conexões prontas, sem nome fixo.
- Botão direito em um elemento do navegador embutido abre um menu nativo com: Relatar bug deste elemento, Capturar APIs que ele aciona, Copiar seletor, Copiar imagem do elemento e Testar com o agente.
- Relatar pelo menu guarda só a imagem do elemento, com seletor, tamanho, posição e as APIs capturadas dele.
- Capturar APIs espera a pessoa clicar no elemento e lista as chamadas de API iniciadas até 3 segundos depois do clique. O aplicativo não clica sozinho, porque o clique pode gravar dados.

## Scope boundaries

- O menu não aparece durante gravação, teste ou agente no navegador embutido, nem nos navegadores externos.
- A relação entre clique e chamada é por tempo: uma chamada periódica da página pode entrar na lista, e a pessoa pode tirá-la antes de salvar.
- Relatar elemento pelo botão atual continua guardando a página inteira e o elemento.
- O status do bug e o reteste pertencem à mudança 0033.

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=78fc8b7b,6ca4a9ee,8435ba4b,45a85b58,8cddc4f9,f0eefbbd,7f694c9d,508b9623,e7d1e717,c4388660,4a505f53,736dca87,e50cf58c,b2b185c3,e89cad6c,c765609f,24dc637c,d90b5a5b -->
