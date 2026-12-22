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
append-requirement event: Quando o usuário inicia um agente, o sistema deve aceitar um contexto opcional e os documentos que servem de referência para aquele pedido.
append-requirement event: Quando o pedido não traz endereço, o sistema deve testar o site aberto no navegador embutido ou, sem nenhum, pedir que o usuário abra um.
append-requirement event: Quando o agente explora o sistema, o sistema deve cobrar ao menos um cenário negativo antes da conclusão.
append-requirement event: Quando o agente conclui um cenário e segue para outro, o sistema deve salvar um teste por cenário e, em navegador externo, começar o seguinte com a sessão limpa.
append-requirement event: Quando a tela diverge de um documento, o sistema deve registrar uma dúvida com o que diz o documento e o que mostra a tela, sem tratá-la como bug.
append-requirement event: Quando o agente vai repetir passos que um método já cobre, o sistema deve permitir que ele execute o método.
append-requirement unwanted: O sistema não deve salvar um teste igual a outro já salvo; deve indicar o existente.
append-requirement unwanted: O sistema não deve registrar de novo uma dúvida que já está aberta.
append-criterion [verified] O contexto e os documentos escolhidos chegam à IA, e o endereço vem do site aberto quando o pedido não traz um — verified by `test/e2e-qa.test.ts`
append-criterion [verified] Uma exploração salva um teste do caminho principal e outro negativo, cada um reexecutável sozinho — verified by `test/e2e-qa.test.ts`
append-criterion [verified] Uma exploração sem cenário negativo é devolvida ao agente uma vez antes de terminar — verified by `test/e2e-qa.test.ts`
append-criterion [verified] Um cenário igual a um teste salvo não gera outro teste — verified by `test/e2e-qa.test.ts`
append-criterion [verified] Plano, dúvidas e métodos malformados na resposta da IA são ignorados sem perder o resto — verified by `test/agent.test.ts`
bump-version minor
```
