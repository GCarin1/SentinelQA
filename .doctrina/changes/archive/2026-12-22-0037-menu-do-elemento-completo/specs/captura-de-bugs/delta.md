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
append-requirement event: Quando o usuário verifica a acessibilidade de um elemento pelo menu, o sistema deve listar só os problemas dele e do que está dentro dele.
append-requirement event: Quando o usuário pede para simular falha na API de um elemento, o sistema deve oferecer as chamadas capturadas dele e, sem captura, pedir antes o clique do usuário.
append-requirement event: Quando o usuário cria um teste a partir de um elemento, o sistema deve abrir a edição com os passos de abrir a página, ver o elemento e a ação dele, sem salvar nem executar.
append-requirement event: Quando o usuário pede as medidas de um elemento, o sistema deve exibir tamanho, posição, espaçamentos, fonte, cores e contraste do texto.
append-criterion [verified] A verificação de acessibilidade de um elemento não traz problemas do resto da página — verified by `test/e2e-element-tools.test.ts`
append-criterion [verified] A falha escolhida chega à página no clique seguinte do usuário, e as respostas reais voltam quando ele desliga — verified by `test/e2e-element-tools.test.ts`
append-criterion [verified] O teste criado a partir de um elemento só é salvo depois da confirmação e passa na reexecução — verified by `test/e2e-element-tools.test.ts`
append-criterion [verified] O contraste calculado confere com os valores de referência da WCAG — verified by `test/element-style.test.ts`
bump-version minor
```
