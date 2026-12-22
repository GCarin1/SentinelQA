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
append-requirement event: Quando o agente aponta uma sequência de passos reutilizável, o sistema deve guardá-la como método com parâmetros e trocar por ela a mesma sequência nos testes salvos.
append-requirement event: Quando um teste usa um método, o sistema deve executar os passos dele com os valores do teste e indicar em qual passo do método houve falha.
append-requirement event: Quando o usuário aprova a correção de um elemento que está em um método, o sistema deve corrigir o método para todos os testes que o usam.
append-requirement event: Quando o usuário exporta um teste que usa métodos, o sistema deve gravar os métodos como funções em um arquivo comum, sem repeti-los no teste.
append-requirement unwanted: O sistema não deve guardar senha em um método nem dois métodos com os mesmos passos.
append-requirement unwanted: O sistema não deve quebrar testes quando um método é desfeito; deve devolver os passos a cada teste.
append-criterion [verified] Uma sequência vira método, a senha vira parâmetro e os testes que a repetiam passam a usá-lo — verified by `test/methods.test.ts`
append-criterion [verified] Os passos expandidos de um teste com métodos são iguais aos passos originais — verified by `test/methods.test.ts`
append-criterion [verified] O código exportado importa os métodos de um arquivo comum e compila — verified by `test/methods.test.ts`
append-criterion [verified] Uma correção aprovada em um teste vale para os outros que usam o mesmo método — verified by `test/e2e-qa.test.ts`
append-criterion [verified] Desfazer um método mantém os testes executáveis — verified by `test/methods.test.ts`
append-criterion [verified] Voltar, recarregar e conferir campo recusado ou botão desabilitado funcionam no embutido e no Chrome — verified by `test/e2e-qa.test.ts`
bump-version minor
```
