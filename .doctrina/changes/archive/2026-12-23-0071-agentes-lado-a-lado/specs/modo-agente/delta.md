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
append-requirement state: Enquanto houver mais de um agente, o sistema deve mostrar todos lado a lado, sem rolagem, com a imagem atual de cada um.
append-requirement event: Quando a pessoa clica em um agente, o sistema deve mostrar só ele e oferecer a volta para todos.
append-requirement event: Quando um agente começa, o sistema deve dar a ele um título do trabalho e usá-lo na lista, no histórico e nos bugs.
append-requirement unwanted: O sistema não deve usar o texto do pedido como título, porque ele pode ter dados de acesso.
append-requirement unwanted: O sistema não deve abrir a janela de um navegador externo para um agente sem que a pessoa marque a opção.
append-criterion [verified] Três agentes aparecem juntos e inteiros na tela, um clique mostra só um, e o controle volta para todos — verified by `test/e2e-agent-focus.test.ts`
append-criterion [verified] A lista mostra o título e não traz o pedido — verified by `test/e2e-agent-focus.test.ts`
bump-version minor
replace-section Maturity: **MVP (committed):** conversa, ações no navegador escolhido, exploração com teste salvo e até dez agentes em paralelo. **Future (aspirational, not committed):** reaproveitar o login entre navegadores.
```
