# Spec Delta — capability: modo-agente

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/modo-agente/spec.md`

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
append-requirement event: Quando o usuário faz um pedido ao agente, o sistema deve mostrar à IA os passos dos testes salvos ligados ao pedido, sem as senhas, e permitir que ela repita um trecho deles.
append-requirement event: Quando um teste salvo já cobre o pedido, o agente deve apontar esse teste em vez de refazer o cenário.
append-requirement event: Quando o agente deixa um campo de senha em branco, o sistema deve usar a senha de um teste salvo do mesmo endereço que preencheu os mesmos dados antes dela.
append-requirement unwanted: O sistema não deve enviar à IA a senha guardada em um teste nem usar a senha de um usuário para outro.
append-requirement unwanted: O agente não deve encerrar para pedir uma senha que um teste salvo já tem sem antes receber a indicação desse teste.
append-criterion [verified] Com um login gravado, um pedido que traz só o documento repete o login salvo, cria o cenário novo e o teste passa, sem a senha chegar à IA — verified by `test/e2e-reuse.test.ts`
append-criterion [verified] Um pedido que um teste salvo já cobre aponta esse teste e não cria outro — verified by `test/e2e-reuse.test.ts`
append-criterion [verified] A senha salva só vale para os mesmos dados e o mesmo endereço, e um teste de recusa não a fornece — verified by `test/reuse.test.ts`
append-criterion [verified] Um CPF, um valor ou uma data no pedido não são lidos como endereço — verified by `test/reuse.test.ts`
bump-version minor
```
