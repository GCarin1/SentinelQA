# Spec Delta — capability: conectores-de-agente

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/conectores-de-agente/spec.md`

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
append-requirement event: Quando uma IDE está conectada, o sistema deve oferecê-la no seletor de IA de todas as telas, ao lado das outras conexões.
append-requirement event: Quando o usuário envia um pedido à IDE, o sistema deve entregá-lo ao agente dela que está à escuta e usar a resposta como a de qualquer outra conexão.
append-requirement event: Quando nenhum agente da IDE está à escuta, o sistema deve abrir a IDE com o texto que inicia a escuta e manter o pedido em espera até a resposta ou o cancelamento.
append-requirement state: Enquanto a opção de usar só a IDE está ligada, o sistema deve exibir somente as IDEs no seletor e não deve iniciar programas de terminal de outras conexões.
append-requirement event: Quando uma conexão não está pronta, o sistema deve exibi-la desabilitada no seletor com o motivo.
append-requirement unwanted: O sistema não deve enviar um pedido no chat da IDE sem a confirmação do usuário.
append-criterion [verified] O texto de um bug é organizado pela IDE escolhida no seletor — verified by `test/e2e-ide.test.ts`
append-criterion [verified] Um agente do aplicativo conduz o navegador com as decisões da IDE e salva um teste — verified by `test/e2e-ide.test.ts`
append-criterion [verified] Um pedido à IDE pode ser cancelado, e a resposta atrasada é descartada — verified by `test/ide-connector.test.ts`
append-criterion [verified] Com a opção de usar só a IDE, nenhum CLI de assinatura é iniciado — verified by `test/e2e-ide.test.ts`
bump-version minor
```
