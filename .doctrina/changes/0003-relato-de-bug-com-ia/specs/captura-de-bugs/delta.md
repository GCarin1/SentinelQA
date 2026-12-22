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
append-requirement ubiquitous: O sistema deve permitir que o usuário ative ou desative o mascaramento de dados sensíveis.
append-requirement state: Enquanto o mascaramento está ativo, o sistema deve ocultar senhas, tokens e dados pessoais reconhecidos no texto enviado à IA e no texto exportado.
append-criterion [verified] Com o mascaramento ativo, nenhum segredo da evidência aparece na exportação nem no pedido à IA; desativado, a evidência sai completa. — verified by `test/report.test.ts`
cite-criterion 1: test/e2e.test.ts
cite-criterion 2: test/e2e.test.ts
cite-criterion 3: test/e2e.test.ts
cite-criterion 4: test/e2e.test.ts
set-header Implementation: verified — e2e em Linux; falta uso em Windows
bump-version minor
append-requirement unwanted: O sistema não deve deixar o conteúdo capturado do site encerrar o bloco de evidência do pedido à IA nem criar outro.
append-criterion [verified] Um corpo grande não tira do pedido à IA a resposta nem os erros, e um conteúdo copiado não fecha o bloco de evidência — verified by `test/report.test.ts`
```
