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
bump-version minor
append-requirement event: Quando um teste falha, o sistema deve oferecer ao usuário a opção de relatar um bug e mostrar os bugs já relatados a partir desse teste.
append-requirement event: Quando o usuário relata um bug a partir de um teste que falhou, o sistema deve preencher o relato com a tela da falha, os passos até o que falhou, a mensagem, o navegador, o ambiente e a linha de exemplo.
append-requirement unwanted: O sistema não deve transformar uma falha de teste em bug sem a confirmação do usuário.
append-requirement unwanted: O sistema não deve incluir no relato senhas de testes, de ambientes ou de tabelas de exemplos.
append-criterion [verified] Um teste que falhou abre um relato com tela, passos, mensagem, navegador e ambiente preenchidos — verified by `test/e2e-examples.test.ts`
append-criterion [verified] Descartar o relato não cria bug; só a confirmação salva — verified by `test/e2e-examples.test.ts`
append-criterion [verified] As senhas usadas no teste não aparecem no relato, no Markdown nem no pedido à IA — verified by `test/test-bug.test.ts`
append-criterion [verified] Um teste mostra os bugs já relatados a partir dele e abre cada um — verified by `test/e2e-examples.test.ts`
```
