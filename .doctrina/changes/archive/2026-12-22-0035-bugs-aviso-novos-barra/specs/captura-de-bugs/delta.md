# Spec Delta — capability: captura-de-bugs

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/captura-de-bugs/spec.md`

<!--
For ADDED: include the full new spec body below. On apply, the body is
written verbatim to the target path.

For MODIFIED: prefer a fenced `ops` block — on apply the CLI executes it
against the target spec, all ops or none (ADR 0007). The verbs cover
headers, acceptance criteria, AND the EARS requirement bullets, so a
typical delta applies mechanically end to end, and the prose sections
(Purpose, Out of scope, Maturity) take append-section / replace-section.
A MODIFIED delta with no `ops` block prints a manual-merge pointer.

  ```ops
  set-header Implementation: verified — durable adapter (`src/db.ts`)
  bump-version minor
  set-criterion 1: verified
  append-criterion [verified] new signal — verified by `test/x.test.ts`
  append-criterion [unverified] a signal no test proves yet
  append-requirement event: When <trigger>, the system shall <action>.
  replace-requirement ubiquitous 2: The system shall <action>.
  extend-requirement ubiquitous 3: `/v1/export`
  replace-criterion 3: [unverified] the signal, reworded in place
  append-section Out of scope: - refunds to a card
  replace-section Purpose: Takes payments and refunds them.
  ```

Requirement sections: ubiquitous | event | state | unwanted | optional.
To take one out: `remove-requirement <section> <n>` / `remove-criterion <n>`
(the criteria after it renumber; write removals highest number first).
append-* ops resolve numbering/position at APPLY time, so several open
changes appending to the same spec never collide on numbers — order of
application decides.

For REMOVED: the body may be empty; on apply, the target spec file is
deleted and the capability is recorded in the change archive only.
-->

---

<!-- delta body below -->

```ops
append-requirement ubiquitous: O sistema deve mostrar os bugs em grupos por execução, página, severidade ou data.
append-requirement event: Quando um bug novo é salvo, o sistema deve mostrar na barra lateral a quantidade de bugs ainda não vistos.
append-requirement event: Quando o usuário abre a página Bugs, o sistema deve considerar vistos os bugs novos.
append-requirement event: Quando o usuário exclui os bugs selecionados, o sistema deve informar a quantidade e apagar todos depois de uma confirmação.
append-requirement event: Quando o usuário clica com o botão direito em um elemento, o sistema deve abrir um menu com relatar bug, capturar APIs, copiar seletor, copiar imagem e testar com o agente.
append-requirement event: Quando o usuário relata um bug pelo menu do elemento, o sistema deve guardar só a imagem do elemento, o seletor, o tamanho, a posição e as APIs capturadas dele.
append-requirement event: Quando o usuário pede para capturar as APIs de um elemento, o sistema deve listar as chamadas de API iniciadas até 3 segundos depois do clique do usuário nele.
append-requirement state: Enquanto o texto do bug é igual ao salvo, o sistema deve manter desativado o botão de salvar alterações.
append-requirement unwanted: O sistema não deve clicar no elemento sozinho para descobrir as APIs que ele aciona.
append-criterion [verified] Bugs salvos por uma versão anterior aparecem como vistos, e a origem acompanha o perfil — verified by `test/bug-groups.test.ts`
append-criterion [verified] O número de bugs novos aparece na barra lateral e some depois que a página Bugs é aberta — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] Os bugs de uma execução de agente ficam no mesmo grupo — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] Excluir os bugs selecionados apaga só eles e as imagens deles — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] Salvar alterações só fica ativo depois de uma mudança — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] O texto do bug é organizado pela IA escolhida na tela — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] O bug relatado pelo menu tem uma única imagem, com o tamanho do elemento, e as APIs que o clique acionou — verified by `test/e2e-element-menu.test.ts`
append-criterion [verified] Sem o clique do usuário, a captura de APIs não aciona o elemento — verified by `test/e2e-element-menu.test.ts`
bump-version minor
```
