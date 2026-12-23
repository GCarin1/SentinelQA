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
append-requirement event: Quando o usuário define um limite de gasto por execução ou por mês, o sistema deve avisar no agente quando 80% dele for usado.
append-requirement event: Quando um limite de gasto é alcançado, o agente deve parar antes do próximo pedido à IA e esperar que o usuário escolha entre aumentar o limite, continuar só aquela execução ou parar com o que já foi salvo.
append-requirement event: Quando o limite do mês foi alcançado, o sistema deve recusar com o motivo um novo pedido a uma conexão cobrada e permitir o uso de um modelo local.
append-requirement unwanted: O sistema não deve retomar um agente parado no limite de gasto por uma orientação ou por um pedido para concluir.
append-requirement unwanted: O sistema não deve tratar um custo desconhecido como zero; deve dizer que ele não conta no limite.
append-requirement event: Quando o mês vira com um agente parado no limite do mês, o agente deve seguir sem a ação do usuário.
append-criterion [verified] No limite, nenhum pedido a mais chega à IA até o usuário decidir, e cada escolha tem o efeito descrito — verified by `test/spending.test.ts`
append-criterion [verified] O usuário define os limites na tela, vê o aviso de 80%, a parada e continua o agente — verified by `test/e2e-spending.test.ts`
append-criterion [verified] Com o mês esgotado, agente, texto de bug e correção por IA são recusados, e o modelo local passa — verified by `test/spending.test.ts` and `test/e2e-spending.test.ts`
bump-version minor
```
