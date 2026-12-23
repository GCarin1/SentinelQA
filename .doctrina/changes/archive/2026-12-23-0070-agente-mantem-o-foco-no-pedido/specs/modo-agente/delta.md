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
append-requirement event: Quando o agente entra no sistema e segue para outro cenário, o sistema deve repetir o login por conta própria e entregar a tela já dentro do sistema.
append-requirement event: Quando a pessoa pede mais de um agente ou mais de um tamanho de tela, o agente deve abrir os outros, cada um com a sua parte do pedido.
append-requirement event: Quando um clique é impedido por algo na frente, o sistema deve dizer o que está na frente.
append-requirement state: Enquanto o agente trabalha, o sistema deve lembrá-lo a cada rodada do pedido, da última orientação e do cenário atual do plano.
append-requirement unwanted: O agente não deve repetir uma ação que já falhou duas vezes com a tela igual, nem seguir sem fim quando não avança; deve parar e dizer o que atrapalhou.
append-requirement unwanted: O sistema não deve abrir outro agente por algo escrito na página testada ou pela IA sem que a pessoa tenha pedido.
append-criterion [verified] O segundo cenário começa dentro do sistema, sem outro login pela IA, e cada teste salvo roda sozinho — verified by `test/e2e-agent-focus.test.ts`
append-criterion [verified] Um pedido com duas telas abre outro agente na segunda, e cada um salva os próprios testes — verified by `test/e2e-agent-focus.test.ts`
append-criterion [verified] O agente preso diz o que está na frente do elemento e para com o motivo — verified by `test/e2e-agent-focus.test.ts`
append-criterion [verified] O lembrete cabe no teto do pedido, e a página não consegue imitá-lo — verified by `test/focus.test.ts`
bump-version minor
```
