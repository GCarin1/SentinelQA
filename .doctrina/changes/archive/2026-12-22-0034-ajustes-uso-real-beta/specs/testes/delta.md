# Spec Delta — capability: testes

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/testes/spec.md`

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
append-requirement event: Quando um teste faz login, o sistema deve executá-lo em sessão limpa, sem alterar o login do usuário no navegador embutido, e permitir trocar a sessão de cada teste.
append-requirement event: Quando um seletor encontra mais de um elemento ou nenhum visível, o sistema deve usar o único alcançável ou informar quantos encontrou, se está escondido e em que página.
append-requirement event: Quando o usuário sai da edição de passos com alterações não salvas, o sistema deve pedir confirmação.
append-requirement event: Quando o usuário escolhe ver a execução, o sistema deve mostrar o navegador durante o teste, inclusive o embutido.
append-requirement event: Quando o usuário move testes para uma pasta, o sistema deve agrupá-los nela e permitir executar a pasta inteira.
append-requirement unwanted: O sistema não deve mostrar no Gherkin, no código, no relatório ou no que envia à IA o CPF ou CNPJ de um teste com o mascaramento ligado.
append-requirement unwanted: O sistema não deve preferir um seletor com parte gerada, como um id com número longo ou um rótulo com contagem, quando há outro.
append-criterion [verified] Um login gravado passa na reexecução com o usuário já dentro do sistema, e o login dele continua — verified by `test/e2e-replay.test.ts`
append-criterion [verified] Um campo repetido na página é preenchido no lugar visível, e a falha diz por que o elemento não serviu — verified by `test/e2e-replay.test.ts`
append-criterion [verified] CPF e CNPJ viram um nome no Gherkin e no código, e o teste executa com o valor real — verified by `test/documents.test.ts`
append-criterion [verified] Sair da edição sem salvar pede confirmação, e executar durante a edição salva antes — verified by `test/e2e-organize.test.ts`
append-criterion [verified] Um teste no navegador embutido aparece na tela quando o usuário escolhe ver — verified by `test/e2e-organize.test.ts`
append-criterion [verified] Testes selecionados mudam de pasta, e a pasta executa só os dela — verified by `test/e2e-organize.test.ts`
bump-version minor
```
